import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity, AlertTriangle, Droplet, FileText, Gauge, HeartPulse, Printer, Ruler, Scale, Thermometer, Wind } from "lucide-react";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getPatientRecord } from "@/server/services/patient-records.service";
import { getStaffPortalContext } from "@/server/services/staff-portal.service";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { clinicalNoteText } from "@/lib/clinical-note-text";
import { patientAge, patientMeta } from "@/lib/patient-meta";
import { PatientEditForm } from "@/features/patients/components/patient-edit-form";
import { PatientAllergyForm } from "@/features/patients/components/patient-allergy-form";

export const metadata = { title: "Patient record" };

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

export default async function PatientRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let record;
  let context;
  try {
    [record, context] = await Promise.all([getPatientRecord(id), getStaffPortalContext()]);
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const { patient, timeline } = record;
  const canEdit = (context.permissions ?? []).includes("patient.update");

  const visits = [...timeline.appointments.map((a) => a.scheduled_start), ...timeline.encounters.map((e) => e.started_at)].filter((v): v is string => Boolean(v)).map((v) => new Date(v).getTime());
  const totalVisits = timeline.appointments.length + timeline.encounters.length;
  const lastVisit = visits.length ? new Date(Math.max(...visits)) : null;
  const balanceDue = timeline.invoices.filter((i) => ["issued", "partially_paid"].includes(i.status)).reduce((sum, i) => sum + Number(i.balance ?? 0), 0);
  const activeAdmission = timeline.admissions.find((a) => ["admitted", "on_leave"].includes(a.status));
  const age = patientAge(patient.date_of_birth);
  const meta = patientMeta(patient);
  const initials = `${patient.first_name?.[0] ?? ""}${patient.last_name?.[0] ?? ""}`.toUpperCase() || "?";
  const allergyCount = timeline.allergies.length;
  const hasSevereAllergy = timeline.allergies.some((a) => a.severity === "severe");

  return (
    <div className="staff-page patient-record-page">
      <header className="patient-hero">
        <span className="patient-hero__avatar" aria-hidden="true">{initials}</span>
        <div className="patient-hero__identity">
          <p className="eyebrow">Medical record{patient.patient_number ? ` · ${patient.patient_number}` : ""}</p>
          <h1>{patient.first_name} {patient.last_name}{patient.middle_name ? ` ${patient.middle_name}` : ""}</h1>
          <p className="patient-hero__meta">
            {[age != null ? `${age} years` : null, patient.sex, patient.phone].filter(Boolean).join(" · ") || "No contact details recorded"}
          </p>
          <div className="patient-hero__chips">
            <span className={`patient-hero__chip${patient.blood_group ? " patient-hero__chip--blood" : ""}`}><Droplet aria-hidden="true" size={12} />{patient.blood_group ?? "Blood group?"}</span>
            <span className={`patient-hero__chip${allergyCount ? (hasSevereAllergy ? " patient-hero__chip--danger" : " patient-hero__chip--warn") : ""}`}><AlertTriangle aria-hidden="true" size={12} />{allergyCount ? `${allergyCount} allerg${allergyCount === 1 ? "y" : "ies"}${hasSevereAllergy ? " (severe)" : ""}` : "No known allergies"}</span>
            <span className={`patient-hero__chip patient-hero__chip--${patient.is_active ? "ok" : "muted"}`}>{patient.is_active ? "Active patient" : "Inactive"}</span>
          </div>
        </div>
        <div className="patient-hero__actions">
          <Link className="btn btn--secondary btn--compact" href={`/staff/patients/${patient.id}/print/referral`}><Printer aria-hidden="true" size={14} />Referral letter</Link>
          <Link className="btn btn--secondary btn--compact" href={`/staff/patients/${patient.id}/print/discharge`}><Printer aria-hidden="true" size={14} />Discharge summary</Link>
        </div>
      </header>

      <section className="patient-record-stats" aria-label="Record summary">
        <div className="patient-record-stat"><strong>{totalVisits}</strong><span>Total visits</span></div>
        <div className="patient-record-stat"><strong>{lastVisit ? lastVisit.toLocaleDateString("en-UG", { dateStyle: "medium" }) : "—"}</strong><span>Last visit</span></div>
        <div className="patient-record-stat"><strong>{balanceDue > 0 ? `${balanceDue.toLocaleString("en-UG")} UGX` : "Settled"}</strong><span>Outstanding balance</span></div>
        <div className="patient-record-stat"><strong>{activeAdmission ? "Admitted" : "Outpatient"}</strong><span>Current status</span></div>
      </section>

      <div className="patient-record-layout">
        <main className="patient-record-main">
      <section className="staff-panel">
        <div className="staff-panel__header"><h2>Vitals trends</h2><span className="staff-table-sub">{timeline.vitals.length} readings</span></div>
        {timeline.vitals.length === 0 ? <p className="staff-table-empty">No vitals recorded.</p> : <VitalsTrends vitals={timeline.vitals as never} />}
      </section>
      <section className="patient-record-group">
        <header className="patient-record-group__heading"><span>01</span><div><h2>Clinical record</h2><p>Diagnoses and clinician notes</p></div></header>
      <div className="staff-detail-grid">
        <section className="staff-panel">
          <div className="staff-panel__header"><h2>Diagnoses</h2><span className="staff-table-sub">{timeline.diagnoses.length}</span></div>
          {timeline.diagnoses.length === 0 ? <p className="staff-table-empty">None recorded.</p> : (
            <ul className="staff-simple-list staff-simple-list--rows">{timeline.diagnoses.map((d) => <li key={d.id}>
              <div className="staff-simple-list__main"><strong>{d.diagnosis_name}{d.diagnosis_code ? <span className="staff-inline-muted"> ({d.diagnosis_code})</span> : ""}</strong><span className="staff-simple-list__meta">{d.diagnosis_type.replaceAll("_", " ")}{!d.patient_visible ? " · Staff-only" : ""}</span></div>
              <span className="staff-simple-list__aside">{new Date(d.created_at).toLocaleDateString("en-UG", { dateStyle: "medium" })}</span>
            </li>)}</ul>
          )}
        </section>
        <section className="staff-panel">
          <div className="staff-panel__header"><h2>Clinical notes</h2><span className="staff-table-sub">{timeline.notes.length}</span></div>
          {timeline.notes.length === 0 ? <p className="staff-table-empty">None recorded.</p> : (
            <ul className="staff-simple-list staff-simple-list--rows">{timeline.notes.map((n) => {
              const author = n.profiles as { full_name?: string } | null;
              const text = clinicalNoteText(n);
              return <li key={n.id}>
                <div className="staff-simple-list__main"><strong>{n.note_type.replaceAll("_", " ")}{!n.patient_visible ? <span className="staff-inline-muted"> · Staff-only</span> : ""}</strong><span className="staff-simple-list__meta">{text.slice(0, 180)}{text.length > 180 ? "..." : ""}</span></div>
                <span className="staff-simple-list__aside">{author?.full_name ?? "Clinician"}<br />{new Date(n.created_at).toLocaleDateString("en-UG", { dateStyle: "medium" })}</span>
              </li>;
            })}</ul>
          )}
        </section>
      </div>
      </section>
      <section className="patient-record-group">
        <header className="patient-record-group__heading"><span>02</span><div><h2>Investigations</h2><p>Laboratory and imaging results</p></div></header>
      <div className="staff-detail-grid">
        <section className="staff-panel">
          <div className="staff-panel__header"><h2>Lab results</h2><span className="staff-table-sub">{timeline.labResults.length}</span></div>
          {timeline.labResults.length === 0 ? <p className="staff-table-empty">None.</p> : (
            <ul className="staff-simple-list">{timeline.labResults.map((r) => {
              const item = r.lab_order_items as { lab_tests?: { name?: string; code?: string } | null } | null;
              const test = item?.lab_tests;
              const value = r.result_value ? `${r.result_value}${r.unit ? ` ${r.unit}` : ""}` : r.result_text;
              return <li key={r.id}>
                <span>
                  <strong>{test?.name ?? "Test"}</strong>{test?.code ? ` (${test.code})` : ""} - {value ?? "No value"}
                  {r.abnormal_flag ? <> <em className={`lab-flag lab-flag--${String(r.abnormal_flag).toLowerCase()}`}>{r.abnormal_flag}</em></> : null}
                  {!r.approved_at ? <> <span className="lab-flag lab-flag--pending">Pending approval</span></> : null}
                </span>
                <span>{r.resulted_at || r.approved_at ? new Date(r.resulted_at ?? r.approved_at!).toLocaleDateString() : "—"}</span>
              </li>;
            })}</ul>
          )}
        </section>
        <section className="staff-panel">
          <div className="staff-panel__header"><h2>Imaging reports</h2><span className="staff-table-sub">{timeline.imagingReports.length}</span></div>
          {timeline.imagingReports.length === 0 ? <p className="staff-table-empty">None.</p> : (
            <ul className="staff-simple-list">{timeline.imagingReports.map((r) => {
              const order = r.imaging_orders as { imaging_tests?: { name?: string; modality?: string } | null } | null;
              return <li key={r.id}><span>{order?.imaging_tests?.name ?? "Imaging"} - {r.status}{r.impression ? `: ${r.impression.slice(0, 80)}` : ""}</span><span>{r.approved_at ? new Date(r.approved_at).toLocaleDateString() : "Pending"}</span></li>;
            })}</ul>
          )}
        </section>
      </div>
      </section>
      <section className="patient-record-group">
        <header className="patient-record-group__heading"><span>03</span><div><h2>Treatment and admissions</h2><p>Prescriptions and inpatient care</p></div></header>
      <div className="staff-detail-grid">
        <section className="staff-panel">
          <div className="staff-panel__header"><h2>Prescriptions</h2><span className="staff-table-sub">{timeline.prescriptions.length}</span></div>
          {timeline.prescriptions.length === 0 ? <p className="staff-table-empty">None.</p> : (
            <ul className="staff-simple-list staff-simple-list--rows">{timeline.prescriptions.map((rx) => {
              const items = (rx.prescription_items ?? []) as { medication_name?: string; dose?: string; frequency?: string }[];
              const names = items.map((i) => i.medication_name).filter(Boolean).join(", ") || "Items";
              return <li key={rx.id}><div className="staff-simple-list__main"><strong>{names}</strong><span className="staff-simple-list__meta">Status: {rx.status.replaceAll("_", " ")}</span></div><span className="staff-simple-list__aside">{new Date(rx.created_at).toLocaleDateString("en-UG", { dateStyle: "medium" })}</span></li>;
            })}</ul>
          )}
        </section>
        <section className="staff-panel">
          <div className="staff-panel__header"><h2>Admissions</h2><span className="staff-table-sub">{timeline.admissions.length}</span></div>
          {timeline.admissions.length === 0 ? <p className="staff-table-empty">None.</p> : (
            <ul className="staff-simple-list staff-simple-list--rows">{timeline.admissions.map((a) => {
              const ward = a.wards as { name?: string } | null;
              return <li key={a.id}><div className="staff-simple-list__main"><strong><Link className="staff-table-link" href={`/staff/wards/admissions/${a.id}`}>{a.admission_number}</Link></strong><span className="staff-simple-list__meta">{ward?.name ?? "Ward"} · {a.status.replaceAll("_", " ")}</span></div><span className="staff-simple-list__aside">{new Date(a.admitted_at).toLocaleDateString("en-UG", { dateStyle: "medium" })}</span></li>;
            })}</ul>
          )}
        </section>
      </div>
      </section>
      {(() => { const visits = [...timeline.appointments.map((a) => a.scheduled_start ? new Date(a.scheduled_start).getTime() : 0), ...timeline.encounters.map((e) => e.started_at ? new Date(e.started_at).getTime() : 0)].filter(Boolean); const lastVisit = visits.length ? new Date(Math.max(...visits)) : null; const totalVisits = timeline.appointments.length + timeline.encounters.length; return <section className="patient-record-group">
        <header className="patient-record-group__heading"><span>04</span><div><h2>Visit history</h2><p>Appointments and encounters</p></div></header>
      <section className="staff-panel">
        <div className="staff-panel__header"><h2>Appointments & encounters</h2><span className="staff-table-sub">{timeline.appointments.length + timeline.encounters.length} records</span></div>
        <div className="staff-table-wrap"><table className="staff-table">
          <thead><tr><th>When</th><th>Type</th><th>Detail</th><th>Status</th></tr></thead>
          <tbody>
            {timeline.appointments.map((a) => {
              const dept = a.departments as { name?: string } | null;
              const svc = a.services as { name?: string } | null;
              return <tr key={`a-${a.id}`}><td>{a.scheduled_start ? new Date(a.scheduled_start).toLocaleString() : "-"}</td><td>Appointment</td><td>{svc?.name ?? dept?.name ?? a.reason ?? "-"}</td><td>{a.status}</td></tr>;
            })}
            {timeline.encounters.map((e) => {
              const dept = e.departments as { name?: string } | null;
              return <tr key={`e-${e.id}`}><td>{e.started_at ? new Date(e.started_at).toLocaleString() : "-"}</td><td>Encounter</td><td>{dept?.name ?? "-"}{e.chief_complaint ? ` - ${e.chief_complaint}` : ""}</td><td>{e.status}</td></tr>;
            })}
            {timeline.appointments.length + timeline.encounters.length === 0 ? <tr><td colSpan={4} className="staff-table-empty">No visits yet.</td></tr> : null}
          </tbody>
        </table></div>
      </section>
      </section>; })()}
        </main>
        <aside className="patient-record-sidebar">
          <section className="staff-panel">
            <div className="staff-panel__header"><h2>Demographics</h2></div>
            <dl className="staff-detail-list patient-record-details">
              <div><dt>Phone</dt><dd>{patient.phone ?? "-"}</dd></div>
              <div><dt>Email</dt><dd>{patient.email ?? "-"}</dd></div>
              <div><dt>National ID</dt><dd>{patient.national_id ?? "-"}</dd></div>
              <div><dt>Marital status</dt><dd>{patient.marital_status ?? "-"}</dd></div>
              <div><dt>Religion</dt><dd>{patient.religion ?? "-"}</dd></div>
              <div><dt>Occupation</dt><dd>{patient.occupation ?? "-"}</dd></div>
              <div><dt>Preferred language</dt><dd>{patient.preferred_language ?? "-"}</dd></div>
              <div className="staff-detail-list__wide"><dt>Address</dt><dd>{[patient.address_line, patient.city, patient.district].filter(Boolean).join(", ") || "-"}</dd></div>
              <div className="staff-detail-list__wide"><dt>Emergency contact</dt><dd>{patient.emergency_contact_name ?? "-"}{patient.emergency_contact_relationship ? ` (${patient.emergency_contact_relationship})` : ""}{patient.emergency_contact_phone ? ` | ${patient.emergency_contact_phone}` : ""}</dd></div>
              <div className="staff-detail-list__wide"><dt>Secondary contact</dt><dd>{patient.secondary_contact_name ?? "-"}{patient.secondary_contact_relationship ? ` (${patient.secondary_contact_relationship})` : ""}{patient.secondary_contact_phone ? ` | ${patient.secondary_contact_phone}` : ""}</dd></div>
            </dl>
            <div className="patient-record-sidebar__edit"><PatientEditForm canEdit={canEdit} patient={patient} /></div>
          </section>
          <section className="staff-panel">
            <div className="staff-panel__header"><h2>Allergies</h2><PatientAllergyForm patientId={patient.id} /></div>
            {timeline.allergies.length === 0 && !patient.allergies_summary ? <p className="staff-table-empty">No allergies recorded.</p> : (
              <ul className="staff-simple-list staff-simple-list--rows">
                {timeline.allergies.map((a) => (
                  <li key={a.id}><div className="staff-simple-list__main"><strong>{a.allergen}</strong><span className="staff-simple-list__meta">{a.severity}{a.reaction ? ` · ${a.reaction}` : ""}</span></div><span className="staff-simple-list__aside">{new Date(a.created_at).toLocaleDateString("en-UG", { dateStyle: "medium" })}</span></li>
                ))}
                {patient.allergies_summary ? <li><div className="staff-simple-list__main"><strong>Summary note</strong><span className="staff-simple-list__meta">{patient.allergies_summary}</span></div><span className="staff-simple-list__aside">Note</span></li> : null}
              </ul>
            )}
          </section>
          <section className="staff-panel">
            <div className="staff-panel__header"><h2>Billing</h2><Link className="staff-table-link" href="/staff/billing">View billing</Link></div>
            {timeline.invoices.length === 0 ? <p className="staff-table-empty">No invoices.</p> : (
              <ul className="staff-simple-list staff-simple-list--rows">{timeline.invoices.slice(0, 10).map((invoice) => (
                <li key={invoice.id}><div className="staff-simple-list__main"><strong>{invoice.invoice_number}</strong><span className="staff-simple-list__meta">{invoice.status.replaceAll("_", " ")} · {Number(invoice.total).toLocaleString()} {invoice.currency_code}</span></div><span className="staff-simple-list__aside">{Number(invoice.balance).toLocaleString()} due</span></li>
              ))}</ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return <span className="staff-table-sub">-</span>;
  const w = 120, h = 28, pad = 2;
  const min = Math.min(...values), max = Math.max(...values);
  const range = max - min || 1;
  const points = values.slice(-30).map((v, i, arr) => `${pad + (i / (arr.length - 1)) * (w - pad * 2)},${h - pad - ((v - min) / range) * (h - pad * 2)}`).join(" ");
  return <svg height={h} preserveAspectRatio="none" width={w} viewBox={`0 0 ${w} ${h}`}><polyline fill="none" points={points} stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>;
}

function VitalsTrends({ vitals }: { vitals: { recorded_at: string; temperature_c: number | null; pulse_bpm: number | null; respiratory_rate: number | null; systolic_bp: number | null; diastolic_bp: number | null; oxygen_saturation: number | null; weight_kg: number | null; blood_glucose_mmol: number | null; muac_cm: number | null; pain_score: number | null }[] }) {
  const series = (key: keyof (typeof vitals)[number]) => vitals.map((v) => v[key] as number | null).filter((v): v is number => v != null).reverse();
  const latestOf = (key: keyof (typeof vitals)[number]) => {
    for (const v of vitals) { const val = v[key] as number | null; if (val != null) return val; }
    return null;
  };
  const latestBp = vitals.find((v) => v.systolic_bp != null);
  const rows = [
    { label: "Pulse", unit: "bpm", icon: HeartPulse, latest: latestOf("pulse_bpm"), values: series("pulse_bpm"), color: "#b56a15" },
    { label: "Blood pressure", unit: "mmHg", icon: Activity, latest: latestBp ? `${latestBp.systolic_bp}/${latestBp.diastolic_bp ?? "-"}` : null, values: series("systolic_bp"), color: "#2e7dc4" },
    { label: "Temperature", unit: "°C", icon: Thermometer, latest: latestOf("temperature_c"), values: series("temperature_c"), color: "#b54136" },
    { label: "Respiratory rate", unit: "/min", icon: Wind, latest: latestOf("respiratory_rate"), values: series("respiratory_rate"), color: "#7c3aed" },
    { label: "Oxygen saturation", unit: "%", icon: Droplet, latest: latestOf("oxygen_saturation"), values: series("oxygen_saturation"), color: "#087f7a" },
    { label: "Weight", unit: "kg", icon: Scale, latest: latestOf("weight_kg"), values: series("weight_kg"), color: "#596e9b" },
    { label: "Blood glucose", unit: "mmol/L", icon: Gauge, latest: latestOf("blood_glucose_mmol"), values: series("blood_glucose_mmol"), color: "#0e7490" },
    { label: "MUAC", unit: "cm", icon: Ruler, latest: latestOf("muac_cm"), values: series("muac_cm"), color: "#b91c1c" },
    { label: "Pain score", unit: "/10", icon: AlertTriangle, latest: latestOf("pain_score"), values: series("pain_score"), color: "#dc2626" },
  ];
  const latestRecorded = vitals.map((v) => v.recorded_at).filter(Boolean).sort().at(-1);
  return (
    <div className="patient-vitals">
      <div className="patient-vitals-grid">
        {rows.map((row) => {
          const Icon = row.icon;
          return <article className="patient-vitals-card" key={row.label}>
            <header className="patient-vitals-card__head">
              <span className="patient-vitals-card__icon" style={{ color: row.color, background: `${row.color}14` }}><Icon aria-hidden="true" size={15} /></span>
              <span>{row.label}</span>
            </header>
            <div className="patient-vitals-card__value">
              <strong>{row.latest ?? "—"}</strong>
              <small>{row.unit}</small>
            </div>
            {row.values.length > 1 ? <Sparkline color={row.color} values={row.values} /> : <small className="patient-vitals-card__hint">{row.values.length === 1 ? "Single reading" : "No readings"}</small>}
          </article>;
        })}
      </div>
      {latestRecorded ? <p className="patient-vitals__date">Latest recorded {new Date(latestRecorded).toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" })}</p> : null}
    </div>
  );
}
