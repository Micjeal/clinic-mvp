import "server-only";
import { chargeFromCatalog } from "@/server/services/charge-hooks";
import { createAdminClient } from "@/lib/supabase/admin";
import { logServerError } from "@/server/logging";
import { Permissions } from "@clinic/permissions";
import { NotFoundError, ValidationError } from "@/server/errors";
import { requirePermission } from "@/server/permissions/require-permission";
import { chargeConsultation } from "@/server/services/reception.service";
import * as repo from "@/server/repositories/ward.repository";

async function orgContext(permission: import("@clinic/permissions").Permission) {
  const staff = await requirePermission(permission);
  return { orgId: staff.membership.organization_id, userId: staff.user.id };
}

export async function listWardBoard() {
  const { orgId } = await orgContext(Permissions.WARD_READ);
  const [wards, admissions] = await Promise.all([repo.listWards(orgId), repo.listAdmissions(orgId)]);
  return { wards, admissions };
}

export async function getAdmission(id: string) {
  const { orgId } = await orgContext(Permissions.WARD_READ);
  const admission = await repo.findAdmission(id, orgId);
  if (!admission) throw new NotFoundError("Admission not found");
  return admission;
}

export async function getAdmissionForm() {
  const { orgId } = await orgContext(Permissions.ADMISSION_MANAGE);
  const [wards, patients, facilities] = await Promise.all([repo.listWards(orgId), repo.listPatients(orgId), repo.listFacilities(orgId)]);
  return { wards, patients, facilities };
}

export async function admitPatient(input: { patientId: string; wardId: string; bedId: string | null; facilityId: string; encounterId: string | null; reasonForAdmission: string | null; diagnosisOnAdmission: string | null }) {
  const { orgId, userId } = await orgContext(Permissions.ADMISSION_MANAGE);
  const ward = (await repo.listWards(orgId)).find((item) => item.id === input.wardId);
  if (!ward) throw new NotFoundError("Ward not found");
  const beds = (ward.beds ?? []) as { id: string; status: string }[];
  let bedId = input.bedId;
  if (!bedId) {
    const free = beds.find((bed) => bed.status === "available");
    if (!free) throw new ValidationError("No available beds in this ward.");
    bedId = free.id;
  } else {
    const bed = beds.find((item) => item.id === bedId);
    if (!bed || bed.status !== "available") throw new ValidationError("That bed is not available.");
  }

  const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;

  // Resolve the linked encounter. Admitting from a clinic visit keeps that
  // encounter open as the inpatient stay; a direct admission creates one so
  // ward vitals, notes, charges and discharge always have a home.
  let encounterId = input.encounterId;
  if (encounterId) {
    const { data: existingEncounter, error: encounterError } = await admin.from("encounters")
      .select("id,patient_id,status")
      .eq("id", encounterId).eq("organization_id", orgId).maybeSingle();
    if (encounterError) throw encounterError;
    if (!existingEncounter) throw new ValidationError("The linked visit could not be found.");
    if (existingEncounter.patient_id !== input.patientId) throw new ValidationError("The linked visit belongs to a different patient.");
    if (["completed", "cancelled"].includes(existingEncounter.status)) throw new ValidationError("That visit is already closed. Admit the patient as a new inpatient stay instead.");
  } else {
    let departmentId: string | null = ward.department_id ?? null;
    if (!departmentId) {
      const { data: department, error: departmentError } = await admin.from("departments")
        .select("id").eq("organization_id", orgId).eq("facility_id", input.facilityId).eq("is_active", true)
        .order("sort_order", { ascending: true }).limit(1).maybeSingle();
      if (departmentError) throw departmentError;
      departmentId = department?.id ?? null;
    }
    if (!departmentId) throw new ValidationError("Add a department to this facility before admitting patients.");
    const { data: createdEncounter, error: createError } = await admin.from("encounters").insert({
      organization_id: orgId,
      facility_id: input.facilityId,
      department_id: departmentId,
      patient_id: input.patientId,
      clinician_user_id: null,
      encounter_type: "inpatient",
      status: "open",
      chief_complaint: input.reasonForAdmission?.trim() || "Inpatient admission",
      started_at: new Date().toISOString(),
      created_by: userId,
    }).select("id").single();
    if (createError) throw createError;
    encounterId = createdEncounter.id as string;
  }
  if (!encounterId) throw new ValidationError("The linked visit could not be resolved.");
  const stayEncounterId: string = encounterId;

  const { data: activeAdmission, error: activeAdmissionError } = await admin.from("admissions")
    .select("id").eq("organization_id", orgId).eq("encounter_id", stayEncounterId)
    .in("status", ["admitted", "on_leave"]).maybeSingle();
  if (activeAdmissionError) throw activeAdmissionError;
  if (activeAdmission) throw new ValidationError("This patient already has an active admission for this visit.");

  const admissionNumber = await repo.nextAdmissionNumber(orgId);
  const id = await repo.createAdmission({
    organizationId: orgId, facilityId: input.facilityId, patientId: input.patientId, wardId: input.wardId,
    bedId, encounterId: stayEncounterId, admittedBy: userId, admissionNumber,
    reasonForAdmission: input.reasonForAdmission, diagnosisOnAdmission: input.diagnosisOnAdmission,
  });
  await repo.setBedStatus(bedId, orgId, "occupied");

  // Convert the visit to an inpatient stay and settle the outpatient queue
  // entry so the patient leaves the active clinic queue without prematurely
  // completing the encounter (the stay remains open until discharge).
  try {
    const { error: encounterUpdateError } = await admin.from("encounters")
      .update({ encounter_type: "inpatient" }).eq("id", stayEncounterId).eq("organization_id", orgId);
    if (encounterUpdateError) throw encounterUpdateError;
    const { data: queue, error: queueReadError } = await admin.from("queue_entries")
      .select("id,status,consult_started_at").eq("encounter_id", stayEncounterId).eq("organization_id", orgId).maybeSingle();
    if (queueReadError) throw queueReadError;
    if (queue && !["completed", "cancelled"].includes(queue.status)) {
      const now = new Date().toISOString();
      const { error: queueUpdateError } = await admin.from("queue_entries").update({
        status: "completed",
        consult_completed_by: userId,
        consult_completed_at: now,
        ...(queue.consult_started_at ? {} : { consult_started_by: userId, consult_started_at: now }),
      }).eq("id", queue.id).eq("organization_id", orgId);
      if (queueUpdateError) throw queueUpdateError;
    }
  } catch (syncError) {
    logServerError("ward", "admission-encounter-sync-failed", syncError, { admissionId: id, encounterId: stayEncounterId });
  }

  // Capture the consultation (once per encounter) and the first bed-day.
  try {
    await chargeConsultation(orgId, stayEncounterId, userId);
  } catch (chargeError) {
    logServerError("billing", "admission-consultation-charge-failed", chargeError, { admissionId: id, encounterId: stayEncounterId });
  }
  const { data: enc, error: encError } = await admin.from("encounters")
    .select("patient_id,facility_id").eq("id", stayEncounterId).eq("organization_id", orgId).maybeSingle();
  if (encError) logServerError("ward", "admission-encounter-read-failed", encError, { admissionId: id, encounterId: stayEncounterId });
  if (enc?.patient_id) {
    await chargeFromCatalog({ organizationId: orgId, encounterId: stayEncounterId, patientId: enc.patient_id, facilityId: enc.facility_id ?? input.facilityId, category: "bed_day", quantity: 1, actorId: userId, sourceType: "admission", sourceId: id, description: `Ward admission: ${ward.name}` });
  }
  return id;
}

export async function dischargeAdmission(admissionId: string, dischargeSummary: string | null) {
  const { orgId, userId } = await orgContext(Permissions.ADMISSION_MANAGE);
  const admission = await repo.findAdmission(admissionId, orgId);
  if (!admission) throw new NotFoundError("Admission not found");
  if (admission.status !== "admitted" && admission.status !== "on_leave") throw new ValidationError("This admission cannot be discharged.");
  const now = new Date().toISOString();
  const summary = dischargeSummary?.trim() || null;
  await repo.updateAdmission(admissionId, orgId, { status: "discharged", discharged_at: now, discharge_summary: summary });
  if (admission.bed_id) await repo.setBedStatus(admission.bed_id, orgId, "available");

  const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  if (!admission.encounter_id) return;
  const { data: encounter, error: encounterError } = await admin.from("encounters")
    .select("id,patient_id,facility_id,status,appointment_id")
    .eq("id", admission.encounter_id).eq("organization_id", orgId).maybeSingle();
  if (encounterError) logServerError("ward", "discharge-encounter-read-failed", encounterError, { admissionId });
  if (!encounter) return;

  // Charge each extra bed-day beyond the day charged at admission.
  try {
    const admittedAt = admission.admitted_at ? new Date(admission.admitted_at) : null;
    const extraDays = admittedAt ? Math.max(0, Math.floor((Date.now() - admittedAt.getTime()) / 86400000)) : 0;
    if (extraDays > 0) {
      const ward = (await repo.listWards(orgId)).find((w) => w.id === admission.ward_id);
      await chargeFromCatalog({
        organizationId: orgId, encounterId: encounter.id, patientId: encounter.patient_id,
        facilityId: encounter.facility_id ?? admission.facility_id ?? null, category: "bed_day",
        quantity: extraDays, actorId: userId, sourceType: "bed_day", sourceId: admissionId,
        description: `Ward stay: ${extraDays} bed-day${extraDays === 1 ? "" : "s"} in ${ward?.name ?? "Ward"}`,
      });
    }
  } catch (chargeError) {
    logServerError("billing", "bed-day-charge-failed", chargeError, { admissionId });
  }

  // Publish the discharge summary to the patient and close the encounter.
  if (summary) {
    try {
      const { error: noteError } = await admin.from("clinical_notes").insert({
        organization_id: orgId, encounter_id: encounter.id, patient_id: encounter.patient_id,
        author_user_id: userId, note_type: "discharge", content: summary, patient_visible: true,
      });
      if (noteError) throw noteError;
    } catch (noteError) {
      logServerError("ward", "discharge-note-failed", noteError, { admissionId, encounterId: encounter.id });
    }
  }
  try {
    if (encounter.status !== "completed" && encounter.status !== "cancelled") {
      const { error: updateError } = await admin.from("encounters")
        .update({ status: "completed", encounter_type: "inpatient", ended_at: now })
        .eq("id", encounter.id).eq("organization_id", orgId);
      if (updateError) throw updateError;
    }
    if (encounter.appointment_id) {
      const { error: appointmentError } = await admin.from("appointments").update({ status: "completed" })
        .eq("id", encounter.appointment_id).eq("organization_id", orgId).in("status", ["checked_in", "confirmed"]);
      if (appointmentError) logServerError("ward", "discharge-appointment-sync-failed", appointmentError, { admissionId, appointmentId: encounter.appointment_id });
    }
  } catch (completeError) {
    logServerError("ward", "discharge-encounter-complete-failed", completeError, { admissionId, encounterId: encounter.id });
  }
  try {
    const { autoInvoicePendingCharges } = await import("@/server/services/auto-invoicing.service");
    await autoInvoicePendingCharges(orgId);
  } catch (invoiceError) {
    logServerError("billing", "discharge-auto-invoice-failed", invoiceError, { admissionId, encounterId: encounter.id });
  }
}

export async function getWardFormData() {
  const { orgId } = await orgContext(Permissions.WARD_MANAGE);
  const facilities = await repo.listFacilities(orgId);
  return { facilities };
}

export async function createWard(input: { facilityId: string; name: string; wardType: string; departmentId: string | null }) {
  const { orgId } = await orgContext(Permissions.WARD_MANAGE);
  if (!input.name.trim()) throw new ValidationError("Ward name is required.");
  return repo.createWard({ organizationId: orgId, facilityId: input.facilityId, name: input.name.trim(), wardType: input.wardType, departmentId: input.departmentId });
}

export async function addBed(input: { wardId: string; bedNumber: string }) {
  const { orgId } = await orgContext(Permissions.WARD_MANAGE);
  if (!input.bedNumber.trim()) throw new ValidationError("Bed number is required.");
  return repo.createBed({ organizationId: orgId, wardId: input.wardId, bedNumber: input.bedNumber.trim() });
}
