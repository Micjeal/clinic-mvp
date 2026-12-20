import { notFound } from "next/navigation";
import { getPatientRecord } from "@/server/services/patient-records.service";
import { AuthorizationError } from "@/server/errors";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { clinicalNoteText } from "@/lib/clinical-note-text";
import { ClinicalDocumentEditor } from "@/features/patients/components/clinical-document-editor";

export const metadata = { title: "Print document" };

export default async function PrintDocumentPage({ params }: { params: Promise<{ id: string; type: string }> }) {
  const { id, type } = await params;
  if (type !== "referral" && type !== "discharge") notFound();
  let record;
  try {
    record = await getPatientRecord(id);
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const { patient, timeline } = record;
  const name = [patient.first_name, patient.middle_name, patient.last_name].filter(Boolean).join(" ");
  const today = new Date().toLocaleDateString("en-UG", { day: "numeric", month: "long", year: "numeric" });
  const latestEncounter = timeline.encounters[0] as { started_at?: string; chief_complaint?: string | null; encounter_type?: string | null } | undefined;

  const diagnoses = (timeline.diagnoses ?? []).map((d) => {
    const row = d as { diagnosis_name?: string; name?: string; diagnosis_code?: string | null; icd_code?: string | null; diagnosis_type?: string | null };
    const label = row.diagnosis_name ?? row.name ?? "Diagnosis";
    const code = row.diagnosis_code ?? row.icd_code;
    const typeLabel = row.diagnosis_type ? ` [${row.diagnosis_type.replaceAll("_", " ")}]` : "";
    return `- ${label}${code ? ` (${code})` : ""}${typeLabel}`;
  }).join("\n");

  const notes = (timeline.notes ?? []).map((n) => {
    const row = n as { note_type?: string | null; created_at?: string | null };
    const text = clinicalNoteText(n);
    const when = row.created_at ? new Date(row.created_at).toLocaleDateString("en-UG") : "";
    const kind = row.note_type ? row.note_type.replaceAll("_", " ") : "Note";
    return text ? `- [${kind}${when ? `, ${when}` : ""}] ${text}` : "";
  }).filter(Boolean).join("\n");

  const admission = timeline.admissions[0] as { admitted_at?: string; discharged_at?: string | null; admission_number?: string | null; reason_for_admission?: string | null; diagnosis_on_admission?: string | null; wards?: { name?: string } | null; beds?: { bed_number?: string } | null; status?: string | null } | undefined;
  const admissionText = admission ? [
    admission.admission_number ? `Admission: ${admission.admission_number}` : null,
    `Ward: ${admission.wards?.name ?? "—"}${admission.beds?.bed_number ? `, Bed ${admission.beds.bed_number}` : ""}`,
    `Admitted: ${admission.admitted_at ? new Date(admission.admitted_at).toLocaleDateString("en-UG") : "—"}`,
    `Discharged: ${admission.discharged_at ? new Date(admission.discharged_at).toLocaleDateString("en-UG") : "—"}`,
    admission.status ? `Status: ${admission.status.replaceAll("_", " ")}` : null,
    admission.reason_for_admission ? `Reason: ${admission.reason_for_admission}` : null,
    admission.diagnosis_on_admission ? `Diagnosis on admission: ${admission.diagnosis_on_admission}` : null,
  ].filter(Boolean).join("\n") : "No admission on record.";

  const prescriptions = (timeline.prescriptions ?? []).map((rx) => {
    const row = rx as { status?: string | null; created_at?: string | null; prescription_items?: Array<{ medication_name?: string | null; dose?: string | null; frequency?: string | null; duration?: string | null; route?: string | null }> };
    const items = (row.prescription_items ?? []).map((i) => [i.medication_name, i.dose, i.frequency, i.duration, i.route].filter(Boolean).join(" ")).filter(Boolean);
    const when = row.created_at ? new Date(row.created_at).toLocaleDateString("en-UG") : "";
    return `- ${items.length ? items.join("; ") : "Prescription"}${when ? ` (${when})` : ""}`;
  }).join("\n");

  const allergies = (timeline.allergies ?? []).map((a) => {
    const row = a as { allergen?: string; severity?: string | null; reaction?: string | null };
    return `- ${row.allergen ?? "Allergy"}${row.severity ? ` (${row.severity})` : ""}${row.reaction ? `: ${row.reaction}` : ""}`;
  }).join("\n");

  const clinicalSummary = [
    latestEncounter?.chief_complaint ? `Chief complaint: ${latestEncounter.chief_complaint}` : null,
    latestEncounter?.encounter_type ? `Encounter type: ${latestEncounter.encounter_type.replaceAll("_", " ")}` : null,
    diagnoses ? `\nDiagnoses:\n${diagnoses}` : null,
    allergies ? `\nAllergies:\n${allergies}` : null,
    notes ? `\nClinical notes:\n${notes}` : null,
  ].filter(Boolean).join("\n");

  return (
    <ClinicalDocumentEditor
      type={type}
      today={today}
      patientName={name}
      patientNumber={patient.patient_number ?? null}
      dob={patient.date_of_birth ?? null}
      sex={patient.sex ?? null}
      phone={patient.phone ?? null}
      backHref={`/staff/patients/${id}`}
      defaults={{
        reason: latestEncounter?.chief_complaint ?? "Specialist evaluation and ongoing management.",
        clinicalSummary: clinicalSummary || "No clinical summary recorded.",
        instructions: "Please review this patient and advise on further management. Relevant records are available on request.",
        admission: admissionText,
        diagnoses: diagnoses || "No diagnoses recorded.",
        course: notes || "No clinical notes recorded.",
        medications: prescriptions || "No discharge medications recorded.",
        followUp: "Return to clinic if symptoms worsen or new concerns arise.",
      }}
    />
  );
}
