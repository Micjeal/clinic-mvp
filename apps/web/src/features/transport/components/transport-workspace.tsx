"use client";

import { TransportRequestDialog } from "@/features/transport/components/transport-request-dialog";
import { TransportRegisterDialog } from "@/features/transport/components/transport-register-dialog";
import { TRANSPORT_STATUS_LABELS, TRANSPORT_TYPE_LABELS, TRANSPORT_PRIORITY_LABELS } from "@/features/transport/transport-shared";

type Request = { id: string; request_type: string; pickup_location: string; destination: string | null; scheduled_at: string | null; priority: string; vehicle: string | null; driver_name: string | null; status: string; patients?: { first_name?: string; last_name?: string; patient_number?: string } | null; facilities?: { name?: string } | null };

const STATUS_TONE: Record<string, string> = { requested: "staff-status--warning", assigned: "staff-status--info", en_route: "staff-status--info", completed: "staff-status--success", cancelled: "staff-status--danger" };
const PRIORITY_TONE: Record<string, string> = { routine: "", urgent: "staff-status--warning", emergency: "staff-status--danger" };

export function TransportWorkspace({ requests, facilities, patients, canManage }: { requests: Request[]; facilities: { id: string; name: string }[]; patients: { id: string; first_name: string; last_name: string; patient_number: string }[]; canManage: boolean }) {
  return (
    <section className="staff-panel">
      <div className="staff-panel__header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".75rem", flexWrap: "wrap" }}>
        <div><h2>Transport requests</h2><p className="staff-table-sub">{requests.length} {requests.length === 1 ? "request" : "requests"}</p></div>
        {canManage ? <TransportRegisterDialog facilities={facilities} patients={patients} /> : null}
      </div>
      <div className="staff-table-wrap"><table className="staff-table">
        <thead><tr><th>Type</th><th>Patient / route</th><th>When</th><th>Priority</th><th>Status</th></tr></thead>
        <tbody>
          {requests.length === 0 ? <tr><td colSpan={5} className="staff-table-empty">No transport requests.</td></tr> : requests.map((r) => {
            const p = r.patients;
            return (
              <tr key={r.id}>
                <td>{TRANSPORT_TYPE_LABELS[r.request_type] ?? r.request_type}</td>
                <td><TransportRequestDialog requestId={r.id} label={p ? `${p.first_name} ${p.last_name}` : `${r.pickup_location}${r.destination ? ` → ${r.destination}` : ""}`} facilities={facilities} patients={patients} canManage={canManage} />{r.vehicle ? <span className="staff-table-sub"> {r.vehicle}</span> : null}{r.driver_name ? <span className="staff-table-sub"> · {r.driver_name}</span> : null}</td>
                <td>{r.scheduled_at ? new Date(r.scheduled_at).toLocaleString() : "—"}</td>
                <td><span className={`staff-status ${PRIORITY_TONE[r.priority] ?? ""}`}>{TRANSPORT_PRIORITY_LABELS[r.priority] ?? r.priority}</span></td>
                <td><span className={`staff-status ${STATUS_TONE[r.status] ?? ""}`}>{TRANSPORT_STATUS_LABELS[r.status] ?? r.status.replace("_", " ")}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </section>
  );
}
