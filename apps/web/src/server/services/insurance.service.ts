import "server-only";
import { Permissions } from "@clinic/permissions";
import { NotFoundError, ValidationError } from "@/server/errors";
import { requirePermission } from "@/server/permissions/require-permission";
import { hasRolePermission } from "@/server/repositories/staff.repository";
import * as repo from "@/server/repositories/insurance.repository";
import * as billingRepo from "@/server/repositories/billing.repository";

async function orgContext(permission: import("@clinic/permissions").Permission) {
  const staff = await requirePermission(permission);
  return { orgId: staff.membership.organization_id, userId: staff.user.id };
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

const CLAIM_TRANSITIONS: Record<string, string[]> = {
  under_review: ["submitted", "under_review"],
  approved: ["submitted", "under_review", "approved"],
  denied: ["submitted", "under_review", "approved"],
  paid: ["under_review", "approved", "partially_paid"],
};

export async function listInsuranceClaims() {
  const { orgId } = await orgContext(Permissions.INSURANCE_READ);
  return repo.listClaims(orgId);
}

export async function getInsuranceClaim(id: string) {
  const { orgId } = await orgContext(Permissions.INSURANCE_READ);
  const claim = await repo.findClaim(id, orgId);
  if (!claim) throw new NotFoundError("Claim not found");
  return claim;
}

export type InsuranceSchemeOption = {
  id: string;
  name: string;
  scheme_type: string;
  coverage_percent: number;
  contact_phone?: string | null;
  contact_email?: string | null;
  preauth_required?: boolean;
  is_active?: boolean;
};
export type InsurancePatientOption = { id: string; first_name: string | null; last_name: string | null; patient_number: string | null };
export type InsuranceInvoiceOption = {
  id: string;
  invoice_number: string;
  patient_id: string;
  total: number;
  balance: number;
  currency_code: string;
  status: string;
  patients?: InsurancePatientOption | null;
};
export type InsurancePolicyRow = {
  id: string;
  policy_number: string;
  member_number: string | null;
  group_number?: string | null;
  coverage_percent: number | null;
  valid_from: string | null;
  valid_to: string | null;
  status: string;
  insurance_schemes?: { id?: string; name?: string | null; scheme_type?: string | null; coverage_percent?: number | null } | null;
};
export type InsuranceClaimWorkspace = {
  claim: {
    id: string;
    claim_number: string;
    status: string;
    claimed_amount: number;
    approved_amount: number | null;
    paid_amount: number | null;
    currency_code: string;
    diagnosis_summary: string | null;
    notes: string | null;
    submitted_at: string | null;
    processed_at: string | null;
    created_at: string;
    patients: InsurancePatientOption | null;
    insurance_schemes: { id?: string; name?: string | null; scheme_type?: string | null; coverage_percent?: number | null } | null;
    invoices: { id?: string; invoice_number?: string | null; total?: number | null; balance?: number | null; currency_code?: string | null; status?: string | null } | null;
  };
  canProcess: boolean;
  canSubmit: boolean;
};
export type ClaimFormBundle = {
  invoices: InsuranceInvoiceOption[];
  schemes: InsuranceSchemeOption[];
  patients: InsurancePatientOption[];
  facilities: { id: string; name: string }[];
};
export type SchemesDirectory = { schemes: InsuranceSchemeOption[]; canManage: boolean };
export type PoliciesDirectory = { policies: InsurancePolicyRow[]; canManage: boolean; patients: InsurancePatientOption[]; schemes: InsuranceSchemeOption[] };

/** Loads one claim for the in-page claim dialog. */
export async function getInsuranceClaimWorkspace(claimId: string): Promise<InsuranceClaimWorkspace> {
  const staff = await requirePermission(Permissions.INSURANCE_READ);
  const orgId = staff.membership.organization_id;
  const claim = await repo.findClaim(claimId, orgId);
  if (!claim) throw new NotFoundError("Claim not found");
  const [canProcess, canSubmit] = await Promise.all([
    hasRolePermission(staff.membership.role_id, Permissions.INSURANCE_CLAIM_PROCESS).catch(() => false),
    hasRolePermission(staff.membership.role_id, Permissions.INSURANCE_CLAIM_CREATE).catch(() => false),
  ]);
  return { claim: claim as InsuranceClaimWorkspace["claim"], canProcess, canSubmit };
}

export async function getClaimFormBundle(): Promise<ClaimFormBundle> {
  const staff = await requirePermission(Permissions.INSURANCE_CLAIM_CREATE);
  const orgId = staff.membership.organization_id;
  const [invoices, schemes, patients, facilities] = await Promise.all([
    repo.listIssuedInvoices(orgId),
    repo.listSchemes(orgId),
    repo.listPatients(orgId),
    billingRepo.listOrgFacilities(orgId),
  ]);
  return { invoices, schemes, patients, facilities };
}

export async function getSchemesDirectory(): Promise<SchemesDirectory> {
  const staff = await requirePermission(Permissions.INSURANCE_READ);
  const orgId = staff.membership.organization_id;
  const [schemes, canManage] = await Promise.all([
    repo.listSchemes(orgId),
    hasRolePermission(staff.membership.role_id, Permissions.INSURANCE_MANAGE).catch(() => false),
  ]);
  return { schemes, canManage };
}

export async function getPoliciesDirectory(): Promise<PoliciesDirectory> {
  const staff = await requirePermission(Permissions.INSURANCE_READ);
  const orgId = staff.membership.organization_id;
  const [policies, canManage] = await Promise.all([
    repo.listPatientPolicies(orgId),
    hasRolePermission(staff.membership.role_id, Permissions.INSURANCE_MANAGE).catch(() => false),
  ]);
  let patients: InsurancePatientOption[] = [];
  let schemes: InsuranceSchemeOption[] = [];
  if (canManage) {
    [patients, schemes] = await Promise.all([repo.listPatients(orgId), repo.listSchemes(orgId)]);
  }
  return { policies, canManage, patients, schemes };
}

export async function getClaimFormData() {
  const { orgId } = await orgContext(Permissions.INSURANCE_CLAIM_CREATE);
  const [invoices, schemes, patients] = await Promise.all([repo.listIssuedInvoices(orgId), repo.listSchemes(orgId), repo.listPatients(orgId)]);
  return { invoices, schemes, patients };
}

export async function createInsuranceClaim(input: { invoiceId: string | null; insuranceSchemeId: string; policyId: string | null; patientId: string; facilityId: string; claimedAmount: number; currencyCode: string; diagnosisSummary: string | null; notes: string | null }) {
  const { orgId, userId } = await orgContext(Permissions.INSURANCE_CLAIM_CREATE);
  if (input.claimedAmount <= 0) throw new ValidationError("Claimed amount must be greater than zero.");
  const claimNumber = await repo.nextClaimNumber(orgId);
  const id = await repo.createClaim({
    organizationId: orgId, facilityId: input.facilityId, patientId: input.patientId,
    invoiceId: input.invoiceId, insuranceSchemeId: input.insuranceSchemeId, policyId: input.policyId,
    claimNumber, claimedAmount: input.claimedAmount, currencyCode: input.currencyCode,
    diagnosisSummary: input.diagnosisSummary, notes: input.notes, createdBy: userId,
  });
  if (input.invoiceId) {
    await repo.updateClaim(id, orgId, { status: "submitted", submitted_at: new Date().toISOString() });
  }
  return id;
}

export async function submitInsuranceClaim(claimId: string) {
  const { orgId } = await orgContext(Permissions.INSURANCE_CLAIM_CREATE);
  const claim = await repo.findClaim(claimId, orgId);
  if (!claim) throw new NotFoundError("Claim not found");
  if (claim.status !== "draft") throw new ValidationError("Only draft claims can be submitted.");
  await repo.updateClaim(claimId, orgId, { status: "submitted", submitted_at: new Date().toISOString() });
}

async function postInsurancePayment(input: { organizationId: string; claimId: string; claimNumber: string; invoiceId: string; amount: number; schemeName: string | null; actorId: string }) {
  const admin = (await import("@/lib/supabase/admin")).createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { data: invoice, error: invoiceError } = await admin
    .from("invoices")
    .select("id,facility_id,patient_id,balance,status,currency_code")
    .eq("id", input.invoiceId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();
  if (invoiceError) throw invoiceError;
  if (!invoice || ["draft", "void", "refunded"].includes(invoice.status)) return 0;
  const balance = Number(invoice.balance);
  if (balance <= 0.005) return 0;
  const applied = Math.min(roundMoney(input.amount), balance);
  if (applied <= 0) return 0;
  const { error: paymentError } = await admin.from("payments").insert({
    organization_id: input.organizationId,
    facility_id: invoice.facility_id,
    invoice_id: invoice.id,
    patient_id: invoice.patient_id,
    amount: applied,
    currency_code: invoice.currency_code,
    payment_method: "insurance",
    provider: input.schemeName,
    external_reference: input.claimNumber,
    status: "completed",
    received_by: input.actorId,
  });
  if (paymentError) throw paymentError;
  const newBalance = Math.max(0, roundMoney(balance - applied));
  const { error: updateError } = await admin
    .from("invoices")
    .update({ balance: newBalance, status: newBalance <= 0.005 ? "paid" : "partially_paid" })
    .eq("id", invoice.id)
    .eq("organization_id", input.organizationId);
  if (updateError) throw updateError;
  return applied;
}

export async function processInsuranceClaim(claimId: string, action: "under_review" | "approved" | "denied" | "paid", approvedAmount?: number, paidAmount?: number) {
  const { orgId, userId } = await orgContext(Permissions.INSURANCE_CLAIM_PROCESS);
  const claim = await repo.findClaim(claimId, orgId);
  if (!claim) throw new NotFoundError("Claim not found");
  if (!(CLAIM_TRANSITIONS[action] ?? []).includes(claim.status)) {
    throw new ValidationError(`A ${String(claim.status).replace("_", " ")} claim cannot be moved to ${action.replace("_", " ")}.`);
  }
  const claimed = Number(claim.claimed_amount);
  const alreadyPaid = Number(claim.paid_amount ?? 0);
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { status: action, processed_at: now };

  if (action === "approved") {
    const approved = approvedAmount ?? claimed;
    if (!Number.isFinite(approved) || approved < 0) throw new ValidationError("Approved amount must be zero or more.");
    if (approved > claimed + 0.005) throw new ValidationError("Approved amount cannot exceed the claimed amount.");
    patch.approved_amount = roundMoney(approved);
  } else if (action === "paid") {
    const basis = claim.approved_amount != null ? Number(claim.approved_amount) : claimed;
    const outstanding = roundMoney(basis - alreadyPaid);
    if (outstanding <= 0.005) throw new ValidationError("This claim has no approved balance left to pay.");
    const payout = paidAmount != null ? roundMoney(paidAmount) : outstanding;
    if (!Number.isFinite(payout) || payout <= 0) throw new ValidationError("Paid amount must be greater than zero.");
    if (payout > outstanding + 0.005) throw new ValidationError("Paid amount cannot exceed the approved outstanding balance.");
    if (claim.invoice_id) {
      const scheme = claim.insurance_schemes as { name?: string | null } | null;
      await postInsurancePayment({
        organizationId: orgId, claimId: claim.id, claimNumber: claim.claim_number,
        invoiceId: claim.invoice_id, amount: payout, schemeName: scheme?.name ?? null, actorId: userId,
      });
    }
    const totalPaid = roundMoney(alreadyPaid + payout);
    patch.paid_amount = totalPaid;
    patch.status = totalPaid + 0.005 >= basis ? "paid" : "partially_paid";
  }
  await repo.updateClaim(claimId, orgId, patch);
}

export async function listSchemes() {
  const { orgId } = await orgContext(Permissions.INSURANCE_READ);
  return repo.listSchemes(orgId);
}

export async function listPolicies() {
  const { orgId } = await orgContext(Permissions.INSURANCE_READ);
  return repo.listPatientPolicies(orgId);
}

export async function getPolicyFormData() {
  const { orgId } = await orgContext(Permissions.INSURANCE_MANAGE);
  const [patients, schemes] = await Promise.all([repo.listPatients(orgId), repo.listSchemes(orgId)]);
  return { patients, schemes };
}

export async function createInsuranceScheme(input: { name: string; schemeType: string; contactPhone: string | null; contactEmail: string | null; preauthRequired: boolean; coveragePercent: number }) {
  const { orgId } = await orgContext(Permissions.INSURANCE_MANAGE);
  if (!input.name.trim()) throw new ValidationError("Scheme name is required.");
  return repo.createScheme({ ...input, organizationId: orgId });
}

export async function createPatientPolicy(input: { patientId: string; insuranceSchemeId: string; policyNumber: string; memberNumber: string | null; groupNumber: string | null; coveragePercent: number | null; validFrom: string | null; validTo: string | null }) {
  const { orgId } = await orgContext(Permissions.INSURANCE_MANAGE);
  if (!input.policyNumber.trim()) throw new ValidationError("Policy number is required.");
  return repo.createPolicy({ ...input, organizationId: orgId });
}
