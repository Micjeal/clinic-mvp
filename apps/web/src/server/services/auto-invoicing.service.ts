import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { findOrganizationSettingsAdmin, DEFAULT_ORGANIZATION_SETTINGS } from "@/server/repositories/settings.repository";
import { sendNotification } from "@/server/services/notification.service";
import { autoCreateInsuranceClaim } from "@/server/services/billing.service";
import { logServerError } from "@/server/logging";

type UntypedClient = import("@supabase/supabase-js").SupabaseClient;

type PendingCharge = {
  id: string;
  organization_id: string;
  patient_id: string;
  facility_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
  currency_code: string | null;
};

/**
 * Converts pending encounter charges into issued invoices, one invoice per
 * patient per organization, then notifies the patient (in-app, email, SMS).
 * Runs from the nightly cron and after each completed encounter. Safe to call
 * repeatedly: charges already marked `invoiced` are skipped.
 */
export async function autoInvoicePendingCharges(organizationId?: string) {
  const admin = createAdminClient() as unknown as UntypedClient;

  const { data: cancelledCharges } = await admin
    .from("encounter_charges")
    .select("id,encounters!inner(status)")
    .eq("status", "pending")
    .eq("encounters.status", "cancelled")
    .limit(1000);
  for (const charge of cancelledCharges ?? []) {
    await admin.from("encounter_charges").update({ status: "void" }).eq("id", charge.id).eq("status", "pending");
  }

  let query = admin
    .from("encounter_charges")
    .select("id,organization_id,patient_id,facility_id,description,quantity,unit_price,total,currency_code,encounters!inner(status)")
    .eq("status", "pending")
    .eq("encounters.status", "completed")
    .order("created_at", { ascending: true })
    .limit(2000);
  if (organizationId) query = query.eq("organization_id", organizationId);
  const { data: charges, error } = await query;
  if (error) throw error;
  if (!charges?.length) return { invoices: 0, notified: 0 };

  const settingsCache = new Map<string, { enabled: boolean; prefix: string; dueDays: number; taxRate: number }>();
  const orgNameCache = new Map<string, string>();
  const groups = new Map<string, PendingCharge[]>();
  for (const charge of charges as PendingCharge[]) {
    const key = `${charge.organization_id}:${charge.patient_id}:${charge.facility_id ?? "none"}`;
    groups.set(key, [...(groups.get(key) ?? []), charge]);
  }

  let invoices = 0;
  let notified = 0;
  for (const patientCharges of groups.values()) {
    const orgId = patientCharges[0].organization_id;
    const patientId = patientCharges[0].patient_id;
    try {
      if (!settingsCache.has(orgId)) {
        const settings = { ...DEFAULT_ORGANIZATION_SETTINGS, ...(await findOrganizationSettingsAdmin(orgId) ?? {}) };
        settingsCache.set(orgId, { enabled: settings.auto_invoicing_enabled, prefix: settings.invoice_prefix || "INV-", dueDays: settings.invoice_due_days ?? 14, taxRate: Number(settings.default_tax_rate_percent ?? 0) });
      }
      const prefs = settingsCache.get(orgId)!;
      if (!prefs.enabled) continue;

      const { count } = await admin.from("invoices").select("id", { count: "exact", head: true }).eq("organization_id", orgId);
      const invoiceNumber = `${prefs.prefix}${new Date().getFullYear()}-${String((count ?? 0) + 1).padStart(5, "0")}`;
      const currencyCode = patientCharges[0].currency_code ?? "UGX";
      const subtotal = patientCharges.reduce((sum, charge) => sum + Number(charge.total), 0);
      const taxTotal = Math.round(subtotal * prefs.taxRate) / 100;
      const grandTotal = Math.round((subtotal + taxTotal) * 100) / 100;
      const facilityId = patientCharges[0].facility_id ?? null;
      if (!facilityId) { logServerError("auto-invoicing", "missing-facility", new Error("No facility on charges"), { patientId }); continue; }

      const now = new Date().toISOString();
      const dueAt = prefs.dueDays > 0 ? new Date(Date.now() + prefs.dueDays * 86400000).toISOString() : null;
      const { data: invoice, error: invoiceError } = await admin.from("invoices").insert({
        organization_id: orgId,
        facility_id: facilityId,
        patient_id: patientId,
        invoice_number: invoiceNumber,
        status: "issued",
        currency_code: currencyCode,
        subtotal,
        tax_total: taxTotal,
        total: grandTotal,
        balance: grandTotal,
        issued_at: now,
        due_at: dueAt,
      }).select("id").single();
      if (invoiceError) throw invoiceError;

      const itemRows = patientCharges.map((charge) => ({
        invoice_id: invoice.id,
        description: charge.description,
        quantity: Number(charge.quantity),
        unit_price: Number(charge.unit_price),
        line_total: Number(charge.total),
      }));
      const { data: insertedItems, error: itemsError } = await admin.from("invoice_items").insert(itemRows).select("id");
      if (itemsError) throw itemsError;
      const itemIds = (insertedItems ?? []).map((row: { id: string }) => row.id);

      for (let index = 0; index < patientCharges.length; index += 1) {
        const charge = patientCharges[index];
        const { error: chargeError } = await admin.from("encounter_charges")
          .update({ status: "invoiced", invoice_item_id: itemIds[index] ?? null })
          .eq("id", charge.id)
          .eq("status", "pending");
        if (chargeError) logServerError("auto-invoicing", "charge-mark-failed", chargeError, { chargeId: charge.id });
      }

      try {
        await autoCreateInsuranceClaim(
          { id: invoice.id, patient_id: patientId, facility_id: facilityId, total: grandTotal, currency_code: currencyCode },
          orgId,
          null,
        );
      } catch (claimError) {
        logServerError("auto-invoicing", "insurance-claim-failed", claimError, { invoiceId: invoice.id });
      }
      invoices += 1;

      const { data: patient } = await admin.from("patients").select("first_name,last_name,email,phone").eq("id", patientId).maybeSingle();
      if (!patient) continue;
      if (!orgNameCache.has(orgId)) {
        const { data: org } = await admin.from("organizations").select("name").eq("id", orgId).maybeSingle();
        orgNameCache.set(orgId, org?.name ?? "the clinic");
      }
      const clinicName = orgNameCache.get(orgId) ?? "the clinic";
      const patientName = [patient.first_name, patient.last_name].filter(Boolean).join(" ") || undefined;
      const amount = `${grandTotal.toLocaleString()} ${currencyCode}`;
      const base = {
        type: "invoice_issued" as const,
        recipientPatientId: patientId,
        recipientEmail: patient.email ?? null,
        recipientPhone: patient.phone ?? null,
        recipientName: patientName,
        subject: `New invoice from ${clinicName}`,
        message: `Invoice ${invoiceNumber} for ${amount} (${patientCharges.length} charge${patientCharges.length === 1 ? "" : "s"}) has been issued. View and pay it in your patient portal under Billing & Results.`,
        metadata: { invoice_id: invoice.id, invoice_number: invoiceNumber, total: grandTotal, currency_code: currencyCode },
      };
      for (const channel of ["in_app", "email", "sms"] as const) {
        try { await sendNotification({ ...base, channel }); } catch (notifyError) { logServerError("auto-invoicing", "notify-failed", notifyError, { invoiceId: invoice.id, channel }); }
      }
      notified += 1;
    } catch (groupError) {
      logServerError("auto-invoicing", "group-failed", groupError, { organizationId: orgId, patientId });
    }
  }

  return { invoices, notified };
}
