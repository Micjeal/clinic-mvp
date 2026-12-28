"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { createSurgeryAction, getSurgeryAction, updateSurgeryAction, updateSurgeryDetailsAction } from "@/server/actions/theatre.actions";
import { SURGERY_STATUS_LABELS, STATUS_TONE } from "@/features/theatre/theatre-shared";

type Patient = { id: string; first_name: string; last_name: string; patient_number: string };
type Facility = { id: string; name: string };
type TeamMember = { user_id: string; full_name: string };
type Session = { id: string; theatre_name: string; session_date: string; status: string };
type Surgery = {
  id: string; procedure_name: string; procedure_code: string | null; status: string;
  scheduled_at: string | null; blood_loss_ml: number | null;
  operative_note: string | null; findings: string | null; procedure_performed: string | null;
  complications: string | null; outcome: string | null;
  facility_id?: string | null;
  surgeon_user_id?: string | null;
  anaesthetist_user_id?: string | null;
  patients?: { first_name?: string; last_name?: string; patient_number?: string } | null;
  theatre_sessions?: { id?: string; theatre_name?: string; session_date?: string; status?: string } | null;
  facilities?: { id?: string; name?: string } | null;
  surgeon?: { full_name?: string | null } | null;
  anaesthetist?: { full_name?: string | null } | null;
  created_by_profile?: { full_name?: string | null } | null;
  created_at?: string;
};

const toLocalInput = (iso: string | null | undefined) => iso ? new Date(iso).toISOString().slice(0, 16) : "";

export function SurgeryDialog({ surgery, sessions, facilities, patients, team, canManage, trigger }: { surgery?: Surgery | null; sessions: Session[]; facilities: Facility[]; patients: Patient[]; team: TeamMember[]; canManage: boolean; trigger?: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<Surgery | null>(surgery ?? null);
  const [mode, setMode] = useState<"view" | "edit" | "notes">("view");
  const [pending, startTransition] = useTransition();
  const isNew = !surgery;

  const load = async (id: string) => {
    setLoading(true);
    try {
      const result = await getSurgeryAction(id);
      if ("error" in result) setError(result.error ?? "We couldn't load this surgery.");
      else setDetail(result.surgery as Surgery);
    } catch {
      setError("We couldn't load this surgery.");
    } finally {
      setLoading(false);
    }
  };

  const openDialog = () => {
    setOpen(true); setMode(isNew ? "edit" : "view"); setError(""); setDetail(surgery ?? null);
    if (surgery) void load(surgery.id);
  };

  const run = (fn: () => Promise<{ error?: string; success?: boolean } | undefined>, closeOnSuccess = false) => startTransition(async () => {
    const result = await fn();
    if (result?.error) setError(result.error);
    else {
      setError("");
      if (closeOnSuccess) { setOpen(false); router.refresh(); return; }
      setMode("view");
      if (surgery) await load(surgery.id);
      router.refresh();
    }
  });

  const setStatus = (status: string) => {
    const fd = new FormData();
    fd.set("surgery_id", detail!.id);
    fd.set("status", status);
    run(() => updateSurgeryAction(null, fd));
  };

  const editable = canManage && detail && detail.status !== "completed" && detail.status !== "cancelled";
  const label = detail ? `${detail.patients ? `${detail.patients.first_name} ${detail.patients.last_name}` : "Surgery"} — ${detail.procedure_name}` : "Book surgery";

  return (
    <>
      {trigger
        ? <span onClick={openDialog} style={{ display: "inline-block" }}>{trigger}</span>
        : <button className="workspace-link-trigger workspace-link-trigger--strong" onClick={openDialog} type="button">{label}</button>}
      <WorkspaceDialog description={detail ? `${SURGERY_STATUS_LABELS[detail.status] ?? detail.status}${detail.theatre_sessions ? ` · ${detail.theatre_sessions.theatre_name} ${detail.theatre_sessions.session_date}` : ""}` : "Surgical booking"} eyebrow="Clinical · Theatre" onClose={() => setOpen(false)} open={open} size="lg" title={detail?.procedure_name ?? "Book surgery"}>
        {isNew || (mode === "edit" && detail) ? (
          <form action={(fd) => {
            if (detail) fd.set("surgery_id", detail.id);
            run(() => detail ? updateSurgeryDetailsAction(null, fd) : createSurgeryAction(null, fd), isNew);
          }} className="staff-form-grid">
            {error ? <p className="workspace-message workspace-message--error" role="alert" style={{ gridColumn: "1 / -1" }}>{error}</p> : null}
            <p className="billing-section-eyebrow">{detail ? "Reschedule / edit surgery" : "Book surgery"}</p>
            {detail ? null : (
              <>
                <select name="patient_id" required defaultValue=""><option value="" disabled>Patient…</option>{patients.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} ({p.patient_number})</option>)}</select>
                <select name="facility_id" required defaultValue=""><option value="" disabled>Facility…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
              </>
            )}
            <input name="procedure_name" placeholder="Procedure (e.g. Appendectomy)" required defaultValue={detail?.procedure_name ?? ""} />
            <input name="procedure_code" placeholder="Procedure code (optional)" defaultValue={detail?.procedure_code ?? ""} />
            <select name="theatre_session_id" defaultValue={detail?.theatre_sessions?.id ?? ""}><option value="">No session…</option>{sessions.filter((s) => s.status === "scheduled" || s.status === "in_progress" || s.id === detail?.theatre_sessions?.id).map((s) => <option key={s.id} value={s.id}>{s.theatre_name} — {s.session_date}</option>)}</select>
            <input name="scheduled_at" type="datetime-local" defaultValue={toLocalInput(detail?.scheduled_at)} />
            <select name="surgeon_user_id" defaultValue={detail?.surgeon_user_id ?? ""}><option value="">Surgeon (optional)…</option>{team.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}</select>
            <select name="anaesthetist_user_id" defaultValue={detail?.anaesthetist_user_id ?? ""}><option value="">Anaesthetist (optional)…</option>{team.map((m) => <option key={m.user_id} value={m.user_id}>{m.full_name}</option>)}</select>
            <div className="staff-form-actions">
              <button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : detail ? "Save changes" : "Book surgery"}</button>
              <button className="btn btn--secondary btn--compact" onClick={() => (detail ? setMode("view") : setOpen(false))} type="button">Cancel</button>
            </div>
          </form>
        ) : null}

        {!isNew && mode === "view" ? (
          <div className="workspace-stack">
            {loading ? <p className="workspace-dialog__state" role="status">Loading surgery…</p> : null}
            {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
            {detail ? (
              <>
                <div className="workspace-figures">
                  <div><span>Status</span><strong>{SURGERY_STATUS_LABELS[detail.status] ?? detail.status}</strong></div>
                  <div><span>Scheduled</span><strong>{detail.scheduled_at ? new Date(detail.scheduled_at).toLocaleString() : "—"}</strong></div>
                  <div><span>Theatre</span><strong>{detail.theatre_sessions ? `${detail.theatre_sessions.theatre_name} · ${detail.theatre_sessions.session_date}` : "—"}</strong></div>
                  <div><span>Blood loss</span><strong>{detail.blood_loss_ml != null ? `${detail.blood_loss_ml} ml` : "—"}</strong></div>
                </div>
                <section className="workspace-section">
                  <div className="workspace-section__head"><h3>Surgery</h3>{canManage ? <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                    {editable ? <button className="btn btn--secondary btn--compact" onClick={() => setMode("edit")} type="button">Reschedule</button> : null}
                    {detail.status === "scheduled" ? <button className="btn btn--compact" onClick={() => setStatus("in_progress")} type="button">Start surgery</button> : null}
                    {detail.status === "in_progress" ? <button className="btn btn--compact" onClick={() => setMode("notes")} type="button">Complete &amp; notes</button> : null}
                    {detail.status === "scheduled" ? <button className="btn btn--secondary btn--compact" onClick={() => setStatus("postponed")} type="button">Postpone</button> : null}
                    {detail.status === "scheduled" || detail.status === "postponed" ? <button className="btn btn--compact" onClick={() => setStatus("in_progress")} type="button">{detail.status === "postponed" ? "Resume" : "Start"}</button> : null}
                    {detail.status !== "completed" && detail.status !== "cancelled" ? <button className="btn btn--secondary btn--compact" onClick={() => setStatus("cancelled")} type="button">Cancel</button> : null}
                  </div> : null}</div>
                  <dl className="workspace-detail-grid">
                    <div><dt>Patient</dt><dd>{detail.patients ? `${detail.patients.first_name} ${detail.patients.last_name} (${detail.patients.patient_number})` : "—"}</dd></div>
                    <div><dt>Procedure</dt><dd>{detail.procedure_name}{detail.procedure_code ? ` · ${detail.procedure_code}` : ""}</dd></div>
                    <div><dt>Facility</dt><dd>{detail.facilities?.name ?? "—"}</dd></div>
                    <div><dt>Surgeon</dt><dd>{detail.surgeon?.full_name ?? "—"}</dd></div>
                    <div><dt>Anaesthetist</dt><dd>{detail.anaesthetist?.full_name ?? "—"}</dd></div>
                    <div><dt>Booked by</dt><dd>{detail.created_at ? new Date(detail.created_at).toLocaleDateString() : "—"}{detail.created_by_profile?.full_name ? ` · ${detail.created_by_profile.full_name}` : ""}</dd></div>
                  </dl>
                </section>
                <section className="workspace-section">
                  <div className="workspace-section__head"><h3>Operative record</h3></div>
                  {detail.procedure_performed || detail.findings || detail.operative_note || detail.complications || detail.outcome ? (
                    <dl className="workspace-detail-grid">
                      {detail.procedure_performed ? <div style={{ gridColumn: "1 / -1" }}><dt>Procedure performed</dt><dd>{detail.procedure_performed}</dd></div> : null}
                      {detail.findings ? <div style={{ gridColumn: "1 / -1" }}><dt>Findings</dt><dd>{detail.findings}</dd></div> : null}
                      {detail.operative_note ? <div style={{ gridColumn: "1 / -1" }}><dt>Operative note</dt><dd>{detail.operative_note}</dd></div> : null}
                      {detail.complications ? <div><dt>Complications</dt><dd>{detail.complications}</dd></div> : null}
                      {detail.outcome ? <div><dt>Outcome</dt><dd>{detail.outcome}</dd></div> : null}
                    </dl>
                  ) : <p className="staff-table-empty">No operative notes recorded yet.</p>}
                </section>
              </>
            ) : null}
          </div>
        ) : null}

        {!isNew && mode === "notes" && detail ? (
          <form action={(fd) => { fd.set("surgery_id", detail.id); fd.set("status", "completed"); run(() => updateSurgeryAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Complete surgery &amp; operative notes</p>
            {error ? <p className="workspace-message workspace-message--error" role="alert" style={{ gridColumn: "1 / -1" }}>{error}</p> : null}
            <textarea name="procedure_performed" placeholder="Procedure performed" rows={2} defaultValue={detail.procedure_performed ?? ""} />
            <textarea name="findings" placeholder="Findings" rows={2} defaultValue={detail.findings ?? ""} />
            <textarea name="operative_note" placeholder="Operative note" rows={3} defaultValue={detail.operative_note ?? ""} />
            <div style={{ display: "flex", gap: ".5rem" }}><input name="blood_loss_ml" type="number" min="0" placeholder="Blood loss (ml)" defaultValue={detail.blood_loss_ml ?? ""} /><input name="outcome" placeholder="Outcome" defaultValue={detail.outcome ?? ""} /></div>
            <textarea name="complications" placeholder="Complications (optional)" rows={2} defaultValue={detail.complications ?? ""} />
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Complete surgery"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Back</button></div>
          </form>
        ) : null}
      </WorkspaceDialog>
    </>
  );
}
