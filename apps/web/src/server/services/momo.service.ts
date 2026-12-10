import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type UntypedClient = import("@supabase/supabase-js").SupabaseClient;

function momoEnv() {
  const apiUser = process.env.MOMO_API_USER?.trim();
  const apiKey = process.env.MOMO_API_KEY?.trim();
  const subscriptionKey = process.env.MOMO_SUBSCRIPTION_KEY?.trim();
  const baseUrl = (process.env.MOMO_BASE_URL?.trim() || "https://sandbox.momodeveloper.mtn.com").replace(/\/$/, "");
  const targetEnvironment = process.env.MOMO_TARGET_ENVIRONMENT?.trim() || "sandbox";
  return { apiUser, apiKey, subscriptionKey, baseUrl, targetEnvironment };
}

export function isMomoConfigured() {
  const env = momoEnv();
  return Boolean(env.apiUser && env.apiKey && env.subscriptionKey);
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getMomoToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30000) return cachedToken.value;
  const { apiUser, apiKey, subscriptionKey, baseUrl } = momoEnv();
  if (!apiUser || !apiKey || !subscriptionKey) throw new Error("MTN MoMo is not configured.");
  const response = await fetch(`${baseUrl}/collection/token/`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${apiUser}:${apiKey}`).toString("base64")}`,
      "Ocp-Apim-Subscription-Key": subscriptionKey,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!response.ok) throw new Error(`MoMo token request failed: ${response.status}`);
  const data = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("MoMo token response missing access_token.");
  cachedToken = { value: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return cachedToken.value;
}

/** MTN MSISDN format: country code + number, digits only (e.g. 2567XXXXXXXX). */
export function normalizeMoMoPhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0") && digits.length === 10) digits = `256${digits.slice(1)}`;
  if (digits.startsWith("7") && digits.length === 9) digits = `256${digits}`;
  return /^\d{12}$/.test(digits) ? digits : null;
}

export async function requestMomoPayment(input: {
  amount: number;
  currency: string;
  phone: string;
  referenceId: string;
  externalId: string;
  payerMessage?: string;
  payeeNote?: string;
}): Promise<{ accepted: boolean }> {
  const { baseUrl, targetEnvironment } = momoEnv();
  const subscriptionKey = process.env.MOMO_SUBSCRIPTION_KEY?.trim();
  if (!subscriptionKey) throw new Error("MTN MoMo is not configured.");
  const token = await getMomoToken();
  const response = await fetch(`${baseUrl}/collection/v1_0/requesttopay`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Reference-Id": input.referenceId,
      "X-Target-Environment": targetEnvironment,
      "Ocp-Apim-Subscription-Key": subscriptionKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: input.amount.toFixed(2),
      currency: input.currency,
      externalId: input.externalId,
      payer: { partyIdType: "MSISDN", partyId: input.phone },
      payerMessage: input.payerMessage ?? "Clinic payment",
      payeeNote: input.payeeNote ?? "Invoice payment",
    }),
  });
  if (response.status === 202) return { accepted: true };
  const detail = await response.text().catch(() => "");
  throw new Error(`MoMo requestToPay failed (${response.status}): ${detail.slice(0, 300)}`);
}

export type MomoTransactionStatus = {
  status: "PENDING" | "SUCCESSFUL" | "FAILED" | "EXPIRED" | string;
  financialTransactionId?: string;
  reason?: string;
};

export async function getMomoPaymentStatus(referenceId: string): Promise<MomoTransactionStatus> {
  const { baseUrl, targetEnvironment } = momoEnv();
  const subscriptionKey = process.env.MOMO_SUBSCRIPTION_KEY?.trim();
  if (!subscriptionKey) throw new Error("MTN MoMo is not configured.");
  const token = await getMomoToken();
  const response = await fetch(`${baseUrl}/collection/v1_0/requesttopay/${referenceId}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Target-Environment": targetEnvironment,
      "Ocp-Apim-Subscription-Key": subscriptionKey,
    },
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`MoMo status check failed (${response.status}): ${detail.slice(0, 200)}`);
  }
  const data = (await response.json()) as Record<string, unknown>;
  return {
    status: String(data.status ?? "PENDING"),
    financialTransactionId: (data.financialTransactionId as string) ?? undefined,
    reason: (data.reason as string) ?? undefined,
  };
}

/**
 * Records a confirmed MoMo payment against the invoice: inserts a payments
 * row and recomputes the invoice balance — mirrors recordBillingPayment but
 * for the patient-initiated gateway flow (received_by stays null).
 */
export async function settleMomoPayment(momoPaymentId: string) {
  const admin = createAdminClient() as unknown as UntypedClient;
  const { data: momo } = await admin
    .from("mobile_money_payments")
    .select("id,organization_id,invoice_id,patient_id,amount,currency_code,status,payment_id,reference_id")
    .eq("id", momoPaymentId)
    .maybeSingle();
  if (!momo || momo.status !== "pending" || momo.payment_id) return { settled: false };

  const { data: invoice } = await admin
    .from("invoices")
    .select("id,facility_id,patient_id,balance,status")
    .eq("id", momo.invoice_id)
    .maybeSingle();
  if (!invoice || invoice.status === "void" || invoice.status === "draft" || invoice.status === "refunded") return { settled: false };

  const amount = Number(momo.amount);
  const newBalance = Math.round((Number(invoice.balance) - amount) * 100) / 100;
  if (newBalance < -0.005) {
    await admin.from("mobile_money_payments").update({ status: "failed", failure_reason: "Amount exceeds invoice balance", updated_at: new Date().toISOString() }).eq("id", momo.id);
    return { settled: false };
  }

  const { data: payment, error: paymentError } = await admin.from("payments").insert({
    organization_id: momo.organization_id,
    facility_id: invoice.facility_id,
    invoice_id: momo.invoice_id,
    patient_id: momo.patient_id,
    amount,
    currency_code: momo.currency_code,
    payment_method: "mobile_money",
    provider: "mtn_momo",
    external_reference: momo.reference_id,
    status: "completed",
    received_by: null,
  }).select("id").single();
  if (paymentError) throw paymentError;

  const status = newBalance <= 0.005 ? "paid" : "partially_paid";
  await admin.from("invoices").update({ balance: Math.max(0, newBalance), status }).eq("id", momo.invoice_id);
  await admin.from("mobile_money_payments").update({ status: "successful", payment_id: payment.id, updated_at: new Date().toISOString() }).eq("id", momo.id);
  return { settled: true };
}

export async function markMomoPaymentFailed(momoPaymentId: string, reason: string) {
  const admin = createAdminClient() as unknown as UntypedClient;
  await admin.from("mobile_money_payments")
    .update({ status: "failed", failure_reason: reason.slice(0, 500), updated_at: new Date().toISOString() })
    .eq("id", momoPaymentId)
    .eq("status", "pending");
}

export async function getMomoPaymentByReference(referenceId: string, patientId: string) {
  const admin = createAdminClient() as unknown as UntypedClient;
  const { data, error } = await admin
    .from("mobile_money_payments")
    .select("id,invoice_id,amount,currency_code,phone,status,failure_reason")
    .eq("reference_id", referenceId)
    .eq("patient_id", patientId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function listPendingMomoForPatient(patientId: string) {
  const admin = createAdminClient() as unknown as UntypedClient;
  const { data, error } = await admin
    .from("mobile_money_payments")
    .select("id,reference_id,invoice_id,amount,currency_code,status,created_at")
    .eq("patient_id", patientId)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return data ?? [];
}

