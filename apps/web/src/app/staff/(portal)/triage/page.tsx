import Link from "next/link";
import { Search } from "lucide-react";
import { PatientQuickViewDialog } from "@/features/patients/components/patient-quick-view-dialog";
import { getTriageQueue } from "@/server/services/reception.service";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { patientMeta } from "@/lib/patient-meta";
import { AuthorizationError } from "@/server/errors";

export const metadata = { title: "Triage" };

const priorityRank: Record<string, number> = { emergency: 0, urgent: 1, priority: 2, routine: 3 };

export default async function TriagePage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const term = (q ?? "").trim().toLowerCase();
  let entries;
  try { entries = await getTriageQueue(); }
  catch (error) { if (error instanceof AuthorizationError) return <StaffAccessDenied />; throw error; }
  const visible = term ? entries.filter((entry) => {
    const patient = entry.encounters?.patients;
    return `${patient?.first_name ?? ""} ${patient?.last_name ?? ""} ${patient?.patient_number ?? ""}`.toLowerCase().includes(term);
  }) : entries;
  const sorted = [...visible].sort((a, b) => (priorityRank[a.priority] ?? 9) - (priorityRank[b.priority] ?? 9) || new Date(a.checked_in_at).getTime() - new Date(b.checked_in_at).getTime());
  return <div className="staff-page">
    <StaffPageHeader eyebrow="Clinical intake" title="Triage" description="Assess patients before clinician review." />
    <SoftGetForm className="patient-directory__search lab-order-search">
      <Search aria-hidden="true" size={17} />
      <input defaultValue={q ?? ""} name="q" placeholder="Search patient name or number…" />
      <button className="btn btn--compact" type="submit">Search</button>
    </SoftGetForm>
    {term ? <p className="patient-directory__count" role="status">{visible.length} patient{visible.length === 1 ? "" : "s"} matching “{q?.trim()}” · <Link href="/staff/triage">Clear</Link></p> : null}
    {sorted.length ? <div className="staff-triage-list">{sorted.map((entry) => { const patient = entry.encounters?.patients; return <article className="staff-triage-card" key={entry.id}>
      <div className="staff-triage-card__identity"><h2>{patient?.id ? <PatientQuickViewDialog name={`${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() || "Patient"} patientId={patient.id} /> : patient ? `${patient.first_name} ${patient.last_name}` : "Patient"}</h2><p>{[patient?.patient_number, patientMeta(patient)].filter(Boolean).join(" · ") || "Patient number unavailable"}</p></div>
      <dl><div><dt>Arrival</dt><dd>{new Date(entry.checked_in_at).toLocaleTimeString("en-UG", { hour: "2-digit", minute: "2-digit" })}</dd></div><div><dt>Department</dt><dd>{entry.departments?.name ?? "Unavailable"}</dd></div><div><dt>Stage</dt><dd>{entry.status === "waiting_triage" ? "Waiting for triage" : "In triage"}</dd></div></dl>
      <span className={`staff-priority staff-priority--${entry.priority}`}>{entry.priority}</span>
      <Link className="btn btn-primary" href={`/staff/triage/${entry.id}`}>{entry.status === "waiting_triage" ? "Start triage" : "Continue"}</Link>
    </article>; })}</div> : <div className="staff-empty"><h2>{term ? "No patients match your search." : "No patients are waiting for triage."}</h2><p>{term ? "Try a different name or patient number." : "New check-ins will appear here."}</p></div>}
  </div>;
}
