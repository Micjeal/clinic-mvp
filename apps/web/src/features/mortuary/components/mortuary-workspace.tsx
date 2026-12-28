"use client";

import { MortuaryEntryDialog } from "@/features/mortuary/components/mortuary-entry-dialog";
import { MortuaryRegisterDialog } from "@/features/mortuary/components/mortuary-register-dialog";

type Entry = { id: string; deceased_name: string; date_of_death: string; time_of_death: string | null; cause_of_death: string | null; status: string; released_to: string | null; released_at: string | null; transferred_to: string | null; transferred_at: string | null; patients?: { first_name?: string; last_name?: string; patient_number?: string } | null; facilities?: { name?: string } | null };

const STATUS_TONE: Record<string, string> = { in_mortuary: "staff-status--warning", released: "", transferred: "staff-status--info" };
const STATUS_LABELS: Record<string, string> = { in_mortuary: "In mortuary", released: "Released", transferred: "Transferred" };

export function MortuaryWorkspace({ entries, facilities, patients, canManage }: { entries: Entry[]; facilities: { id: string; name: string }[]; patients: { id: string; first_name: string; last_name: string; patient_number: string }[]; canManage: boolean }) {
  return (
    <div>
      <section className="staff-panel">
        <div className="staff-panel__header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".75rem", flexWrap: "wrap" }}>
          <div><h2>Mortuary register</h2><p className="staff-table-sub">{entries.length} {entries.length === 1 ? "entry" : "entries"}</p></div>
          {canManage ? <MortuaryRegisterDialog facilities={facilities} patients={patients} /> : null}
        </div>
        <div className="staff-table-wrap"><table className="staff-table">
          <thead><tr><th>Name</th><th>Facility</th><th>DOD</th><th>Cause</th><th>Status</th><th>Outcome</th></tr></thead>
          <tbody>
            {entries.length === 0 ? <tr><td colSpan={6} className="staff-table-empty">No entries match.</td></tr> : entries.map((e) => (
              <tr key={e.id}>
                <td><MortuaryEntryDialog entryId={e.id} name={e.deceased_name} facilities={facilities} patients={patients} canManage={canManage} />{e.patients ? <span className="staff-table-sub"> {e.patients.first_name} {e.patients.last_name}</span> : null}</td>
                <td>{e.facilities?.name ?? "—"}</td>
                <td>{new Date(e.date_of_death).toLocaleDateString()}{e.time_of_death ? ` ${e.time_of_death}` : ""}</td>
                <td>{e.cause_of_death ?? "—"}</td>
                <td><span className={`staff-status ${STATUS_TONE[e.status] ?? ""}`}>{STATUS_LABELS[e.status] ?? e.status.replace("_", " ")}</span></td>
                <td>{e.status === "released" ? `→ ${e.released_to ?? ""}` : e.status === "transferred" ? `→ ${e.transferred_to ?? ""}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </div>
  );
}
