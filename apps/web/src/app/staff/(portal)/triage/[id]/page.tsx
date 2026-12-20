import { notFound } from "next/navigation";
import Link from "next/link";
import { Activity, ClipboardList, FlaskConical, ScanLine, UserRound } from "lucide-react";
import { PatientQuickViewDialog } from "@/features/patients/components/patient-quick-view-dialog";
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
import { getStaffPortalContext } from "@/server/services/staff-portal.service";
import { Permissions } from "@clinic/permissions";
import { DiagnosisForm, ClinicalNoteForm } from "@/features/clinical/components/clinical-forms";
import { VisitDispositionActions } from "@/features/clinical/components/visit-disposition";
import { clinicalNoteText } from "@/lib/clinical-note-text";
import {
  ITEM_STAGE_LABEL,
  firstResult,
  hasResultValue,
  itemStage,
  orderStatusLabel,
  type LabItemLike,
  type LabResultLike,
} from "@/lib/lab-workflow";

export const metadata = { title: "Clinic visit" };

const STAGES: Record<string, string> = {
  waiting_triage: "Waiting for triage", in_triage: "Triage in progress", waiting_clinician: "Ready for clinician",
  with_clinician: "Consultation in progress", completed: "Visit complete", cancelled: "Visit cancelled",
};

type ImagingReport = { status?: string | null; approved_at?: string | null; findings?: string | null; impression?: string | null; recommendations?: string | null } | null;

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
  const portal = await getStaffPortalContext();

  // These records are looked up only by the encounter loaded through the
  // organization-scoped queue entry above.
  const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  const [{ data: labOrders }, { data: imagingOrders }, { data: vitalsRows }] = await Promise.all([
    admin.from("lab_orders").select("id,status,priority,clinician_notified_at,created_at,lab_order_items(id,status,lab_tests(name,code,default_unit,reference_range_text),lab_results(result_value,unit,reference_range,abnormal_flag,result_text,approved_at,patient_visible))").eq("organization_id", entry.organization_id).eq("encounter_id", encounterId).order("created_at", { ascending: false }),
    admin.from("imaging_orders").select("id,status,priority,clinician_notified_at,created_at,imaging_tests(name,modality),imaging_reports(status,approved_at,findings,impression,recommendations)").eq("organization_id", entry.organization_id).eq("encounter_id", encounterId).order("created_at", { ascending: false }),
    admin.from("vitals").select("temperature_c,pulse_bpm,respiratory_rate,systolic_bp,diastolic_bp,oxygen_saturation,weight_kg,height_cm,notes,recorded_at").eq("encounter_id", encounterId).order("recorded_at", { ascending: false }).limit(1),
  ]);
  const latestVitals = vitalsRows?.[0] ?? null;
  const asArray = <T,>(value: T | T[] | null | undefined): T[] => (value == null ? [] : Array.isArray(value) ? value : [value]);

  type LabOrderRow = { id: string; status: string; priority: string; created_at: string; clinician_notified_at?: string | null; lab_order_items?: LabItemLike[] | null };
  type ImagingOrderRow = { id: string; status: string; priority: string; created_at: string; clinician_notified_at?: string | null; imaging_tests?: { name?: string; modality?: string } | null; imaging_reports?: ImagingReport | ImagingReport[] | null };

  const labInvestigations = ((labOrders ?? []) as unknown as LabOrderRow[]).map((order) => {
    const items = asArray(order.lab_order_items);
    const live = items.filter((item) => item.status !== "cancelled");
    const cancelled = order.status === "cancelled";
    const ready = !cancelled && order.status === "completed" && live.length > 0 && live.every((item) => {
      const result = firstResult(item);
      return result?.approved_at && hasResultValue(result);
    });
    return { kind: "lab" as const, order, items, live, ready, cancelled, statusLabel: orderStatusLabel(order), href: `/staff/lab/orders/${order.id}` };
  });
  const imagingInvestigations = ((imagingOrders ?? []) as unknown as ImagingOrderRow[]).map((order) => {
    const reports = asArray(order.imaging_reports);
    const cancelled = order.status === "cancelled";
    const ready = !cancelled && order.status === "completed" && reports.some((report) => report?.status === "final" && report?.approved_at);
    return { kind: "imaging" as const, order, reports, ready, cancelled, statusLabel: cancelled ? "Cancelled" : ready ? "Report approved" : "Report pending", href: `/staff/radiology/orders/${order.id}` };
  });
  const investigations = [...labInvestigations, ...imagingInvestigations];
  const resultsReadyForCompletion = investigations.every((investigation) => investigation.cancelled || investigation.ready);
  const pendingInvestigationCount = investigations.filter((investigation) => !investigation.cancelled && !investigation.ready).length;

  const visitType = entry.encounters.encounter_type?.replaceAll("_", " ") || "clinic visit";
  const arrival = new Date(entry.checked_in_at);
  const age = patient.date_of_birth ? Math.max(0, new Date().getFullYear() - new Date(`${patient.date_of_birth}T00:00:00`).getFullYear()) : null;
  const isAssignedClinician = entry.encounters.clinician_user_id === portal.userId;
  const canClinical = portal.permissions.includes(Permissions.QUEUE_CLINICAL);
  const canOverride = portal.permissions.includes(Permissions.QUEUE_OVERRIDE);
  const canCompleteVisit = isAssignedClinician ? canClinical : canOverride;
  const requiresOverride = canCompleteVisit && !isAssignedClinician;
  const canAdmit = portal.permissions.includes(Permissions.ADMISSION_MANAGE);

  return <div className="staff-page clinic-visit-page">
    <div className="staff-breadcrumb"><Link href="/staff/queue">&larr; Patient queue</Link><span> · </span><PatientQuickViewDialog className="workspace-link-trigger" name="Patient details" patientId={patient.id} /></div>
    <StaffPageHeader eyebrow="Active clinic visit" title={`${patient.first_name} ${patient.last_name}`} description={`${patient.patient_number} · ${entry.departments?.name ?? "Department unavailable"}`} context={<div className="staff-page-heading__actions"><span className={`staff-priority staff-priority--${entry.priority}`}>{entry.priority}</span><span className="staff-stage-label">{currentStage}</span></div>} />

    <section aria-label="Patient and visit overview" className="clinic-visit-overview">
      <div className="clinic-visit-overview__patient"><span className="clinic-visit-avatar" aria-hidden="true">{patient.first_name[0]}{patient.last_name[0]}</span><div><p className="clinic-visit-overline">Patient in clinic · {visitType}</p><h2>{patient.first_name} {patient.last_name}</h2><p>{patient.patient_number}{age !== null ? ` · ${age} years` : ""}{patient.sex ? ` · ${patient.sex}` : ""}</p></div></div>
      <div className="clinic-visit-overview__reason"><span>Reason for visit</span><strong>{entry.encounters.chief_complaint || "No chief complaint recorded"}</strong></div>
      <div className="clinic-visit-overview__arrival"><span><small>Department</small><strong>{entry.departments?.name ?? "Unavailable"}</strong></span><span><small>Arrived</small><strong>{arrival.toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" })}</strong></span></div>
    </section>

    <div className="clinic-visit-workspace">
      <main className="clinic-visit-workspace__main">
        {entry.status === "waiting_triage" ? <section className="staff-panel staff-triage-start clinic-visit-next-step"><div><p className="eyebrow">Next step</p><h2>Begin triage</h2><p>Record the patient’s priority and vital signs before clinician review.</p></div><StartTriageButton id={entry.id} priority={entry.priority as "routine" | "priority" | "urgent" | "emergency"} /></section> : null}
        {entry.status === "in_triage" ? <TriageVitalsForm queueId={entry.id} defaultPriority={entry.priority} /> : null}

        {entry.status === "with_clinician" ? <section className="staff-panel clinic-visit-plan">
          <div className="staff-panel__header"><div><p className="eyebrow">Care planning</p><h2>Plan and next steps</h2></div><span className="staff-table-sub">Actions are linked to this encounter</span></div>
          <div className="clinic-visit-plan__actions">
            <Link className="btn btn--secondary" href={`/staff/lab/orders/new?encounter=${encounterId}`}>Order lab tests</Link>
            <Link className="btn btn--secondary" href={`/staff/radiology/orders/new?encounter=${encounterId}`}>Order imaging</Link>
            <Link className="btn btn--secondary" href={`/staff/pharmacy/new?encounter=${encounterId}`}>Prescribe</Link>
            <Link className="btn btn--secondary" href="/staff/billing">Charge capture &amp; billing</Link>
          </div>
          <VisitDispositionActions
            canAdmit={canAdmit}
            canComplete={canCompleteVisit}
            encounterId={encounterId}
            investigationsReady={resultsReadyForCompletion}
            pendingInvestigationCount={pendingInvestigationCount}
            priority={entry.priority as "routine" | "priority" | "urgent" | "emergency"}
            queueId={entry.id}
            requiresOverride={requiresOverride}
          />
        </section> : null}

        <section className="staff-panel clinic-visit-vitals"><div className="staff-panel__header"><div><p className="eyebrow">Clinical observations</p><h2>Visit vitals</h2></div><div className="staff-panel__actions">{latestVitals ? <span className="staff-table-sub">Recorded {new Date(latestVitals.recorded_at).toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" })}</span> : null}{entry.status === "with_clinician" ? <EncounterVitalsForm encounterId={encounterId} queueId={entry.id} /> : null}</div></div>
          {latestVitals ? <dl className="staff-detail-list"><div><dt>Temperature</dt><dd>{latestVitals.temperature_c != null ? `${latestVitals.temperature_c} °C` : "—"}</dd></div><div><dt>Pulse</dt><dd>{latestVitals.pulse_bpm != null ? `${latestVitals.pulse_bpm} bpm` : "—"}</dd></div><div><dt>Respiratory rate</dt><dd>{latestVitals.respiratory_rate != null ? `${latestVitals.respiratory_rate} /min` : "—"}</dd></div><div><dt>Blood pressure</dt><dd>{latestVitals.systolic_bp != null ? `${latestVitals.systolic_bp}/${latestVitals.diastolic_bp ?? "—"} mmHg` : "—"}</dd></div><div><dt>Oxygen saturation</dt><dd>{latestVitals.oxygen_saturation != null ? `${latestVitals.oxygen_saturation}%` : "—"}</dd></div><div><dt>Weight / Height</dt><dd>{latestVitals.weight_kg != null ? `${latestVitals.weight_kg} kg` : "—"}{latestVitals.height_cm != null ? ` / ${latestVitals.height_cm} cm` : ""}</dd></div>{latestVitals.notes ? <div className="staff-detail-list__wide"><dt>Observation note</dt><dd>{latestVitals.notes}</dd></div> : null}</dl> : <p className="staff-table-empty">No vitals recorded for this visit yet.</p>}
        </section>

        <section className="staff-panel clinic-visit-investigations">
          <div className="staff-panel__header">
            <div><p className="eyebrow">Diagnostics</p><h2>Results review</h2></div>
            {investigations.length ? <span className={`clinic-results-summary${resultsReadyForCompletion ? " is-ready" : ""}`}>{resultsReadyForCompletion ? "All results ready" : `${pendingInvestigationCount} awaiting result`}</span> : null}
          </div>
          {investigations.length === 0 ? <p className="staff-table-empty">No laboratory or imaging investigations have been ordered for this visit.</p> : (
            <div className="clinic-result-list">
              {labInvestigations.map((investigation) => (
                <article className={`clinic-result-card${investigation.cancelled ? " is-cancelled" : investigation.ready ? " is-ready" : " is-pending"}`} key={`lab-${investigation.order.id}`}>
                  <header className="clinic-result-card__head">
                    <div className="clinic-result-card__title">
                      <span className="clinic-result-card__icon" aria-hidden="true"><FlaskConical size={16} /></span>
                      <div><strong>Laboratory</strong><small>{investigation.live.length} test{investigation.live.length === 1 ? "" : "s"} · ordered {new Date(investigation.order.created_at).toLocaleDateString("en-UG", { dateStyle: "medium" })}</small></div>
                    </div>
                    <span className={`clinic-result-state${investigation.cancelled ? " is-cancelled" : investigation.ready ? " is-ready" : " is-pending"}`}>{investigation.cancelled ? "Cancelled" : investigation.ready ? "Approved" : investigation.statusLabel}</span>
                  </header>
                  <ul className="clinic-result-items">
                    {investigation.items.map((item) => {
                      const test = item.lab_tests;
                      const result = firstResult(item) as LabResultLike;
                      const itemStageValue = itemStage(item);
                      const value = (result?.result_value ?? "").trim();
                      const text = (result?.result_text ?? "").trim();
                      return (
                        <li className={`clinic-result-item${item.status === "cancelled" ? " is-cancelled" : ""}`} key={item.id ?? `${test?.code}-${itemStageValue}`}>
                          <div className="clinic-result-item__name">
                            <strong>{test?.name ?? "Lab test"}</strong>
                            <small>{test?.code ?? "—"} · {item.status === "cancelled" ? "Cancelled" : ITEM_STAGE_LABEL[itemStageValue]}</small>
                          </div>
                          <div className="clinic-result-item__value">
                            {result && hasResultValue(result) ? (
                              <>
                                <div className="clinic-result-item__reading">
                                  {value ? <strong>{value}{result.unit ? ` ${result.unit}` : ""}</strong> : null}
                                  {result.abnormal_flag ? <span className={`lab-flag lab-flag--${result.abnormal_flag.toLowerCase()}`}>{result.abnormal_flag}</span> : null}
                                  {!result.approved_at ? <span className="lab-flag lab-flag--pending">Pending approval</span> : <span className="lab-flag lab-flag--normal lab-flag--approved">Approved</span>}
                                </div>
                                {result.reference_range ? <small className="clinic-result-item__ref">Ref: {result.reference_range}</small> : null}
                                {text ? <p className="clinic-result-item__notes">{text}</p> : null}
                              </>
                            ) : (
                              <span className="clinic-result-item__pending">{ITEM_STAGE_LABEL[itemStageValue]}</span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <footer className="clinic-result-card__footer">
                    <Link href={investigation.href}>Open lab order →</Link>
                    {investigation.order.priority !== "routine" ? <span className={`lab-order-meta__chip lab-order-meta__chip--${investigation.order.priority}`}>{investigation.order.priority.toUpperCase()}</span> : null}
                  </footer>
                </article>
              ))}

              {imagingInvestigations.map((investigation) => {
                const test = investigation.order.imaging_tests;
                const report = investigation.reports.find((row) => row?.status === "final") ?? investigation.reports[0] ?? null;
                return (
                  <article className={`clinic-result-card${investigation.cancelled ? " is-cancelled" : investigation.ready ? " is-ready" : " is-pending"}`} key={`imaging-${investigation.order.id}`}>
                    <header className="clinic-result-card__head">
                      <div className="clinic-result-card__title">
                        <span className="clinic-result-card__icon" aria-hidden="true"><ScanLine size={16} /></span>
                        <div><strong>{test?.name ?? "Imaging"}</strong><small>{test?.modality?.toUpperCase() ?? "Imaging"} · ordered {new Date(investigation.order.created_at).toLocaleDateString("en-UG", { dateStyle: "medium" })}</small></div>
                      </div>
                      <span className={`clinic-result-state${investigation.cancelled ? " is-cancelled" : investigation.ready ? " is-ready" : " is-pending"}`}>{investigation.statusLabel}</span>
                    </header>
                    <div className="clinic-imaging-report">
                      {report ? (
                        <>
                          {report.findings ? <p><strong>Findings</strong>{report.findings}</p> : null}
                          {report.impression ? <p><strong>Impression</strong>{report.impression}</p> : null}
                          {report.recommendations ? <p><strong>Recommendations</strong>{report.recommendations}</p> : null}
                          {!report.approved_at ? <span className="lab-flag lab-flag--pending">Report pending approval</span> : null}
                        </>
                      ) : <p className="clinic-result-item__pending">No report entered yet.</p>}
                    </div>
                    <footer className="clinic-result-card__footer">
                      <Link href={investigation.href}>Open imaging order →</Link>
                      {investigation.order.priority !== "routine" ? <span className={`lab-order-meta__chip lab-order-meta__chip--${investigation.order.priority}`}>{investigation.order.priority.toUpperCase()}</span> : null}
                    </footer>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {clinical ? <div className="clinic-visit-clinical-grid">
          <section className="staff-panel"><div className="staff-panel__header"><div><p className="eyebrow">Assessment</p><h2>Diagnoses</h2></div><span className="staff-table-sub">{clinical.diagnoses.length} recorded</span></div>{clinical.diagnoses.length ? <ul className="staff-simple-list">{clinical.diagnoses.map((diagnosis) => { const author = diagnosis.profiles as { full_name?: string } | null; return <li key={diagnosis.id}><span><strong>{diagnosis.diagnosis_name}</strong>{diagnosis.diagnosis_code ? ` (${diagnosis.diagnosis_code})` : ""} · {diagnosis.diagnosis_type}{diagnosis.notes ? ` · ${diagnosis.notes}` : ""}</span><span>{author?.full_name ?? "Clinician"} · {new Date(diagnosis.created_at).toLocaleDateString("en-UG")}</span></li>; })}</ul> : <p className="staff-table-empty">No diagnoses recorded for this encounter.</p>}{canDiagnose && entry.status === "with_clinician" ? <div className="clinic-visit-form"><DiagnosisForm encounterId={encounterId} patientId={patient.id} /></div> : null}</section>
          <section className="staff-panel"><div className="staff-panel__header"><div><p className="eyebrow">Clinical plan</p><h2>Notes and plan</h2></div><span className="staff-table-sub">{clinical.notes.length} entries</span></div>{clinical.notes.length ? <ul className="staff-simple-list">{clinical.notes.map((note) => { const author = note.profiles as { full_name?: string } | null; const text = clinicalNoteText(note); return <li key={note.id}><span><strong>{note.note_type}</strong>{note.patient_visible ? " · patient-visible" : ""} · {text.slice(0, 220)}{text.length > 220 ? "…" : ""}</span><span>{author?.full_name ?? "Clinician"} · {new Date(note.created_at).toLocaleString("en-UG")}</span></li>; })}</ul> : <p className="staff-table-empty">No care plan notes recorded for this encounter.</p>}{canNote && entry.status === "with_clinician" ? <div className="clinic-visit-form"><ClinicalNoteForm encounterId={encounterId} patientId={patient.id} /></div> : null}</section>
        </div> : null}
      </main>

      <aside className="clinic-visit-workspace__rail">
        <section className="staff-panel clinic-visit-patient-card"><div className="clinic-visit-rail-heading"><UserRound aria-hidden="true" /><h2>Patient details</h2></div><dl><div><dt>Patient number</dt><dd>{patient.patient_number}</dd></div><div><dt>Date of birth</dt><dd>{patient.date_of_birth ? new Date(`${patient.date_of_birth}T00:00:00`).toLocaleDateString("en-UG", { dateStyle: "medium" }) : "Not recorded"}</dd></div><div><dt>Sex</dt><dd>{patient.sex || "Not recorded"}</dd></div><div><dt>Visit type</dt><dd>{visitType}</dd></div><div><dt>Service</dt><dd>{entry.encounters.service_id ? "Assigned service" : "Not specified"}</dd></div></dl><PatientQuickViewDialog className="clinic-visit-patient-link workspace-link-trigger" name="Open patient details" patientId={patient.id} /></section>
        <section className="staff-panel clinic-visit-progress"><div className="clinic-visit-rail-heading"><ClipboardList aria-hidden="true" /><h2>Visit progress</h2></div><ol>{[
          ["Check-in", true],
          ["Triage", ["waiting_clinician", "with_clinician", "completed"].includes(entry.status)],
          ["Clinician review", ["with_clinician", "completed"].includes(entry.status)],
          ["Results reviewed", investigations.length === 0 || resultsReadyForCompletion],
          ["Complete visit", entry.status === "completed"],
        ].map(([label, done]) => <li className={done ? "is-complete" : ""} key={String(label)}><span aria-hidden="true">{done ? "✓" : ""}</span>{label}</li>)}</ol><p><Activity aria-hidden="true" /> Update each step from the patient queue when the visit moves forward.</p></section>
      </aside>
    </div>
  </div>;
}
