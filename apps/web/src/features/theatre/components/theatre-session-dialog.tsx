"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { createSessionAction, getSessionAction, updateSessionAction } from "@/server/actions/theatre.actions";
import { SESSION_STATUS_LABELS, SURGERY_STATUS_LABELS, STATUS_TONE } from "@/features/theatre/theatre-shared";

type Facility = { id: string; name: string };
type Surgery = { id: string; procedure_name: string; status: string; patient_id?: string; patients?: { first_name?: string; last_name?: string } | null; scheduled_at?: string | null };
type Session = {
  id: string; theatre_name: string; session_date: string; status: string; facility_id: string;
  start_time: string | null; end_time: string | null; created_at?: string;
  facilities?: { id?: string; name?: string } | null;
  created_by_profile?: { full_name?: string | null } | null;
  surgeries?: Surgery[] | null;
  session_surgeries?: Surgery[] | null;
};

export function TheatreSessionDialog({ session, facilities, canManage, trigger }: { session?: Session | null; facilities: Facility[]; canManage: boolean; trigger?: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<Session | null>(session ?? null);
  const [mode, setMode] = useState<"view" | "edit">("view");
  const [pending, startTransition] = useTransition();
  const isNew = !session;

  const openDialog = () => {
    setOpen(true); setMode(isNew ? "edit" : "view"); setError(""); setDetail(session ?? null);
    if (session) {
      setLoading(true);
      getSessionAction(session.id).then((result) => {
        if ("error" in result) setError(result.error ?? "We couldn't load this session.");
        else setDetail(result.session as Session);
      }).catch(() => setError("We couldn't load this session.")).finally(() => setLoading(false));
    }
  };

  const run = (fn: () => Promise<{ error?: string; success?: boolean } | undefined>) => startTransition(async () => {
    const result = await fn();
    if (result?.error) setError(result.error);
    else { setError(""); setMode("view"); router.refresh(); if (session) openDialog(); }
  });

  const setStatus = (status: string) => {
    const fd = new FormData();
    fd.set("session_id", session!.id);
    fd.set("status", status);
    run(() => updateSessionAction(null, fd));
  };

  const surgeries = detail?.session_surgeries ?? detail?.surgeries ?? [];
  const editable = canManage && detail && detail.status !== "completed" && detail.status !== "cancelled";

  return (
    <>
      {trigger
        ? <span onClick={openDialog} style={{ display: "inline-block" }}>{trigger}</span>
        : <button className="workspace-link-trigger workspace-link-trigger--strong" onClick={openDialog} type="button">{session?.theatre_name ?? "New session"}</button>}
      <WorkspaceDialog description={detail ? `${detail.facilities?.name ?? ""} · ${detail.session_date}` : "Theatre session"} eyebrow="Clinical · Theatre" onClose={() => setOpen(false)} open={open} size="lg" title={detail?.theatre_name ?? "Theatre session"}>
        {isNew || mode === "edit" ? (
          <form action={(fd) => {
            if (session) fd.set("session_id", session.id);
            run(() => session ? updateSessionAction(null, fd) : createSessionAction(null, fd));
            if (!session) setOpen(false);
          }} className="staff-form-grid">
            {error ? <p className="workspace-message workspace-message--error" role="alert" style={{ gridColumn: "1 / -1" }}>{error}</p> : null}
            <p className="billing-section-eyebrow">{session ? "Edit session" : "New theatre session"}</p>
            <select name="facility_id" required defaultValue={detail?.facility_id ?? ""}><option value="" disabled>Facility…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
            <input name="theatre_name" placeholder="Theatre name (e.g. Main OT)" required defaultValue={detail?.theatre_name ?? ""} />
            <input name="session_date" type="date" required defaultValue={detail?.session_date ?? ""} />
            <div style={{ display: "flex", gap: ".5rem" }}><input name="start_time" type="time" defaultValue={detail?.start_time ?? ""} /><input name="end_time" type="time" defaultValue={detail?.end_time ?? ""} /></div>
            <div className="staff-form-actions">
              <button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : session ? "Save changes" : "Create session"}</button>
              {session ? <button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button> : <button className="btn btn--secondary btn--compact" onClick={() => setOpen(false)} type="button">Cancel</button>}
            </div>
          </form>
        ) : null}

        {!isNew && mode === "view" ? (
          <div className="workspace-stack">
            {loading ? <p className="workspace-dialog__state" role="status">Loading session…</p> : null}
            {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
            {detail ? (
              <>
                <div className="workspace-figures">
                  <div><span>Status</span><strong>{SESSION_STATUS_LABELS[detail.status] ?? detail.status}</strong></div>
                  <div><span>Date</span><strong>{detail.session_date}</strong></div>
                  <div><span>Time</span><strong>{detail.start_time ?? "—"}{detail.end_time ? `–${detail.end_time}` : ""}</strong></div>
                  <div><span>Surgeries</span><strong>{surgeries.length}</strong></div>
                </div>
                <section className="workspace-section">
                  <div className="workspace-section__head"><h3>Session</h3>{canManage ? <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                    {editable ? <button className="btn btn--secondary btn--compact" onClick={() => setMode("edit")} type="button">Edit</button> : null}
                    {detail.status === "scheduled" ? <button className="btn btn--compact" onClick={() => setStatus("in_progress")} type="button">Start session</button> : null}
                    {detail.status === "in_progress" ? <button className="btn btn--compact" onClick={() => setStatus("completed")} type="button">Complete session</button> : null}
                    {detail.status === "scheduled" || detail.status === "in_progress" ? <button className="btn btn--secondary btn--compact" onClick={() => setStatus("cancelled")} type="button">Cancel session</button> : null}
                  </div> : null}</div>
                  <dl className="workspace-detail-grid">
                    <div><dt>Facility</dt><dd>{detail.facilities?.name ?? "—"}</dd></div>
                    <div><dt>Created</dt><dd>{detail.created_at ? new Date(detail.created_at).toLocaleDateString() : "—"}{detail.created_by_profile?.full_name ? ` · ${detail.created_by_profile.full_name}` : ""}</dd></div>
                  </dl>
                </section>
                <section className="workspace-section">
                  <div className="workspace-section__head"><h3>Scheduled surgeries</h3><span className="staff-table-sub">{surgeries.length}</span></div>
                  {surgeries.length === 0 ? <p className="staff-table-empty">No surgeries booked into this session.</p> : (
                    <div className="staff-table-wrap"><table className="staff-table">
                      <thead><tr><th>Patient</th><th>Procedure</th><th>Scheduled</th><th>Status</th></tr></thead>
                      <tbody>
                        {surgeries.map((s) => {
                          const p = s.patients;
                          return <tr key={s.id}>
                            <td>{p ? `${p.first_name} ${p.last_name}` : "—"}</td>
                            <td>{s.procedure_name}</td>
                            <td>{s.scheduled_at ? new Date(s.scheduled_at).toLocaleString() : "—"}</td>
                            <td><span className={`staff-status ${STATUS_TONE[s.status] ?? ""}`}>{SURGERY_STATUS_LABELS[s.status] ?? s.status.replace("_", " ")}</span></td>
                          </tr>;
                        })}
                      </tbody>
                    </table></div>
                  )}
                </section>
              </>
            ) : null}
          </div>
        ) : null}
      </WorkspaceDialog>
    </>
  );
}
