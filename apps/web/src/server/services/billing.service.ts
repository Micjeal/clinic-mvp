import "server-only";
import { Permissions } from "@clinic/permissions";
import { NotFoundError, ValidationError } from "@/server/errors";
import { requirePermission } from "@/server/permissions/require-permission";
import * as repo from "@/server/repositories/billing.repository";
import * as settingsRepo from "@/server/repositories/settings.repository";
import { hasRolePermission } from "@/server/repositories/staff.repository";
import { enabledPaymentMethods } from "@/lib/payment-methods";
import { logServerError } from "@/server/logging";

/** Invoice numbering, payment terms and default tax come from Settings → Billing. */
async function billingPrefs(orgId: string) {
  const row = await settingsRepo.findOrganizationSettingsAdmin(orgId).catch(() => null);
  const settings = { ...settingsRepo.DEFAULT_ORGANIZATION_SETTINGS, ...(row ?? {}) };
  return {
    prefix: settings.invoice_prefix || "INV-",
    dueDays: settings.invoice_due_days ?? 14,
    taxRate: Number(settings.default_tax_rate_percent ?? 0),
  };
}

function dueDateFrom(days: number, from = new Date()) {
  if (!days || days <= 0) return null;
  const date = new Date(from);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

export async function getBillingContext(permission: import("@clinic/permissions").Permission = Permissions.BILLING_READ) {
  const staff = await requirePermission(permission);
  return staff.membership.organization_id;
}

export async function listBillingInvoices() {
  const orgId = await getBillingContext();
  return repo.listInvoices(orgId);
}

export async function getBillingInvoice(id: string) {
  const orgId = await getBillingContext();
  const [invoice, payments] = await Promise.all([repo.findInvoice(id, orgId), repo.listInvoicePayments(id)]);
  if (!invoice) throw new NotFoundError("Invoice not found");
  return { invoice, payments };
}

export async function getBillingFormData() {
  const orgId = await getBillingContext(Permissions.BILLING_INVOICE_CREATE);
  const [patients, facilities] = await Promise.all([repo.listPatientsForBilling(orgId), repo.listOrgFacilities(orgId)]);
  return { patients, facilities };
}

export async function createBillingInvoice(input: {
  facilityId: string;
  patientId: string;
  currencyCode?: string;
  items: { description: string; quantity: number; unitPrice: number; serviceId?: string | null }[];
}) {
  const staff = await requirePermission(Permissions.BILLING_INVOICE_CREATE);
  const orgId = staff.membership.organization_id;
  if (!input.items.length) throw new ValidationError("Add at least one line item.");
  const items = input.items.map((item) => {
    const lineTotal = Math.round(item.quantity * item.unitPrice * 100) / 100;
    return { ...item, lineTotal };
  });
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const prefs = await billingPrefs(orgId);
  const taxTotal = Math.round(subtotal * prefs.taxRate) / 100;
  const { createClient } = await import("@/lib/supabase/server");
  const supabase = await createClient();
  const { count } = await supabase.from("invoices").select("id", { count: "exact", head: true }).eq("organization_id", orgId);
  const invoiceNumber = `${prefs.prefix}${new Date().getFullYear()}-${String((count ?? 0) + 1).padStart(5, "0")}`;
  const created = await repo.createInvoice({
    organizationId: orgId,
    facilityId: input.facilityId,
    patientId: input.patientId,
    invoiceNumber,
    currencyCode: input.currencyCode || "UGX",
    subtotal,
    taxTotal,
    total: Math.round((subtotal + taxTotal) * 100) / 100,
    items,
  });
  return created.invoiceId;
}

export async function issueBillingInvoice(invoiceId: string) {
  const staff = await requirePermission(Permissions.BILLING_INVOICE_CREATE);
  const orgId = staff.membership.organization_id;
  const invoice = await repo.findInvoice(invoiceId, orgId);
  if (!invoice) throw new NotFoundError("Invoice not found");
  if (invoice.status !== "draft") throw new ValidationError("Only draft invoices can be issued.");
  const prefs = await billingPrefs(orgId);
  const issuedAt = new Date().toISOString();
  await repo.updateInvoiceStatus(invoiceId, orgId, { status: "issued", issued_at: issuedAt, due_at: dueDateFrom(prefs.dueDays) });
  await autoCreateInsuranceClaim(invoice, orgId, staff.user.id);
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
    const [{ data: patient }, { data: org }, sendNotification] = await Promise.all([
      admin.from("patients").select("first_name,last_name,email,phone").eq("id", invoice.patient_id).maybeSingle(),
      admin.from("organizations").select("name").eq("id", orgId).maybeSingle(),
      import("@/server/services/notification.service").then((m) => m.sendNotification),
    ]);
    if (patient) {
      const clinicName = org?.name ?? "the clinic";
      const patientName = [patient.first_name, patient.last_name].filter(Boolean).join(" ") || undefined;
      const amount = `${Number(invoice.total).toLocaleString()} ${invoice.currency_code}`;
      const base = {
        type: "invoice_issued" as const,
        recipientPatientId: invoice.patient_id,
        recipientEmail: patient.email ?? null,
        recipientPhone: patient.phone ?? null,
        recipientName: patientName,
        subject: `New invoice from ${clinicName}`,
        message: `Invoice ${invoice.invoice_number} for ${amount} has been issued. View and pay it in your patient portal under Billing & Results.`,
        metadata: { invoice_id: invoice.id, invoice_number: invoice.invoice_number, total: invoice.total, currency_code: invoice.currency_code },
      };
      for (const channel of ["in_app", "email", "sms"] as const) {
        try { await sendNotification({ ...base, channel }); } catch { /* notification is best-effort */ }
      }
    }
  } catch (notifyError) {
    logServerError("billing", "invoice-issue-notify-failed", notifyError, { invoiceId });
  }
  return invoiceId;
}

export async function autoCreateInsuranceClaim(invoice: { id: string; patient_id: string; facility_id: string | null; total: number; currency_code: string }, orgId: string, actorId: string | null) {
  try {
    const admin = (await import("@/lib/supabase/admin")).createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
    const { data: existing } = await admin.from("insurance_claims").select("id").eq("invoice_id", invoice.id).limit(1);
    if (existing?.length) return;
    const { data: policy } = await admin.from("patient_insurance_policies").select("id,insurance_scheme_id,coverage_percent,valid_from,valid_to,insurance_schemes(name,coverage_percent)").eq("patient_id", invoice.patient_id).eq("organization_id", orgId).eq("status", "active").limit(1).maybeSingle();
    if (!policy?.insurance_scheme_id || !invoice.facility_id) return;
    const today = new Date().toISOString().slice(0, 10);
    if ((policy.valid_from && String(policy.valid_from) > today) || (policy.valid_to && String(policy.valid_to) < today)) return;
    const scheme = policy.insurance_schemes as { name?: string; coverage_percent?: number | string | null } | null;
    const coverage = Number(policy.coverage_percent ?? scheme?.coverage_percent ?? 100);
    if (!Number.isFinite(coverage) || coverage <= 0) return;
    const claimedAmount = Math.round(Number(invoice.total) * coverage) / 100;
    if (claimedAmount <= 0) return;
    const { count } = await admin.from("insurance_claims").select("id", { count: "exact", head: true }).eq("organization_id", orgId);
    const claimNumber = `CLM-${new Date().getFullYear()}-${String((count ?? 0) + 1).padStart(5, "0")}`;
    const { error } = await admin.from("insurance_claims").insert({
      organization_id: orgId, facility_id: invoice.facility_id, patient_id: invoice.patient_id,
      invoice_id: invoice.id, insurance_scheme_id: policy.insurance_scheme_id, policy_id: policy.id,
      claim_number: claimNumber, claimed_amount: claimedAmount, currency_code: invoice.currency_code,
      diagnosis_summary: null, notes: `Auto-created on invoice issue${scheme?.name ? ` — ${scheme.name}` : ""} (${coverage}% cover)`,
      status: "submitted", submitted_at: new Date().toISOString(), created_by: actorId,
    });
    if (error && error.code !== "23505") throw error;
  } catch { /* auto-claim must never block invoicing */ }
}

export async function voidBillingInvoice(invoiceId: string) {
  const staff = await requirePermission(Permissions.BILLING_INVOICE_CREATE);
  const orgId = staff.membership.organization_id;
  const invoice = await repo.findInvoice(invoiceId, orgId);
  if (!invoice) throw new NotFoundError("Invoice not found");
  if (invoice.status === "paid" || invoice.status === "void") throw new ValidationError("This invoice cannot be voided.");
  const admin = (await import("@/lib/supabase/admin")).createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { count: completedPayments, error: paymentCheckError } = await admin
    .from("payments")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .eq("invoice_id", invoiceId)
    .eq("status", "completed");
  if (paymentCheckError) throw paymentCheckError;
  if ((completedPayments ?? 0) > 0) throw new ValidationError("Refund the recorded payments before voiding this invoice.");
  await repo.updateInvoiceStatus(invoiceId, orgId, { status: "void" });
  return invoiceId;
}

export async function recordBillingPayment(input: {
  invoiceId: string;
  amount: number;
  paymentMethod: string;
}) {
  const staff = await requirePermission(Permissions.BILLING_PAYMENT_CREATE);
  const orgId = staff.membership.organization_id;
  const invoice = await repo.findInvoice(input.invoiceId, orgId);
  if (!invoice) throw new NotFoundError("Invoice not found");
  if (invoice.status === "draft" || invoice.status === "void" || invoice.status === "refunded") {
    throw new ValidationError("Payments can only be recorded on issued invoices.");
  }
  if (input.amount <= 0) throw new ValidationError("Payment amount must be greater than zero.");
  const settings = { ...settingsRepo.DEFAULT_ORGANIZATION_SETTINGS, ...(await settingsRepo.findOrganizationSettingsAdmin(orgId).catch(() => null) ?? {}) };
  if ((settings.disabled_payment_methods ?? []).includes(input.paymentMethod)) {
    throw new ValidationError("This payment method is turned off in Settings → Billing.");
  }
  const newBalance = Math.round((invoice.balance - input.amount) * 100) / 100;
  if (newBalance < -0.005) throw new ValidationError("Payment exceeds the outstanding balance.");
  await repo.insertPayment({
    organizationId: orgId,
    facilityId: invoice.facility_id,
    invoiceId: invoice.id,
    patientId: invoice.patient_id,
    amount: input.amount,
    currencyCode: invoice.currency_code,
    paymentMethod: input.paymentMethod,
    receivedBy: staff.user.id,
  });
  const status = newBalance <= 0.005 ? "paid" : "partially_paid";
  await repo.updateInvoiceStatus(invoice.id, orgId, { balance: Math.max(0, newBalance), status });
  return invoice.id;
}

export async function refundBillingPayment(input: { paymentId: string; reason?: string }) {
  const staff = await requirePermission(Permissions.BILLING_PAYMENT_CREATE);
  const orgId = staff.membership.organization_id;
  const admin = (await import("@/lib/supabase/admin")).createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { data: payment, error: paymentError } = await admin
    .from("payments")
    .select("id,invoice_id,amount,status,currency_code,payment_method")
    .eq("id", input.paymentId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (paymentError) throw paymentError;
  if (!payment) throw new NotFoundError("Payment not found");
  if (payment.status !== "completed") throw new ValidationError("Only completed payments can be refunded.");
  const { data: invoice, error: invoiceError } = await admin
    .from("invoices")
    .select("id,status,total,balance")
    .eq("id", payment.invoice_id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (invoiceError) throw invoiceError;
  if (!invoice) throw new NotFoundError("Invoice not found");

  // Conditional update makes repeated clicks / concurrent requests safe: only one refund wins.
  const { data: refunded, error: refundError } = await admin
    .from("payments")
    .update({ status: "refunded" })
    .eq("id", payment.id)
    .eq("organization_id", orgId)
    .eq("status", "completed")
    .select("id")
    .maybeSingle();
  if (refundError) throw refundError;
  if (!refunded) throw new ValidationError("This payment was already refunded or changed.");

  const amount = Math.round(Number(payment.amount) * 100) / 100;
  if (invoice.status !== "void") {
    const total = Number(invoice.total);
    const balance = Math.min(total, Math.round((Number(invoice.balance) + amount) * 100) / 100);
    const status = balance <= 0.005 ? "paid" : balance >= total - 0.005 ? "issued" : "partially_paid";
    const { error: invoiceUpdateError } = await admin
      .from("invoices")
      .update({ balance, status })
      .eq("id", invoice.id)
      .eq("organization_id", orgId);
    if (invoiceUpdateError) throw invoiceUpdateError;
  }
  try {
    await admin.from("audit_logs").insert({
      organization_id: orgId,
      actor_user_id: staff.user.id,
      action: "billing.payment.refund",
      entity_type: "payments",
      entity_id: payment.id,
      before_data: { status: "completed", amount, payment_method: payment.payment_method },
      after_data: { status: "refunded", reason: input.reason?.trim() || null, invoice_id: invoice.id },
    });
  } catch (auditError) {
    logServerError("billing", "payment-refund-audit-failed", auditError, { paymentId: payment.id });
  }
  return invoice.id as string;
}

export async function getInvoiceReceipt(invoiceId: string) {
  const staff = await requirePermission(Permissions.BILLING_READ);
  const orgId = staff.membership.organization_id;
  const [invoice, payments] = await Promise.all([repo.findInvoice(invoiceId, orgId), repo.listInvoicePayments(invoiceId)]);
  if (!invoice) throw new NotFoundError("Invoice not found");
  const admin = (await import("@/lib/supabase/admin")).createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  const [orgResult, settingsRow] = await Promise.all([
    admin.from("organizations").select("name,legal_name,phone,email,address_line,city,district").eq("id", orgId).maybeSingle(),
    settingsRepo.findOrganizationSettingsAdmin(orgId).catch(() => null),
  ]);
  const settings = { ...settingsRepo.DEFAULT_ORGANIZATION_SETTINGS, ...(settingsRow ?? {}) };
  return {
    invoice,
    payments,
    organization: (orgResult.data ?? null) as { name?: string | null; legal_name?: string | null; phone?: string | null; email?: string | null; address_line?: string | null; city?: string | null; district?: string | null } | null,
    receiptFooter: settings.receipt_footer ?? null,
  };
}

export type InvoiceWorkspaceData = {
  invoice: {
    id: string;
    invoice_number: string;
    status: string;
    currency_code: string;
    subtotal: number;
    tax_total: number;
    total: number;
    balance: number;
    issued_at: string | null;
    due_at: string | null;
    created_at: string;
    facility_id: string;
    patient_id: string;
    patients: { id?: string; first_name?: string | null; last_name?: string | null; patient_number?: string | null; phone?: string | null } | null;
    facilities: { id?: string; name?: string | null } | null;
    invoice_items: { id: string; description: string; quantity: number; unit_price: number; line_total: number }[];
  };
  payments: {
    id: string;
    amount: number;
    currency_code: string;
    payment_method: string;
    status: string;
    provider: string | null;
    external_reference: string | null;
    paid_at: string;
  }[];
  organization: {
    name?: string | null;
    legal_name?: string | null;
    phone?: string | null;
    email?: string | null;
    address_line?: string | null;
    city?: string | null;
    district?: string | null;
  } | null;
  receiptFooter: string | null;
  canCreateInvoice: boolean;
  canRecordPayment: boolean;
  paymentMethods: { value: string; label: string }[];
};

/** Everything the in-page invoice dialog needs, loaded on demand. */
export async function getInvoiceWorkspace(invoiceId: string): Promise<InvoiceWorkspaceData> {
  const staff = await requirePermission(Permissions.BILLING_READ);
  const orgId = staff.membership.organization_id;
  const [invoice, payments] = await Promise.all([repo.findInvoice(invoiceId, orgId), repo.listInvoicePayments(invoiceId)]);
  if (!invoice) throw new NotFoundError("Invoice not found");
  const admin = (await import("@/lib/supabase/admin")).createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  const [orgResult, settingsRow, canCreateInvoice, canRecordPayment] = await Promise.all([
    admin.from("organizations").select("name,legal_name,phone,email,address_line,city,district").eq("id", orgId).maybeSingle(),
    settingsRepo.findOrganizationSettingsAdmin(orgId).catch(() => null),
    hasRolePermission(staff.membership.role_id, Permissions.BILLING_INVOICE_CREATE).catch(() => false),
    hasRolePermission(staff.membership.role_id, Permissions.BILLING_PAYMENT_CREATE).catch(() => false),
  ]);
  const settings = { ...settingsRepo.DEFAULT_ORGANIZATION_SETTINGS, ...(settingsRow ?? {}) };
  return {
    invoice: invoice as unknown as InvoiceWorkspaceData["invoice"],
    payments: (payments ?? []) as unknown as InvoiceWorkspaceData["payments"],
    organization: (orgResult.data ?? null) as InvoiceWorkspaceData["organization"],
    receiptFooter: settings.receipt_footer ?? null,
    canCreateInvoice,
    canRecordPayment,
    paymentMethods: enabledPaymentMethods(settings.disabled_payment_methods),
  };
}

export async function listUnbilledCharges() {
  const staff = await requirePermission(Permissions.BILLING_READ);
  const orgId = staff.membership.organization_id;
  const supabase = (await (await import("@/lib/supabase/server")).createClient()) as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { data, error } = await supabase.from("encounter_charges").select("*,patients!encounter_charges_patient_id_fkey(id,first_name,last_name,patient_number),encounters!encounter_charges_encounter_id_fkey(status,started_at)").eq("organization_id", orgId).eq("status", "pending").order("created_at", { ascending: false }).limit(300);
  if (error) throw error;
  return data ?? [];
}

export async function createInvoiceFromCharges(input: { chargeIds: string[]; facilityId: string }) {
  const staff = await requirePermission(Permissions.BILLING_INVOICE_CREATE);
  const orgId = staff.membership.organization_id;
  const chargeRepo = await import("@/server/repositories/charge.repository");
  const charges = await chargeRepo.findPendingChargesByIds(input.chargeIds, orgId);
  if (!charges.length) throw new ValidationError("No pending charges selected.");
  const byPatientFacility = new Map<string, typeof charges>();
  for (const charge of charges) {
    const facilityKey = (charge.facility_id as string | null) ?? input.facilityId;
    const key = `${charge.patient_id as string}:${facilityKey}`;
    byPatientFacility.set(key, [...(byPatientFacility.get(key) ?? []), charge]);
  }
  const invoiceIds: string[] = [];
  const invoices: { id: string; invoiceNumber: string; patientName: string; total: number; currencyCode: string }[] = [];
  const patientNames = new Map<string, string>();
  try {
    const allPatients = await repo.listPatientsForBilling(orgId);
    for (const patient of allPatients) {
      patientNames.set(patient.id, [patient.first_name, patient.last_name].filter(Boolean).join(" ").trim() || "Patient");
    }
  } catch { /* patient display names are cosmetic */ }
  for (const patientCharges of byPatientFacility.values()) {
    const patientId = patientCharges[0].patient_id as string;
    const facilityId = (patientCharges[0].facility_id as string | null) ?? input.facilityId;
    const items = patientCharges.map((charge) => ({
      description: charge.description as string,
      quantity: Number(charge.quantity),
      unitPrice: Number(charge.unit_price),
      lineTotal: Number(charge.total),
    }));
    const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const prefs = await billingPrefs(orgId);
    const taxTotal = Math.round(subtotal * prefs.taxRate) / 100;
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { count } = await supabase.from("invoices").select("id", { count: "exact", head: true }).eq("organization_id", orgId);
    const invoiceNumber = `${prefs.prefix}${new Date().getFullYear()}-${String((count ?? 0) + 1).padStart(5, "0")}`;
    const currencyCode = (patientCharges[0].currency_code as string) ?? "UGX";
    const total = Math.round((subtotal + taxTotal) * 100) / 100;
    const created = await repo.createInvoice({
      organizationId: orgId, facilityId, patientId, invoiceNumber,
      currencyCode, subtotal, taxTotal, total, items,
    });
    const itemIds = created.itemIds;
    const chargeItemMap: Record<string, string> = {};
    patientCharges.forEach((charge, index) => { chargeItemMap[charge.id as string] = itemIds[index] ?? ""; });
    await chargeRepo.markChargesInvoiced(patientCharges.map((c) => c.id as string), chargeItemMap, orgId);
    invoiceIds.push(created.invoiceId);
    invoices.push({ id: created.invoiceId, invoiceNumber, patientName: patientNames.get(patientId) ?? "Patient", total, currencyCode });
  }
  return { invoiceIds, invoices };
}
