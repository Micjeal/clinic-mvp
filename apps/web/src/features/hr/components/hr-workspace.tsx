"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { createShiftAction, deleteShiftAction, requestLeaveAction, reviewLeaveAction, updateShiftAction, cancelLeaveRequestAction } from "@/server/actions/hr.actions";
import { useSoftRefresh } from "@/lib/use-soft-refresh";
import { LEAVE_TYPE_LABELS, LEAVE_STATUS_LABELS, leaveDays } from "@/features/hr/hr-shared";

type Membership = { id: string; profiles?: { full_name?: string; email?: string } | null; roles?: { name?: string } | null };
type Facility = { id: string; name: string };
export type Shift = { id: string; shift_date: string; start_time: string; end_time: string; role_on_duty: string | null; notes?: string | null; staff_membership_id?: string; facility_id?: string | null; staff_memberships?: { profiles?: { full_name?: string } | null } | null; facilities?: { name?: string } | null };
export type LeaveRequest = { id: string; leave_type: string; start_date: string; end_date: string; reason: string | null; status: string; review_notes?: string | null; staff_membership_id?: string; staff_memberships?: { profiles?: { full_name?: string } | null } | null };

export function ShiftDialog({ memberships, facilities, shift, trigger }: { memberships: Membership[]; facilities: Facility[]; shift?: Shift | null; trigger?: React.ReactNode }) {
  const refresh = useSoftRefresh();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const editing = !!shift;

  const submit = (formData: FormData) => startTransition(async () => {
    if (editing) formData.set("shift_id", shift!.id);
    const result = editing ? await updateShiftAction(null, formData) : await createShiftAction(null, formData);
    if (result?.error) setError(result.error);
    else { setError(""); setOpen(false); refresh(); }
  });

  return (
    <>
      {trigger ? <span onClick={() => { setError(""); setOpen(true); }} style={{ display: "inline-flex" }}>{trigger}</span> : <button className="btn btn--primary" onClick={() => { setError(""); setOpen(true); }} type="button"><Plus aria-hidden="true" />{editing ? "Edit shift" : "Schedule shift"}</button>}
      <WorkspaceDialog eyebrow="People · Scheduling" onClose={() => setOpen(false)} open={open} size="lg" title={editing ? "Edit shift" : "Schedule a shift"}>
        <form action={submit} className="staff-form-grid">
          <label>Staff<select name="staff_membership_id" required defaultValue={shift?.staff_membership_id ?? ""}>
            <option value="">Choose…</option>
            {memberships.map((m) => { const profile = m.profiles as { full_name?: string; email?: string } | null; const role = m.roles as { name?: string } | null; return <option key={m.id} value={m.id}>{profile?.full_name ?? profile?.email}{role?.name ? ` — ${role.name}` : ""}</option>; })}
          </select></label>
          <label>Facility<select name="facility_id" defaultValue={shift?.facility_id ?? ""}><option value="">Any facility</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
          <label>Date<input name="shift_date" required type="date" defaultValue={shift?.shift_date ?? ""} /></label>
          <label>Start<input name="start_time" required type="time" defaultValue={shift?.start_time?.slice(0, 5) ?? ""} /></label>
          <label>End<input name="end_time" required type="time" defaultValue={shift?.end_time?.slice(0, 5) ?? ""} /></label>
          <label>Role on duty<input name="role_on_duty" defaultValue={shift?.role_on_duty ?? ""} placeholder="e.g. Triage nurse" /></label>
          <label className="staff-form-grid__wide">Notes<input name="notes" defaultValue={shift?.notes ?? ""} /></label>
          {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
          <div className="staff-form-actions">
            <button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : editing ? "Save changes" : "Add shift"}</button>
            <button className="btn btn--secondary btn--compact" onClick={() => setOpen(false)} type="button">Cancel</button>
            {editing ? <button className="btn btn--secondary btn--compact" disabled={pending} onClick={() => startTransition(async () => { const r = await deleteShiftAction(shift.id); if (r?.error) setError(r.error); else { setOpen(false); refresh(); } })} type="button">Remove</button> : null}
          </div>
        </form>
      </WorkspaceDialog>
    </>
  );
}

export function LeaveRequestForm() {
  const refresh = useSoftRefresh();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <form action={(formData) => startTransition(async () => {
      const result = await requestLeaveAction(null, formData);
      setMessage(result.error ?? "Request submitted.");
      if (!result.error) refresh();
    })} className="staff-form-grid" style={{ marginBottom: "1.25rem" }}>
      <label>Type<select name="leave_type" defaultValue="annual">{Object.entries(LEAVE_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      <label>From<input name="start_date" required type="date" /></label>
      <label>To<input name="end_date" required type="date" /></label>
      <label className="staff-form-grid__wide">Reason<textarea name="reason" rows={2} /></label>
      <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Submitting…" : "Request leave"}</button>{message ? <span className="staff-table-empty">{message}</span> : null}</div>
    </form>
  );
}

export function LeaveReviewDialog({ leave }: { leave: LeaveRequest }) {
  const refresh = useSoftRefresh();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");

  const decide = (decision: "approved" | "rejected") => startTransition(async () => {
    const formData = new FormData();
    formData.set("leave_id", leave.id);
    formData.set("decision", decision);
    formData.set("review_notes", notes);
    const result = await reviewLeaveAction(null, formData);
    if (result?.error) setError(result.error);
    else { setError(""); setOpen(false); refresh(); }
  });

  return (
    <>
      <button className="btn btn--secondary btn--compact" onClick={() => { setError(""); setNotes(leave.review_notes ?? ""); setOpen(true); }} type="button">Review</button>
      <WorkspaceDialog eyebrow="People · Leave" onClose={() => setOpen(false)} open={open} size="md" title={`Review ${LEAVE_TYPE_LABELS[leave.leave_type] ?? leave.leave_type} leave`}>
        <div className="workspace-stack">
          <dl className="workspace-detail-grid">
            <div><dt>Staff</dt><dd>{leave.staff_memberships?.profiles?.full_name ?? "—"}</dd></div>
            <div><dt>Dates</dt><dd>{leave.start_date} → {leave.end_date} ({leaveDays(leave.start_date, leave.end_date)} days)</dd></div>
            <div><dt>Type</dt><dd>{LEAVE_TYPE_LABELS[leave.leave_type] ?? leave.leave_type}</dd></div>
            {leave.reason ? <div style={{ gridColumn: "1 / -1" }}><dt>Reason</dt><dd>{leave.reason}</dd></div> : null}
          </dl>
          <label>Review notes<input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional note for the staff member" /></label>
          {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
          <div className="staff-form-actions">
            <button className="btn btn--compact" disabled={pending} onClick={() => decide("approved")} type="button">Approve</button>
            <button className="btn btn--secondary btn--compact" disabled={pending} onClick={() => decide("rejected")} type="button">Reject</button>
            <button className="btn btn--secondary btn--compact" onClick={() => setOpen(false)} type="button">Cancel</button>
          </div>
        </div>
      </WorkspaceDialog>
    </>
  );
}

export function LeaveCancelButton({ leaveId }: { leaveId: string }) {
  const refresh = useSoftRefresh();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  return (
    <span style={{ display: "inline-flex", gap: ".4rem", alignItems: "center" }}>
      <button className="btn btn--secondary btn--compact" disabled={pending} onClick={() => startTransition(async () => {
        const result = await cancelLeaveRequestAction(leaveId);
        setError(result?.error ?? "");
        if (!result?.error) refresh();
      })} type="button">{pending ? "Cancelling…" : "Cancel request"}</button>
      {error ? <span className="staff-table-empty">{error}</span> : null}
    </span>
  );
}
