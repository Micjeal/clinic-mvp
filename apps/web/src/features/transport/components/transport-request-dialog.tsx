"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { getTransportRequestAction, updateTransportRequestAction, updateTransportRequestDetailsAction } from "@/server/actions/transport.actions";
import { TRANSPORT_STATUS_LABELS, TRANSPORT_TYPE_LABELS, TRANSPORT_PRIORITY_LABELS } from "@/features/transport/transport-shared";

type TransportRequest = {
  id: string; request_type: string; pickup_location: string; destination: string | null;
  scheduled_at: string | null; priority: string; vehicle: string | null; driver_name: string | null;
  status: string; notes: string | null; created_at: string;
  patients?: { id?: string; first_name?: string; last_name?: string; patient_number?: string } | null;
  facilities?: { id?: string; name?: string } | null;
  created_by_profile?: { full_name?: string | null } | null;
};

type Facility = { id: string; name: string };
type Patient = { id: string; first_name: string; last_name: string; patient_number: string };

const STATUS_TONE: Record<string, string> = { requested: "staff-status--warning", assigned: "staff-status--info", en_route: "staff-status--info", completed: "staff-status--success", cancelled: "staff-status--danger" };
const PRIORITY_TONE: Record<string, string> = { routine: "", urgent: "staff-status--warning", emergency: "staff-status--danger" };

function toLocalInput(value?: string | null) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function TransportRequestDialog({ requestId, label, facilities, patients, canManage }: { requestId: string; label: string; facilities: Facility[]; patients: Patient[]; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [req, setReq] = useState<TransportRequest | null>(null);
  const [mode, setMode] = useState<"view" | "edit" | "assign" | "depart" | "complete" | "cancel">("view");
  const [pending, startTransition] = useTransition();

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getTransportRequestAction(requestId);
      if ("error" in result) { setError(result.error ?? "We couldn't load this request."); setReq(null); }
      else setReq(result.request as TransportRequest);
    } catch {
      setError("We couldn't load this request.");
    } finally {
      setLoading(false);
    }
  };

  const openDialog = () => { setOpen(true); setMode("view"); setError(""); void load(); };

  const run = (fn: () => Promise<{ error?: string; success?: boolean } | undefined>) => startTransition(async () => {
    const result = await fn();
    if (result?.error) setError(result.error);
    else { setError(""); setMode("view"); await load(); router.refresh(); }
  });

  const setStatus = (status: string, extra?: (fd: FormData) => void) => {
    const fd = new FormData();
    fd.set("request_id", requestId);
    fd.set("status", status);
    extra?.(fd);
    run(() => updateTransportRequestAction(null, fd));
  };

  const editable = canManage && (req?.status === "requested" || req?.status === "assigned");
  const active = req && req.status !== "completed" && req.status !== "cancelled";

  return (
    <>
      <button className="workspace-link-trigger workspace-link-trigger--strong" onClick={openDialog} type="button">{label}</button>
      <WorkspaceDialog description={req ? `${TRANSPORT_TYPE_LABELS[req.request_type] ?? req.request_type} · ${TRANSPORT_STATUS_LABELS[req.status] ?? req.status}` : "Transport request"} eyebrow="Operations · Transport" onClose={() => setOpen(false)} open={open} size="lg" title={req ? `${TRANSPORT_TYPE_LABELS[req.request_type] ?? "Transport"} — ${req.pickup_location}` : label}>
        {loading ? <p className="workspace-dialog__state" role="status">Loading request…</p> : null}
        {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
        {req && mode === "view" ? (
          <div className="workspace-stack">
            <div className="workspace-figures">
              <div><span>Status</span><strong>{TRANSPORT_STATUS_LABELS[req.status] ?? req.status}</strong></div>
              <div><span>Priority</span><strong>{TRANSPORT_PRIORITY_LABELS[req.priority] ?? req.priority}</strong></div>
              <div><span>Scheduled</span><strong>{req.scheduled_at ? new Date(req.scheduled_at).toLocaleString() : "Unscheduled"}</strong></div>
            </div>
            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Request</h3>{canManage && active ? <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                {req.status === "requested" ? <button className="btn btn--compact" onClick={() => setMode("assign")} type="button">Assign vehicle</button> : null}
                {req.status === "assigned" ? <button className="btn btn--compact" onClick={() => setMode("depart")} type="button">Depart</button> : null}
                {req.status === "en_route" ? <button className="btn btn--compact" onClick={() => setMode("complete")} type="button">Mark completed</button> : null}
                {editable ? <button className="btn btn--secondary btn--compact" onClick={() => setMode("edit")} type="button">Edit</button> : null}
                {req.status !== "cancelled" ? <button className="btn btn--secondary btn--compact" onClick={() => setMode("cancel")} type="button">Cancel</button> : null}
              </div> : null}</div>
              <dl className="workspace-detail-grid">
                <div><dt>Type</dt><dd>{TRANSPORT_TYPE_LABELS[req.request_type] ?? req.request_type}</dd></div>
                <div><dt>Patient</dt><dd>{req.patients ? `${req.patients.first_name} ${req.patients.last_name} (${req.patients.patient_number})` : "Not linked"}</dd></div>
                <div><dt>Pickup</dt><dd>{req.pickup_location}</dd></div>
                <div><dt>Destination</dt><dd>{req.destination ?? "—"}</dd></div>
                <div><dt>Facility</dt><dd>{req.facilities?.name ?? "—"}</dd></div>
                <div><dt>Vehicle</dt><dd>{req.vehicle ?? "—"}</dd></div>
                <div><dt>Driver</dt><dd>{req.driver_name ?? "—"}</dd></div>
                <div><dt>Created</dt><dd>{new Date(req.created_at).toLocaleString()}{req.created_by_profile?.full_name ? ` · ${req.created_by_profile.full_name}` : ""}</dd></div>
                {req.notes ? <div style={{ gridColumn: "1 / -1" }}><dt>Notes</dt><dd>{req.notes}</dd></div> : null}
              </dl>
            </section>
          </div>
        ) : null}

        {req && mode === "edit" ? (
          <form action={(fd) => { fd.set("request_id", req.id); run(() => updateTransportRequestDetailsAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Edit request</p>
            <select name="request_type" defaultValue={req.request_type} required><option value="">Request type…</option>{Object.entries(TRANSPORT_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <select name="patient_id" defaultValue={req.patients?.id ?? ""}><option value="">Patient (optional)…</option>{patients.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} ({p.patient_number})</option>)}</select>
            <select name="facility_id" defaultValue={req.facilities?.id ?? ""}><option value="">Facility (optional)…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
            <select name="priority" defaultValue={req.priority}><option value="routine">Routine</option><option value="urgent">Urgent</option><option value="emergency">Emergency</option></select>
            <input name="pickup_location" defaultValue={req.pickup_location} placeholder="Pickup location" required />
            <input name="destination" defaultValue={req.destination ?? ""} placeholder="Destination" />
            <div style={{ display: "flex", gap: ".5rem" }}><input name="scheduled_at" type="datetime-local" defaultValue={toLocalInput(req.scheduled_at)} /><input name="vehicle" defaultValue={req.vehicle ?? ""} placeholder="Vehicle" /></div>
            <input name="driver_name" defaultValue={req.driver_name ?? ""} placeholder="Driver" />
            <input name="notes" defaultValue={req.notes ?? ""} placeholder="Notes (optional)" />
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Save changes"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}

        {req && mode === "assign" ? (
          <form action={(fd) => { fd.set("request_id", req.id); fd.set("status", "assigned"); run(() => updateTransportRequestAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Assign transport</p>
            <input name="vehicle" defaultValue={req.vehicle ?? ""} placeholder="Vehicle (e.g. Ambulance 1)" />
            <input name="driver_name" defaultValue={req.driver_name ?? ""} placeholder="Driver name" />
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Assigning…" : "Assign & dispatch"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}

        {req && mode === "depart" ? (
          <div className="workspace-stack">
            <p>Mark this transport as <strong>en route</strong>?</p>
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} onClick={() => setStatus("en_route")} type="button">{pending ? "Updating…" : "Depart now"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </div>
        ) : null}

        {req && mode === "complete" ? (
          <div className="workspace-stack">
            <p>Mark this transport as <strong>completed</strong>? This captures the transport charge.</p>
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} onClick={() => setStatus("completed")} type="button">{pending ? "Updating…" : "Mark completed"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </div>
        ) : null}

        {req && mode === "cancel" ? (
          <div className="workspace-stack">
            <p>Cancel this transport request?</p>
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} onClick={() => setStatus("cancelled")} type="button">{pending ? "Cancelling…" : "Cancel request"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Back</button></div>
          </div>
        ) : null}
      </WorkspaceDialog>
    </>
  );
}
