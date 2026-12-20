"use server";

import { revalidatePath } from "next/cache";
import { requirePatient } from "@/server/auth/require-patient";
import { createAdminClient } from "@/lib/supabase/admin";
import { ValidationError } from "@/server/errors";
import {
  getMomoPaymentByReference,
  getMomoPaymentStatus,
  isMomoConfigured,
  markMomoPaymentFailed,
  normalizeMoMoPhone,
  requestMomoPayment,
  settleMomoPayment,
} from "@/server/services/momo.service";
import { logServerError } from "@/server/logging";
import { DEFAULT_ORGANIZATION_SETTINGS, findOrganizationSettingsAdmin } from "@/server/repositories/settings.repository";

async function patientInvoice(invoiceId: string, patientId: string) {
  const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { data: invoice } = await admin
    .from("invoices")
    .select("id,organization_id,facility_id,patient_id,invoice_number,status,currency_code,balance,total")
    .eq("id", invoiceId)
    .eq("patient_id", patientId)
    .maybeSingle();
  if (!invoice) throw new ValidationError("Invoice not found.");
  if (["draft", "void", "refunded", "paid"].includes(invoice.status)) {
    throw new ValidationError("This invoice cannot be paid online.");
  }
  if (Number(invoice.balance) <= 0) throw new ValidationError("This invoice has no balance due.");
  return invoice;
}

export async function initiateMomoPaymentAction(input: { invoiceId: string; phone: string }) {
  try {
    if (!isMomoConfigured()) return { error: "Mobile money payments are not enabled yet." };
    const { patient } = await requirePatient();
    const invoice = await patientInvoice(input.invoiceId, patient.id);
    const settings = { ...DEFAULT_ORGANIZATION_SETTINGS, ...(await findOrganizationSettingsAdmin(invoice.organization_id).catch(() => null) ?? {}) };
    if ((settings.disabled_payment_methods ?? []).includes("mobile_money")) {
      return { error: "Mobile money payments are turned off for this clinic." };
    }
    const phone = normalizeMoMoPhone(input.phone || patient.phone || "");
    if (!phone) return { error: "Enter a valid MTN mobile money number (e.g. 0772 123456)." };

    const referenceId = crypto.randomUUID();
    const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
    const amount = Number(invoice.balance);
    const currency = process.env.MOMO_CURRENCY?.trim() || invoice.currency_code || "UGX";

    const { data: momoRow, error: insertError } = await admin.from("mobile_money_payments").insert({
      organization_id: invoice.organization_id,
      invoice_id: invoice.id,
      patient_id: patient.id,
      amount,
      currency_code: currency,
      phone,
      reference_id: referenceId,
      external_id: invoice.invoice_number,
      status: "pending",
    }).select("id").single();
    if (insertError) throw insertError;

    try {
      await requestMomoPayment({
        amount,
        currency,
        phone,
        referenceId,
        externalId: invoice.invoice_number,
        payerMessage: `Pay ${invoice.invoice_number}`,
        payeeNote: `Invoice ${invoice.invoice_number} — ${invoice.total} ${currency}`,
      });
    } catch (requestError) {
      await markMomoPaymentFailed(momoRow.id, requestError instanceof Error ? requestError.message : "requestToPay failed");
      throw requestError;
    }

    return { success: true, referenceId };
  } catch (error) {
    logServerError("momo", "initiate-failed", error);
    return { error: error instanceof ValidationError ? error.message : "Could not send the payment request. Try again." };
  }
}

export async function checkMomoPaymentStatusAction(referenceId: string) {
  try {
    const { patient } = await requirePatient();
    const momo = await getMomoPaymentByReference(referenceId, patient.id);
    if (!momo) return { error: "Payment request not found." };
    if (momo.status !== "pending") return { status: momo.status === "expired" ? "failed" : momo.status, reason: momo.failure_reason };

    const remote = await getMomoPaymentStatus(referenceId);
    const normalized = remote.status.toUpperCase();

    if (normalized === "SUCCESSFUL") {
      const { settled } = await settleMomoPayment(momo.id);
      if (settled) {
        revalidatePath("/portal/billing");
        return { status: "successful" };
      }
      const latest = await getMomoPaymentByReference(referenceId, patient.id);
      if (latest?.status === "successful") {
        revalidatePath("/portal/billing");
        return { status: "successful" };
      }
      return { status: "failed", reason: "Payment could not be applied to the invoice." };
    }
    if (normalized === "FAILED" || normalized === "EXPIRED" || normalized === "REJECTED") {
      await markMomoPaymentFailed(momo.id, remote.reason ?? normalized);
      return { status: "failed", reason: remote.reason ?? "Payment was not completed." };
    }
    return { status: "pending" };
  } catch (error) {
    logServerError("momo", "status-check-failed", error);
    return { error: "Could not check payment status." };
  }
}

export async function getPortalMomoStatusAction() {
  try {
    const { patient } = await requirePatient();
    const pending = await import("@/server/services/momo.service").then((m) => m.listPendingMomoForPatient(patient.id));
    return { enabled: isMomoConfigured(), pending };
  } catch {
    return { enabled: false, pending: [] };
  }
}
