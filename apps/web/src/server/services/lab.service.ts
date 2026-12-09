import "server-only";
import { Permissions } from "@clinic/permissions";
import { NotFoundError, ValidationError } from "@/server/errors";
import { requirePermission } from "@/server/permissions/require-permission";
import * as repo from "@/server/repositories/lab.repository";
import * as charges from "@/server/repositories/charge.repository";

async function orgContext(permission: import("@clinic/permissions").Permission) {
  const staff = await requirePermission(permission);
  return { orgId: staff.membership.organization_id, userId: staff.user.id };
}

export async function listLabOrders() {
  const { orgId } = await orgContext(Permissions.LAB_READ);
  return repo.listLabOrders(orgId);
}

export async function getLabOrder(id: string) {
  const { orgId } = await orgContext(Permissions.LAB_READ);
  const order = await repo.findLabOrder(id, orgId);
  if (!order) throw new NotFoundError("Lab order not found");
  return order;
}

export async function getOutstandingLabTestsForEncounter(encounterId: string) {
  const { orgId } = await orgContext(Permissions.LAB_ORDER);
  const encounter = (await repo.listOrderableEncounters(orgId)).find((item) => item.id === encounterId);
  if (!encounter) throw new NotFoundError("Encounter not found");
  return repo.listOutstandingLabTests(orgId, encounter.patient_id);
}

async function withCatalogPricing<T extends { name?: string | null; price?: number | null; currency_code?: string | null }>(orgId: string, tests: T[]) {
  const catalog = await charges.listStandardCharges(orgId).catch(() => [] as { name?: string; category?: string; price?: number; currency_code?: string }[]);
  // Effective price = Settings → Billing standard_charges catalog when a
  // charge name contains the test name (procedure category preferred),
  // otherwise the price stored on the test itself.
  return tests.map((test) => {
    const name = (test.name ?? "").toLowerCase();
    if (!name) return test;
    const match = catalog
      .filter((charge) => Number(charge.price ?? 0) > 0 && (charge.name ?? "").toLowerCase().includes(name))
      .sort((a, b) => (a.category === "procedure" ? 0 : 1) - (b.category === "procedure" ? 0 : 1))[0];
    return match ? { ...test, price: Number(match.price), currency_code: match.currency_code ?? test.currency_code } : test;
  });
}

export async function getLabTests() {
  const { orgId } = await orgContext(Permissions.LAB_READ);
  return withCatalogPricing(orgId, await repo.listLabTests(orgId, true));
}

export async function getLabOrderForm() {
  const { orgId } = await orgContext(Permissions.LAB_ORDER);
  const [encounters, tests, departments] = await Promise.all([repo.listOrderableEncounters(orgId, { activeOnly: true }), repo.listLabTests(orgId), repo.listLabDepartments(orgId)]);
  return { encounters, tests: await withCatalogPricing(orgId, tests), departments };
}

export async function createLabOrder(input: { encounterId: string; priority: string; clinicalNotes: string | null; testIds: string[] }) {
  const { orgId, userId } = await orgContext(Permissions.LAB_ORDER);
  if (!input.testIds.length) throw new ValidationError("Select at least one test.");
  const encounter = (await repo.listOrderableEncounters(orgId)).find((item) => item.id === input.encounterId);
  if (!encounter) throw new NotFoundError("Encounter not found");
  if (!encounter.facility_id || !encounter.department_id) throw new ValidationError("This encounter is missing facility or department context.");
  return repo.createLabOrder({
    organizationId: orgId, facilityId: encounter.facility_id, departmentId: encounter.department_id,
    encounterId: input.encounterId, patientId: encounter.patient_id, orderedBy: userId,
    priority: input.priority, clinicalNotes: input.clinicalNotes, testIds: input.testIds,
  });
}

type LabResultRow = {
  id: string;
  result_value: string | null;
  result_text: string | null;
  unit: string | null;
  reference_range: string | null;
  abnormal_flag: string | null;
  approved_at: string | null;
  patient_visible: boolean;
  resulted_at: string | null;
};

type LabItemRow = {
  id: string;
  status: string;
  lab_results?: LabResultRow | LabResultRow[] | null;
  lab_tests?: { name?: string | null; code?: string | null; price?: number | null; currency_code?: string | null } | null;
};

type LabOrderRow = {
  id: string;
  status: string;
  priority: string;
  patient_id: string;
  encounter_id: string;
  organization_id: string;
  ordered_at: string;
  completed_at: string | null;
  clinician_notified_at?: string | null;
  lab_order_items?: LabItemRow[] | null;
};

function orderItems(order: LabOrderRow): LabItemRow[] {
  return Array.isArray(order.lab_order_items) ? order.lab_order_items : [];
}

function itemResult(item: LabItemRow): LabResultRow | null {
  const rows = item.lab_results == null ? [] : Array.isArray(item.lab_results) ? item.lab_results : [item.lab_results];
  return rows[0] ?? null;
}

function hasResultContent(result: LabResultRow | null): boolean {
  if (!result) return false;
  return Boolean((result.result_value ?? "").trim() || (result.result_text ?? "").trim());
}

async function requireOrder(orderId: string, orgId: string): Promise<LabOrderRow> {
  const order = (await repo.findLabOrder(orderId, orgId)) as unknown as LabOrderRow | null;
  if (!order) throw new NotFoundError("Lab order not found");
  return order;
}

function requireItem(order: LabOrderRow, itemId: string): LabItemRow {
  const item = orderItems(order).find((row) => row.id === itemId);
  if (!item) throw new NotFoundError("This test is not part of the selected lab order.");
  return item;
}

/**
 * Keep the order header consistent with its tests.
 *
 * An order only becomes `completed` after every live test has an *approved*
 * result. Entering a result alone is not enough — that prevents the visit from
 * being completed while a result still needs approval.
 */
async function syncOrderStatus(order: LabOrderRow, orgId: string) {
  const items = orderItems(order);
  const live = items.filter((item) => item.status !== "cancelled");
  const allApproved = live.length > 0 && live.every((item) => {
    const result = itemResult(item);
    return item.status === "completed" && hasResultContent(result) && Boolean(result?.approved_at);
  });
  const anyProcessing = live.some((item) => ["processing", "completed"].includes(item.status));
  const anyCollected = live.some((item) => ["sample_collected", "processing", "completed"].includes(item.status));
  const target = allApproved ? "completed" : anyProcessing ? "processing" : anyCollected ? "sample_collected" : "ordered";

  if (order.status !== target || (target === "completed" && !order.completed_at) || (target !== "completed" && order.completed_at)) {
    await repo.updateLabOrderStatus(order.id, orgId, {
      status: target,
      completed_at: target === "completed" ? order.completed_at ?? new Date().toISOString() : null,
    });
  }
  if (target === "completed") {
    await chargeCompletedLabOrder(order as unknown as Record<string, unknown>);
    await markClinicianNotified(order, orgId);
  }
  return target;
}

async function refreshAndSync(orderId: string, orgId: string) {
  const order = await requireOrder(orderId, orgId);
  await syncOrderStatus(order, orgId);
}

async function markClinicianNotified(order: LabOrderRow, orgId: string) {
  if (order.clinician_notified_at) return;
  try {
    await repo.markOrderNotified(order.id, orgId);
  } catch {
    // The workflow must never fail because an advisory notification flag failed.
  }
}

export async function collectLabSample(itemId: string, orderId: string) {
  const { orgId, userId } = await orgContext(Permissions.LAB_RESULT_WRITE);
  const order = await requireOrder(orderId, orgId);
  const item = requireItem(order, itemId);
  if (item.status === "cancelled") throw new ValidationError("This test was cancelled.");
  if (item.status !== "ordered") throw new ValidationError("This sample has already been collected.");
  await repo.updateLabOrderItemStatus(itemId, { status: "sample_collected", collected_by: userId, collected_at: new Date().toISOString() });
  await refreshAndSync(orderId, orgId);
}

export async function setLabItemProcessing(itemId: string, orderId: string) {
  const { orgId } = await orgContext(Permissions.LAB_RESULT_WRITE);
  const order = await requireOrder(orderId, orgId);
  const item = requireItem(order, itemId);
  if (item.status === "cancelled") throw new ValidationError("This test was cancelled.");
  if (item.status !== "sample_collected") throw new ValidationError("Collect the sample before starting processing.");
  await repo.updateLabOrderItemStatus(itemId, { status: "processing" });
  await refreshAndSync(orderId, orgId);
}

export async function saveLabResult(input: { itemId: string; orderId: string; patientId: string; resultValue: string | null; unit: string | null; referenceRange: string | null; abnormalFlag: string | null; resultText: string | null }) {
  const { orgId, userId } = await orgContext(Permissions.LAB_RESULT_WRITE);
  const order = await requireOrder(input.orderId, orgId);
  const item = requireItem(order, input.itemId);
  if (item.status === "cancelled") throw new ValidationError("This test was cancelled.");
  if (order.patient_id !== input.patientId) throw new ValidationError("This result does not match the patient on the lab order.");
  const existing = itemResult(item);
  if (existing?.approved_at) throw new ValidationError("This result has been approved and can no longer be edited.");
  if (item.status !== "processing" && item.status !== "completed") {
    throw new ValidationError(item.status === "ordered" ? "Collect the sample before entering a result." : "Start processing the sample before entering a result.");
  }
  const resultValue = input.resultValue?.trim() || null;
  const resultText = input.resultText?.trim() || null;
  if (!resultValue && !resultText) throw new ValidationError("Enter a result value or a comment. Blank results are not accepted.");

  await repo.upsertLabResult({
    organizationId: orgId,
    labOrderItemId: input.itemId,
    patientId: input.patientId,
    resultValue,
    unit: input.unit?.trim() || null,
    referenceRange: input.referenceRange?.trim() || null,
    abnormalFlag: input.abnormalFlag || null,
    resultText,
    resultedBy: userId,
  });
  await repo.updateLabOrderItemStatus(input.itemId, { status: "completed", completed_at: new Date().toISOString() });
  await refreshAndSync(input.orderId, orgId);
}

function findResult(order: LabOrderRow, resultId: string): { item: LabItemRow; result: LabResultRow } {
  for (const item of orderItems(order)) {
    const result = itemResult(item);
    if (result?.id === resultId) return { item, result };
  }
  throw new NotFoundError("Lab result not found on this order.");
}

export async function approveLabResultAction(resultId: string, orderId: string) {
  const { orgId, userId } = await orgContext(Permissions.LAB_RESULT_APPROVE);
  const order = await requireOrder(orderId, orgId);
  const { item, result } = findResult(order, resultId);
  if (item.status === "cancelled") throw new ValidationError("This test was cancelled.");
  if (!hasResultContent(result)) throw new ValidationError("Enter a result value or comment before approving.");
  if (!result.approved_at) await repo.approveLabResult(resultId, orgId, userId);
  await refreshAndSync(orderId, orgId);
}

export async function approveAndReleaseLabResult(resultId: string, orderId: string) {
  const { orgId, userId } = await orgContext(Permissions.LAB_RESULT_APPROVE);
  const order = await requireOrder(orderId, orgId);
  const { item, result } = findResult(order, resultId);
  if (item.status === "cancelled") throw new ValidationError("This test was cancelled.");
  if (!hasResultContent(result)) throw new ValidationError("Enter a result value or comment before approving.");
  if (!result.approved_at) await repo.approveLabResult(resultId, orgId, userId);
  await repo.setLabResultPatientVisible(resultId, orgId, true);
  await refreshAndSync(orderId, orgId);
  await notifyResultReady(orgId, orderId, "laboratory");
}

export async function setLabResultVisibility(resultId: string, orderId: string, visible: boolean) {
  const { orgId } = await orgContext(Permissions.LAB_RESULT_APPROVE);
  const order = await requireOrder(orderId, orgId);
  const { result } = findResult(order, resultId);
  if (visible && !result.approved_at) throw new ValidationError("Only approved results can be released to the patient.");
  await repo.setLabResultPatientVisible(resultId, orgId, visible);
  if (visible) await notifyResultReady(orgId, orderId, "laboratory");
}

export async function createLabTest(input: { code: string; name: string; description: string | null; specimenType: string | null; defaultUnit: string | null; referenceRangeText: string | null; price: number | null; departmentId: string | null; isActive?: boolean }) {
  const staff = await requirePermission(Permissions.DEPARTMENT_MANAGE);
  const orgId = staff.membership.organization_id;
  if (!input.code.trim() || !input.name.trim()) throw new ValidationError("Code and name are required.");
  let price = input.price ?? 0;
  if (price <= 0) {
    const { findStandardCharge } = await import("@/server/repositories/charge.repository");
    const catalog = await findStandardCharge(orgId, "procedure", input.name).catch(() => null) ?? await findStandardCharge(orgId, "other", input.name).catch(() => null);
    price = Number(catalog?.price ?? 0);
  }
  return repo.createLabTest({ ...input, price, organizationId: orgId });
}

async function chargeCompletedLabOrder(order: Record<string, unknown> | null) {
  if (!order) return;
  const orgId = order.organization_id as string;
  const encounterId = order.encounter_id as string;
  const patientId = order.patient_id as string;
  const facilityId = (order.facility_id as string | null) ?? null;
  const items = (order.lab_order_items ?? []) as { id?: string; status?: string; lab_tests?: { name?: string; code?: string; price?: number; currency_code?: string } | null }[];
  for (const item of items) {
    const test = item.lab_tests;
    if (!item.id || !test) continue;
    // Pricing is catalog-driven: the Settings → Billing standard_charges
    // catalog wins; lab_tests.price is only a fallback for unpriced tests.
    let unitPrice = Number(test.price ?? 0);
    let currencyCode = test.currency_code ?? "UGX";
    try {
      const { findStandardCharge } = await import("@/server/repositories/charge.repository");
      const catalog = await findStandardCharge(orgId, "procedure", test.name ?? "").catch(() => null)
        ?? await findStandardCharge(orgId, "other", test.name ?? "").catch(() => null);
      if (catalog && Number(catalog.price ?? 0) > 0) {
        unitPrice = Number(catalog.price);
        currencyCode = catalog.currency_code ?? currencyCode;
      }
    } catch { /* fall back to the test's own price */ }
    if (unitPrice <= 0) continue;
    try {
      await charges.insertCharge({
        organizationId: orgId, encounterId, patientId, facilityId,
        chargeType: "laboratory", description: `Lab: ${test.name ?? test.code ?? "test"}`,
        quantity: 1, unitPrice, currencyCode,
        sourceType: "lab_order_item", sourceId: item.id,
      });
    } catch {
      // Charge capture must never break the lab workflow.
    }
  }
}

async function notifyResultReady(orgId: string, orderId: string, kind: "laboratory" | "imaging") {
  try {
    const order = await repo.findLabOrder(orderId, orgId);
    const patientId = (order as { patient_id?: string } | null)?.patient_id;
    if (!patientId) return;
    const admin = (await import("@/lib/supabase/admin")).createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
    const { data: patient } = await admin.from("patients").select("first_name,last_name,phone").eq("id", patientId).maybeSingle();
    if (!patient) return;
    const { sendNotification } = await import("@/server/services/notification.service");
    const name = `${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim();
    const message = `Hello ${name}, your ${kind} result is ready. Please visit the hospital or check your patient portal.`;
    const base = { type: "result_ready" as const, recipientPatientId: patientId, recipientPhone: patient.phone ?? null, recipientName: name, subject: `${kind === "laboratory" ? "Lab" : "Imaging"} result ready`, message, metadata: { orderId } };
    await sendNotification({ ...base, channel: "in_app" });
    if (patient.phone) await sendNotification({ ...base, channel: "sms" });
  } catch { /* notification must never break approval */ }
}

export async function updateLabTestDetails(input: { id: string; code: string; name: string; description: string | null; specimenType: string | null; defaultUnit: string | null; referenceRangeText: string | null; price: number; departmentId: string | null; isActive: boolean }) {
  const staff = await requirePermission(Permissions.DEPARTMENT_MANAGE);
  if (!input.code.trim() || !input.name.trim()) throw new ValidationError("Code and name are required.");
  await repo.updateLabTest({ ...input, organizationId: staff.membership.organization_id });
}
