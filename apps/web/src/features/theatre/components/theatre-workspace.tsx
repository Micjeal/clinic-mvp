"use client";

import { TheatreSessionDialog } from "@/features/theatre/components/theatre-session-dialog";
import { SurgeryDialog } from "@/features/theatre/components/surgery-dialog";
import { SESSION_STATUS_LABELS, SURGERY_STATUS_LABELS, STATUS_TONE } from "@/features/theatre/theatre-shared";

type Session = { id: string; theatre_name: string; session_date: string; status: string; facility_id: string; start_time: string | null; end_time: string | null; facilities?: { name?: string } | null; surgeries?: { id: string }[] | null };
type Surgery = {
  id: string; procedure_name: string; procedure_code: string | null; status: string; scheduled_at: string | null;
  patients?: { first_name?: string; last_name?: string; patient_number?: string } | null;
  theatre_sessions?: { id?: string; theatre_name?: string; session_date?: string } | null;
  facilities?: { name?: string } | null;
  surgeon?: { full_name?: string | null } | null;
};

export function TheatreWorkspace({ sessions, surgeries, facilities, patients, team, canManage }: { sessions: Session[]; surgeries: Surgery[]; facilities: { id: string; name: string }[]; patients: { id: string; first_name: string; last_name: string; patient_number: string }[]; team: { user_id: string; full_name: string }[]; canManage: boolean }) {
  return (
    <>
      <section className="staff-panel">
        <div className="staff-panel__header"><h2>Surgeries</h2><span className="staff-table-sub">{surgeries.length}</span></div>
        <div className="staff-table-wrap"><table className="staff-table">
          <thead><tr><th>Patient</th><th>Procedure</th><th>Theatre / date</th><th>Scheduled</th><th>Surgeon</th><th>Status</th></tr></thead>
          <tbody>
            {surgeries.length === 0 ? <tr><td colSpan={6} className="staff-table-empty">No surgeries booked.</td></tr> : surgeries.map((s) => {
              const p = s.patients;
              return (
                <tr key={s.id}>
                  <td>{p ? `${p.first_name} ${p.last_name}` : "—"}</td>
                  <td><SurgeryDialog surgery={s as never} sessions={sessions as never} facilities={facilities} patients={patients} team={team} canManage={canManage} trigger={<span>{s.procedure_name}</span>} /></td>
                  <td>{s.theatre_sessions ? `${s.theatre_sessions.theatre_name} · ${s.theatre_sessions.session_date}` : "—"}</td>
                  <td>{s.scheduled_at ? new Date(s.scheduled_at).toLocaleString() : "—"}</td>
                  <td>{s.surgeon?.full_name ?? "—"}</td>
                  <td><span className={`staff-status ${STATUS_TONE[s.status] ?? ""}`}>{SURGERY_STATUS_LABELS[s.status] ?? s.status.replace("_", " ")}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </section>

      <section className="staff-panel">
        <div className="staff-panel__header"><h2>Theatre sessions</h2><span className="staff-table-sub">{sessions.length}</span></div>
        <div className="staff-table-wrap"><table className="staff-table">
          <thead><tr><th>Theatre</th><th>Facility</th><th>Date</th><th>Time</th><th>Status</th><th>Surgeries</th></tr></thead>
          <tbody>
            {sessions.length === 0 ? <tr><td colSpan={6} className="staff-table-empty">No sessions scheduled.</td></tr> : sessions.map((s) => (
              <tr key={s.id}>
                <td><TheatreSessionDialog session={s as never} facilities={facilities} canManage={canManage} trigger={<span>{s.theatre_name}</span>} /></td>
                <td>{s.facilities?.name ?? "—"}</td>
                <td>{s.session_date}</td>
                <td>{s.start_time ?? "—"}{s.end_time ? `–${s.end_time}` : ""}</td>
                <td><span className={`staff-status ${STATUS_TONE[s.status] ?? ""}`}>{SESSION_STATUS_LABELS[s.status] ?? s.status}</span></td>
                <td>{(s.surgeries ?? []).length}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </>
  );
}
