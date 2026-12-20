import { notFound } from "next/navigation";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getAdmission } from "@/server/services/ward.service";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { DischargeForm } from "@/features/ward/components/ward-workspace";
import Link from "next/link";
import { WardVitalsForm } from "@/features/ward/components/ward-vitals-form";
import { PatientQuickViewDialog } from "@/features/patients/components/patient-quick-view-dialog";
import { ClinicalNoteForm } from "@/features/clinical/components/clinical-forms";
import { clinicalNoteText } from "@/lib/clinical-note-text";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "Admission" };

type WardVitalRow = {
  id: string;
  recorded_at: string;
  temperature_c: number | null;
  pulse_bpm: number | null;
  systolic_bp: number | null;
  diastolic_bp: number | null;
  oxygen_saturation: number | null;
  notes: string | null;
};

type StayNoteRow = {
  id: string;
  note_type: string;
  content: string | null;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  patient_visible: boolean;
  created_at: string;
  profiles: { full_name: string | null } | { full_name: string | null }[] | null;
};

export default async function AdmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let admission;
  try {
    admission = await getAdmission(id);
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const patient = admission.patients as { id?: string; first_name?: string; last_name?: string; patient_number?: string; date_of_birth?: string; sex?: string } | null;
  const ward = admission.wards as { name?: string; ward_type?: string } | null;
  const bed = admission.beds as { bed_number?: string } | null;
  const facility = admission.facilities as { name?: string } | null;
  const [canDischarge, canRecordVitals, canWriteNote] = await Promise.all([
    requirePermission(Permissions.ADMISSION_MANAGE).then(() => true).catch(() => false),
    requirePermission(Permissions.TRIAGE_WRITE).then(() => true).catch(() => false),
    requirePermission(Permissions.CLINICAL_NOTE_WRITE).then(() => true).catch(() => false),
  ]);
  const active = ["admitted", "on_leave"].includes(admission.status);
  const encounterId = (admission.encounter_id as string | null) ?? null;
  const patientId = patient?.id ?? null;

  let wardVitals: WardVitalRow[] = [];
  let stayNotes: StayNoteRow[] = [];
  if (active && encounterId) {
    const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
    const [vitalsRes, notesRes] = await Promise.all([
      admin.from("vitals")
        .select("id,recorded_at,temperature_c,pulse_bpm,systolic_bp,diastolic_bp,oxygen_saturation,notes")
        .eq("encounter_id", encounterId).eq("organization_id", admission.organization_id)
        .order("recorded_at", { ascending: false }).limit(8),
      admin.from("clinical_notes")
        .select("id,note_type,content,subjective,objective,assessment,plan,patient_visible,created_at,profiles!clinical_notes_author_user_id_fkey(full_name)")
        .eq("encounter_id", encounterId).eq("organization_id", admission.organization_id)
        .order("created_at", { ascending: false }).limit(10),
    ]);
    wardVitals = (vitalsRes.data ?? []) as WardVitalRow[];
    stayNotes = (notesRes.data ?? []) as StayNoteRow[];
  }

  return (
    <div className="staff-page">
      <StaffPageHeader
        eyebrow="Inpatient"
        title={`${admission.admission_number} — ${patient ? `${patient.first_name} ${patient.last_name}` : "Patient"}`}
        description={`${ward?.name ?? "Ward"}${bed?.bed_number ? ` • Bed ${bed.bed_number}` : ""} • ${admission.status}`}
        actions={<div className="staff-page-heading__actions">{patientId ? <PatientQuickViewDialog className="btn btn--secondary" name="Patient details" patientId={patientId} /> : null}<Link className="btn btn--secondary" href="/staff/wards">← Back to wards</Link></div>}
      />
      <div className="staff-detail-grid">
        <section className="staff-panel">
          <div className="staff-panel__header"><h2>Admission details</h2></div>
          <dl className="staff-detail-list">
            <div><dt>Patient</dt><dd>{patient ? `${patient.first_name} ${patient.last_name}` : "—"}{patient?.patient_number ? ` (${patient.patient_number})` : ""}</dd></div>
            <div><dt>Ward</dt><dd>{ward?.name} ({ward?.ward_type?.replace("_", " ")})</dd></div>
            <div><dt>Bed</dt><dd>{bed?.bed_number ?? "—"}</dd></div>
            <div><dt>Facility</dt><dd>{facility?.name ?? "—"}</dd></div>
            <div><dt>Reason</dt><dd>{admission.reason_for_admission || "—"}</dd></div>
            <div><dt>Diagnosis on admission</dt><dd>{admission.diagnosis_on_admission || "—"}</dd></div>
            <div><dt>Admitted</dt><dd>{new Date(admission.admitted_at).toLocaleString()}</dd></div>
            <div><dt>Discharged</dt><dd>{admission.discharged_at ? new Date(admission.discharged_at).toLocaleString() : "—"}</dd></div>
          </dl>
          {admission.discharge_summary ? <p className="staff-table-sub" style={{ marginTop: "1rem" }}>Discharge summary: {admission.discharge_summary}</p> : null}
          {!active && admission.discharged_at ? <p className="staff-table-sub" style={{ marginTop: ".5rem" }}>The linked visit is completed, the discharge summary is shared with the patient, and pending charges have been sent to billing.</p> : null}
        </section>
        {canDischarge && active ? (
          <section className="staff-panel">
            <div className="staff-panel__header"><h2>Discharge</h2></div>
            <p className="staff-table-sub" style={{ marginBottom: ".75rem" }}>Discharge frees the bed, completes the inpatient visit, shares the summary with the patient and releases the final invoice.</p>
            <DischargeForm admissionId={admission.id} />
          </section>
        ) : null}
      </div>

      {active && encounterId && patientId ? (
        <div className="staff-detail-grid" style={{ marginTop: "1rem" }}>
          {canRecordVitals ? (
            <section className="staff-panel">
              <div className="staff-panel__header"><div><p className="eyebrow">Ward stay</p><h2>Ward vitals</h2></div><span className="staff-table-sub">{wardVitals.length} recorded</span></div>
              <WardVitalsForm admissionId={admission.id} />
              {wardVitals.length ? (
                <ul className="staff-simple-list" style={{ marginTop: "1rem" }}>
                  {wardVitals.map((vital) => (
                    <li key={vital.id}>
                      <span>
                        {vital.temperature_c != null ? `Temp ${vital.temperature_c} °C · ` : ""}
                        {vital.pulse_bpm != null ? `Pulse ${vital.pulse_bpm} bpm · ` : ""}
                        {vital.systolic_bp != null ? `BP ${vital.systolic_bp}/${vital.diastolic_bp ?? "—"} · ` : ""}
                        {vital.oxygen_saturation != null ? `SpO₂ ${vital.oxygen_saturation}%` : ""}
                        {vital.notes ? ` · ${vital.notes}` : ""}
                      </span>
                      <span>{new Date(vital.recorded_at).toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" })}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="staff-table-empty" style={{ marginTop: ".75rem" }}>No ward vitals recorded yet.</p>}
            </section>
          ) : null}
          {canWriteNote ? (
            <section className="staff-panel">
              <div className="staff-panel__header"><div><p className="eyebrow">Ward stay</p><h2>Progress and admission notes</h2></div><span className="staff-table-sub">{stayNotes.length} entries</span></div>
              <ClinicalNoteForm encounterId={encounterId} patientId={patientId} />
              {stayNotes.length ? (
                <ul className="staff-simple-list" style={{ marginTop: "1rem" }}>
                  {stayNotes.map((note) => {
                    const author = Array.isArray(note.profiles) ? note.profiles[0] : note.profiles;
                    const text = clinicalNoteText(note);
                    return (
                      <li key={note.id}>
                        <span><strong>{note.note_type}</strong>{note.patient_visible ? " · patient-visible" : ""} · {text.slice(0, 240)}{text.length > 240 ? "…" : ""}</span>
                        <span>{author?.full_name ?? "Care team"} · {new Date(note.created_at).toLocaleString("en-UG")}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="staff-table-empty" style={{ marginTop: ".75rem" }}>No ward notes recorded yet.</p>}
            </section>
          ) : null}
        </div>
      ) : active && !encounterId ? (
        <section className="staff-panel" style={{ marginTop: "1rem" }}>
          <p className="staff-table-empty">This admission has no linked encounter, so ward vitals and notes are unavailable.</p>
        </section>
      ) : null}
    </div>
  );
}
