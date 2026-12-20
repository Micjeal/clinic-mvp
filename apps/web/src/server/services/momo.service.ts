import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { logServerError } from "@/server/logging";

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
 * The pending row is claimed atomically first so a browser poll and the cron
 * reconciler can never settle the same payment twice.
 */
export async function settleMomoPayment(momoPaymentId: string) {
  const admin = createAdminClient() as unknown as UntypedClient;
  const now = new Date().toISOString();
  const { data: claimed, error: claimError } = await admin
    .from("mobile_money_payments")
    .update({ status: "successful", updated_at: now })
    .eq("id", momoPaymentId)
    .eq("status", "pending")
    .is("payment_id", null)
    .select("id,organization_id,invoice_id,patient_id,amount,currency_code,reference_id")
    .maybeSingle();
  if (claimError) throw claimError;
  if (!claimed) return { settled: false };

  const fail = async (reason: string) => {
    await admin.from("mobile_money_payments")
      .update({ status: "failed", failure_reason: reason, updated_at: new Date().toISOString() })
      .eq("id", claimed.id);
    return { settled: false };
  };

  const { data: invoice, error: invoiceReadError } = await admin
    .from("invoices")
    .select("id,facility_id,patient_id,balance,status")
    .eq("id", claimed.invoice_id)
    .maybeSingle();
  if (invoiceReadError) {
    await fail("Invoice lookup failed");
    throw invoiceReadError;
  }
  if (!invoice || invoice.status === "void" || invoice.status === "draft" || invoice.status === "refunded") {
    return fail("Invoice can no longer accept payment");
  }

  const amount = Number(claimed.amount);
  const newBalance = Math.round((Number(invoice.balance) - amount) * 100) / 100;
  if (newBalance < -0.005) return fail("Amount exceeds invoice balance");

  const { data: payment, error: paymentError } = await admin.from("payments").insert({
    organization_id: claimed.organization_id,
    facility_id: invoice.facility_id,
    invoice_id: claimed.invoice_id,
    patient_id: claimed.patient_id,
    amount,
    currency_code: claimed.currency_code,
    payment_method: "mobile_money",
    provider: "mtn_momo",
    external_reference: claimed.reference_id,
    status: "completed",
    received_by: null,
  }).select("id").single();
  if (paymentError || !payment) {
    await fail("Payment could not be recorded");
    throw paymentError ?? new Error("Payment insert failed");
  }

  const status = newBalance <= 0.005 ? "paid" : "partially_paid";
  const { error: invoiceError } = await admin.from("invoices")
    .update({ balance: Math.max(0, newBalance), status })
    .eq("id", claimed.invoice_id);
  if (invoiceError) {
    await admin.from("payments").delete().eq("id", payment.id);
    await fail("Invoice update failed");
    throw invoiceError;
  }
  await admin.from("mobile_money_payments")
    .update({ payment_id: payment.id, updated_at: new Date().toISOString() })
    .eq("id", claimed.id);
  return { settled: true };
}

/**
 * Reconciles pending MoMo requests whose browser poll was abandoned or timed
 * out. Called by the scheduled cron route. Skips attempts younger than 60s so
 * patients have time to approve the prompt first.
 */
export async function reconcilePendingMomoPayments(organizationId?: string) {
  if (!isMomoConfigured()) return { enabled: false, checked: 0, settled: 0, failed: 0 };
  const admin = createAdminClient() as unknown as UntypedClient;
  let query = admin
    .from("mobile_money_payments")
    .select("id,reference_id,created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(50);
  if (organizationId) query = query.eq("organization_id", organizationId);
  const { data: pending, error } = await query;
  if (error) throw error;

  let checked = 0;
  let settled = 0;
  let failed = 0;
  const now = Date.now();
  for (const row of pending ?? []) {
    if (now - new Date(row.created_at).getTime() < 60_000) continue;
    checked += 1;
    try {
      const remote = await getMomoPaymentStatus(row.reference_id);
      const normalized = String(remote.status).toUpperCase();
      if (normalized === "SUCCESSFUL") {
        const result = await settleMomoPayment(row.id);
        if (result.settled) settled += 1;
        else failed += 1;
      } else if (normalized === "FAILED" || normalized === "EXPIRED" || normalized === "REJECTED") {
        await markMomoPaymentFailed(row.id, remote.reason ?? normalized);
        failed += 1;
      }
    } catch (reconcileError) {
      logServerError("momo", "reconcile-row-failed", reconcileError, { paymentId: row.id });
    }
  }
  return { enabled: true, checked, settled, failed };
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

