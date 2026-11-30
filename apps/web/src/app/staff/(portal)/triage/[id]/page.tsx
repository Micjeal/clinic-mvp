import { notFound } from "next/navigation";
import Link from "next/link";
import { Activity, ClipboardList, UserRound } from "lucide-react";
import { getVisitQueueEntry } from "@/server/services/reception.service";
import { StartTriageButton } from "@/features/staff/components/triage-actions";
import { TriageVitalsForm } from "@/features/staff/components/triage-vitals-form";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { AuthorizationError } from "@/server/errors";
import { getEncounterClinical } from "@/server/services/clinical.service";
import { createAdminClient } from "@/lib/supabase/admin";
import { EncounterVitalsForm } from "@/features/clinical/components/encounter-vitals-form";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { DiagnosisForm, ClinicalNoteForm } from "@/features/clinical/components/clinical-forms";
import { clinicalNoteText } from "@/lib/clinical-note-text";

export const metadata = { title: "Clinic visit" };

const STAGES: Record<string, string> = {
  waiting_triage: "Waiting for triage", in_triage: "Triage in progress", waiting_clinician: "Ready for clinician",
  with_clinician: "Consultation in progress", completed: "Visit complete", cancelled: "Visit cancelled",
};

export default async function TriageDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let entry;
  try { entry = await getVisitQueueEntry(id); }
  catch (error) { if (error instanceof AuthorizationError) return <StaffAccessDenied />; throw error; }
  if (!entry?.encounters?.patients) notFound();

  const patient = entry.encounters.patients;
  const encounterId = entry.encounters.id;
  const currentStage = STAGES[entry.status] ?? "Visit in progress";
  const canNote = await requirePermission(Permissions.CLINICAL_NOTE_WRITE).then(() => true).catch(() => false);
  const canDiagnose = await requirePermission(Permissions.DIAGNOSIS_WRITE).then(() => true).catch(() => false);
  const clinical = encounterId && (canNote || canDiagnose) ? await getEncounterClinical(encounterId, patient.id).catch(() => null) : null;

  // These records are looked up only by the encounter loaded through the
  // organization-scoped queue entry above.
  const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  const [{ data: labOrders }, { data: imagingOrders }, { data: vitalsRows }] = await Promise.all([
    admin.from("lab_orders").select("id,status,priority,clinician_notified_at,created_at,lab_order_items(status,lab_results(approved_at))").eq("organization_id", entry.organization_id).eq("encounter_id", encounterId).order("created_at", { ascending: false }),
    admin.from("imaging_orders").select("id,status,priority,clinician_notified_at,created_at,imaging_reports(status,approved_at)").eq("organization_id", entry.organization_id).eq("encounter_id", encounterId).order("created_at", { ascending: false }),
    admin.from("vitals").select("temperature_c,pulse_bpm,respiratory_rate,systolic_bp,diastolic_bp,oxygen_saturation,weight_kg,height_cm,notes,recorded_at").eq("encounter_id", encounterId).order("recorded_at", { ascending: false }).limit(1),
  ]);
  const latestVitals = vitalsRows?.[0] ?? null;
  const asArray = <T,>(value: T | T[] | null | undefined): T[] => (value == null ? [] : Array.isArray(value) ? value : [value]);
  const investigations = [
    ...(labOrders ?? []).map((order) => {
      const items = asArray(order.lab_order_items as { status?: string; lab_results?: { approved_at?: string | null } | { approved_at?: string | null }[] | null }[] | { status?: string; lab_results?: unknown } | null);
      const ready = order.status === "completed" && items.length > 0 && items.every((item) => item.status === "cancelled" || (item.status === "completed" && asArray(item.lab_results as { approved_at?: string | null } | { approved_at?: string | null }[] | null).some((result) => result.approved_at)));
      return { ...order, kind: "Lab" as const, displayStatus: order.status === "cancelled" ? "Cancelled" : ready ? "Results approved" : "Results pending", ready, href: `/staff/lab/orders/${order.id}` };
    }),
    ...(imagingOrders ?? []).map((order) => {
      const reports = asArray(order.imaging_reports as { status?: string; approved_at?: string | null } | { status?: string; approved_at?: string | null }[] | null);
      const ready = order.status === "completed" && reports.some((report) => report.status === "final" && report.approved_at);
      return { ...order, kind: "Imaging" as const, displayStatus: order.status === "cancelled" ? "Cancelled" : ready ? "Report approved" : "Report pending", ready, href: `/staff/radiology/orders/${order.id}` };
    }),
  ];
  const visitType = entry.encounters.encounter_type?.replaceAll("_", " ") || "clinic visit";
  const arrival = new Date(entry.checked_in_at);
  const age = patient.date_of_birth ? Math.max(0, new Date().getFullYear() - new Date(`${patient.date_of_birth}T00:00:00`).getFullYear()) : null;

  return <div className="staff-page clinic-visit-page">
    <div className="staff-breadcrumb"><Link href="/staff/queue">&larr; Patient queue</Link><span> · </span><Link href={`/staff/patients/${patient.id}`}>Full patient record</Link></div>
    <StaffPageHeader eyebrow="Active clinic visit" title={`${patient.first_name} ${patient.last_name}`} description={`${patient.patient_number} · ${entry.departments?.name ?? "Department unavailable"}`} context={<div className="staff-page-heading__actions"><span className={`staff-priority staff-priority--${entry.priority}`}>{entry.priority}</span><span className="staff-stage-label">{currentStage}</span>{entry.status === "with_clinician" ? <EncounterVitalsForm encounterId={encounterId} queueId={entry.id} /> : null}</div>} />

    <section aria-label="Patient and visit overview" className="clinic-visit-overview">
      <div className="clinic-visit-overview__patient"><span className="clinic-visit-avatar" aria-hidden="true">{patient.first_name[0]}{patient.last_name[0]}</span><div><p className="clinic-visit-overline">Patient in clinic · {visitType}</p><h2>{patient.first_name} {patient.last_name}</h2><p>{patient.patient_number}{age !== null ? ` · ${age} years` : ""}{patient.sex ? ` · ${patient.sex}` : ""}</p></div></div>
      <div className="clinic-visit-overview__reason"><span>Reason for visit</span><strong>{entry.encounters.chief_complaint || "No chief complaint recorded"}</strong></div>
      <div className="clinic-visit-overview__arrival"><span><small>Department</small><strong>{entry.departments?.name ?? "Unavailable"}</strong></span><span><small>Arrived</small><strong>{arrival.toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" })}</strong></span></div>
    </section>

    <div className="clinic-visit-workspace">
      <main className="clinic-visit-workspace__main">
        {entry.status === "waiting_triage" ? <section className="staff-panel staff-triage-start clinic-visit-next-step"><div><p className="eyebrow">Next step</p><h2>Begin triage</h2><p>Record the patient’s priority and vital signs before clinician review.</p></div><StartTriageButton id={entry.id} priority={entry.priority as "routine" | "priority" | "urgent" | "emergency"} /></section> : null}
        {entry.status === "in_triage" ? <TriageVitalsForm queueId={entry.id} defaultPriority={entry.priority} /> : null}

        {entry.status === "with_clinician" ? <section className="staff-panel clinic-visit-plan"><div className="staff-panel__header"><div><p className="eyebrow">Care planning</p><h2>Plan and next steps</h2></div><span className="staff-table-sub">Actions are linked to this encounter</span></div><div className="clinic-visit-plan__actions"><Link className="btn btn--secondary" href={`/staff/lab/orders/new?encounter=${encounterId}`}>Order lab tests</Link><Link className="btn btn--secondary" href={`/staff/radiology/orders/new?encounter=${encounterId}`}>Order imaging</Link><Link className="btn btn--secondary" href={`/staff/pharmacy/new?encounter=${encounterId}`}>Prescribe</Link><Link className="btn btn--secondary" href={`/staff/wards/admissions/new?encounter=${encounterId}`}>Admit patient</Link><Link className="btn btn--secondary" href="/staff/billing">Charge capture &amp; billing</Link></div></section> : null}

        <section className="staff-panel clinic-visit-vitals"><div className="staff-panel__header"><div><p className="eyebrow">Clinical observations</p><h2>Visit vitals</h2></div>{latestVitals ? <span className="staff-table-sub">Recorded {new Date(latestVitals.recorded_at).toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" })}</span> : null}</div>
          {latestVitals ? <dl className="staff-detail-list"><div><dt>Temperature</dt><dd>{latestVitals.temperature_c != null ? `${latestVitals.temperature_c} °C` : "—"}</dd></div><div><dt>Pulse</dt><dd>{latestVitals.pulse_bpm != null ? `${latestVitals.pulse_bpm} bpm` : "—"}</dd></div><div><dt>Respiratory rate</dt><dd>{latestVitals.respiratory_rate != null ? `${latestVitals.respiratory_rate} /min` : "—"}</dd></div><div><dt>Blood pressure</dt><dd>{latestVitals.systolic_bp != null ? `${latestVitals.systolic_bp}/${latestVitals.diastolic_bp ?? "—"} mmHg` : "—"}</dd></div><div><dt>Oxygen saturation</dt><dd>{latestVitals.oxygen_saturation != null ? `${latestVitals.oxygen_saturation}%` : "—"}</dd></div><div><dt>Weight / Height</dt><dd>{latestVitals.weight_kg != null ? `${latestVitals.weight_kg} kg` : "—"}{latestVitals.height_cm != null ? ` / ${latestVitals.height_cm} cm` : ""}</dd></div>{latestVitals.notes ? <div><dt>Observation note</dt><dd>{latestVitals.notes}</dd></div> : null}</dl> : <p className="staff-table-empty">No vitals recorded for this visit yet.</p>}
        </section>

        {investigations.length ? <section className="staff-panel clinic-visit-investigations"><div className="staff-panel__header"><div><p className="eyebrow">Diagnostics</p><h2>Investigations</h2></div><span className="staff-table-sub">{investigations.length} order{investigations.length === 1 ? "" : "s"}</span></div><ul className="staff-simple-list">{investigations.map((order) => <li key={`${order.kind}-${order.id}`}><span><strong>{order.kind} order</strong> · <span className={order.ready ? "clinic-result-state is-ready" : "clinic-result-state is-pending"}>{order.displayStatus}</span>{order.priority !== "routine" ? ` · ${order.priority.toUpperCase()}` : ""}{order.clinician_notified_at ? " · sent to doctor" : ""}</span><Link className="staff-table-link" href={order.href}>Open order →</Link></li>)}</ul></section> : null}

        {clinical ? <div className="clinic-visit-clinical-grid">
          <section className="staff-panel"><div className="staff-panel__header"><div><p className="eyebrow">Assessment</p><h2>Diagnoses</h2></div><span className="staff-table-sub">{clinical.diagnoses.length} recorded</span></div>{clinical.diagnoses.length ? <ul className="staff-simple-list">{clinical.diagnoses.map((diagnosis) => { const author = diagnosis.profiles as { full_name?: string } | null; return <li key={diagnosis.id}><span><strong>{diagnosis.diagnosis_name}</strong>{diagnosis.diagnosis_code ? ` (${diagnosis.diagnosis_code})` : ""} · {diagnosis.diagnosis_type}{diagnosis.notes ? ` · ${diagnosis.notes}` : ""}</span><span>{author?.full_name ?? "Clinician"} · {new Date(diagnosis.created_at).toLocaleDateString("en-UG")}</span></li>; })}</ul> : <p className="staff-table-empty">No diagnoses recorded for this encounter.</p>}{canDiagnose && entry.status === "with_clinician" ? <div className="clinic-visit-form"><DiagnosisForm encounterId={encounterId} patientId={patient.id} /></div> : null}</section>
          <section className="staff-panel"><div className="staff-panel__header"><div><p className="eyebrow">Clinical plan</p><h2>Notes and plan</h2></div><span className="staff-table-sub">{clinical.notes.length} entries</span></div>{clinical.notes.length ? <ul className="staff-simple-list">{clinical.notes.map((note) => { const author = note.profiles as { full_name?: string } | null; const text = clinicalNoteText(note); return <li key={note.id}><span><strong>{note.note_type}</strong>{note.patient_visible ? " · patient-visible" : ""} · {text.slice(0, 220)}{text.length > 220 ? "…" : ""}</span><span>{author?.full_name ?? "Clinician"} · {new Date(note.created_at).toLocaleString("en-UG")}</span></li>; })}</ul> : <p className="staff-table-empty">No care plan notes recorded for this encounter.</p>}{canNote && entry.status === "with_clinician" ? <div className="clinic-visit-form"><ClinicalNoteForm encounterId={encounterId} patientId={patient.id} /></div> : null}</section>
        </div> : null}
      </main>

      <aside className="clinic-visit-workspace__rail">
        <section className="staff-panel clinic-visit-patient-card"><div className="clinic-visit-rail-heading"><UserRound aria-hidden="true" /><h2>Patient details</h2></div><dl><div><dt>Patient number</dt><dd>{patient.patient_number}</dd></div><div><dt>Date of birth</dt><dd>{patient.date_of_birth ? new Date(`${patient.date_of_birth}T00:00:00`).toLocaleDateString("en-UG", { dateStyle: "medium" }) : "Not recorded"}</dd></div><div><dt>Sex</dt><dd>{patient.sex || "Not recorded"}</dd></div><div><dt>Visit type</dt><dd>{visitType}</dd></div><div><dt>Service</dt><dd>{entry.encounters.service_id ? "Assigned service" : "Not specified"}</dd></div></dl><Link className="clinic-visit-patient-link" href={`/staff/patients/${patient.id}`}>Open patient record <span aria-hidden="true">→</span></Link></section>
        <section className="staff-panel clinic-visit-progress"><div className="clinic-visit-rail-heading"><ClipboardList aria-hidden="true" /><h2>Visit progress</h2></div><ol>{[["Check-in", true], ["Triage", ["waiting_clinician", "with_clinician", "completed"].includes(entry.status)], ["Clinician review", ["with_clinician", "completed"].includes(entry.status)], ["Complete visit", entry.status === "completed"]].map(([label, done]) => <li className={done ? "is-complete" : ""} key={String(label)}><span aria-hidden="true">{done ? "✓" : ""}</span>{label}</li>)}</ol><p><Activity aria-hidden="true" /> Update each step from the patient queue when the visit moves forward.</p></section>
      </aside>
    </div>
  </div>;
}
