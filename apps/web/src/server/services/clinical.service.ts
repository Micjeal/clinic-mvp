import "server-only";
import { Permissions } from "@clinic/permissions";
import { ValidationError } from "@/server/errors";
import { requirePermission } from "@/server/permissions/require-permission";
import * as repo from "@/server/repositories/clinical.repository";

async function orgContext(permission: import("@clinic/permissions").Permission) {
  const staff = await requirePermission(permission);
  return { orgId: staff.membership.organization_id, userId: staff.user.id };
}

export async function getEncounterClinical(encounterId: string, patientId: string) {
  const { orgId } = await orgContext(Permissions.ENCOUNTER_READ);
  const [notes, diagnoses] = await Promise.all([repo.listEncounterNotes(encounterId, orgId), repo.listEncounterDiagnoses(encounterId, orgId)]);
  return { notes, diagnoses, patientId };
}

export async function addClinicalNote(input: { encounterId: string; patientId: string; noteType: string; content: string | null; patientVisible: boolean; subjective?: string | null; objective?: string | null; assessment?: string | null; plan?: string | null }) {
  const { orgId, userId } = await orgContext(Permissions.CLINICAL_NOTE_WRITE);
  const soap = [input.subjective, input.objective, input.assessment, input.plan].some((value) => value?.trim());
  if (!input.content?.trim() && !soap) throw new ValidationError("Write at least one note section.");
  return repo.insertClinicalNote({ organizationId: orgId, encounterId: input.encounterId, patientId: input.patientId, authorUserId: userId, noteType: input.noteType, content: input.content?.trim() || null, patientVisible: input.patientVisible, subjective: input.subjective?.trim() || null, objective: input.objective?.trim() || null, assessment: input.assessment?.trim() || null, plan: input.plan?.trim() || null });
}

export async function addDiagnosis(input: { encounterId: string; patientId: string; codeSystem: string | null; diagnosisCode: string | null; diagnosisName: string; diagnosisType: string; notes: string | null; patientVisible: boolean }) {
  const { orgId, userId } = await orgContext(Permissions.DIAGNOSIS_WRITE);
  if (!input.diagnosisName.trim()) throw new ValidationError("Diagnosis name is required.");
  return repo.insertDiagnosis({ organizationId: orgId, encounterId: input.encounterId, patientId: input.patientId, diagnosedBy: userId, codeSystem: input.codeSystem, diagnosisCode: input.diagnosisCode, diagnosisName: input.diagnosisName.trim(), diagnosisType: input.diagnosisType, notes: input.notes, patientVisible: input.patientVisible });
}
