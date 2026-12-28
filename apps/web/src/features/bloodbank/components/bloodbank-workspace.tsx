"use client";

import { BloodUnitDetailDialog } from "@/features/bloodbank/components/blood-unit-detail-dialog";
import { COMPONENT_LABELS, UNIT_STATUS_LABELS, UNIT_STATUS_TONE, daysUntil } from "@/features/bloodbank/bloodbank-shared";

type Unit = { id: string; unit_number: string; blood_group: string; component: string; status: string; expiry_date: string | null; facilities?: { name?: string } | null };
type Transfusion = {
  id: string; transfused_at: string; reaction_notes: string | null; vital_before: Record<string, number> | null; vital_after: Record<string, number> | null;
  patients?: { first_name?: string; last_name?: string; patient_number?: string } | null;
  blood_units?: { unit_number?: string; blood_group?: string } | null;
};

function vitalsLabel(v: Record<string, number> | null | undefined) {
  if (!v) return "—";
  const parts: string[] = [];
  if (v.temperature_c != null) parts.push(`${v.temperature_c}°C`);
  if (v.heart_rate != null) parts.push(`${v.heart_rate} bpm`);
  return parts.join(" · ") || "—";
}

export function BloodBankWorkspace({ units, transfusions, facilities, patients, canManage }: { units: Unit[]; transfusions: Transfusion[]; facilities: { id: string; name: string }[]; patients: { id: string; first_name: string; last_name: string; patient_number: string }[]; canManage: boolean }) {
  return (
    <>
      <section className="staff-panel">
        <div className="staff-panel__header"><h2>Blood units</h2><span className="staff-table-sub">{units.filter((u) => u.status === "available").length} available / {units.length} total</span></div>
        <div className="staff-table-wrap"><table className="staff-table">
          <thead><tr><th>Unit</th><th>Group</th><th>Component</th><th>Facility</th><th>Expiry</th><th>Status</th></tr></thead>
          <tbody>
            {units.length === 0 ? <tr><td colSpan={6} className="staff-table-empty">No units registered.</td></tr> : units.map((u) => {
              const days = daysUntil(u.expiry_date);
              const expiring = days != null && days >= 0 && days <= 14 && (u.status === "available" || u.status === "reserved");
              return (
                <tr key={u.id}>
                  <td><BloodUnitDetailDialog unitId={u.id} unitNumber={u.unit_number} facilities={facilities} patients={patients} canManage={canManage} /></td>
                  <td>{u.blood_group}</td>
                  <td>{COMPONENT_LABELS[u.component] ?? u.component.replace("_", " ")}</td>
                  <td>{u.facilities?.name ?? "—"}</td>
                  <td>{u.expiry_date ?? "—"}{expiring ? <span className="staff-table-sub"> (in {days}d)</span> : null}</td>
                  <td><span className={`staff-status ${UNIT_STATUS_TONE[u.status] ?? ""}`}>{UNIT_STATUS_LABELS[u.status] ?? u.status}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </section>

      <section className="staff-panel">
        <div className="staff-panel__header"><h2>Transfusion log</h2><span className="staff-table-sub">{transfusions.length}</span></div>
        <div className="staff-table-wrap"><table className="staff-table">
          <thead><tr><th>When</th><th>Patient</th><th>Unit</th><th>Group</th><th>Pre vitals</th><th>Post vitals</th><th>Notes</th></tr></thead>
          <tbody>
            {transfusions.length === 0 ? <tr><td colSpan={7} className="staff-table-empty">No transfusions recorded.</td></tr> : transfusions.map((t) => {
              const p = t.patients;
              return <tr key={t.id}><td>{new Date(t.transfused_at).toLocaleString()}</td><td>{p ? `${p.first_name} ${p.last_name}` : "—"}</td><td>{t.blood_units?.unit_number ?? "—"}</td><td>{t.blood_units?.blood_group ?? "—"}</td><td>{vitalsLabel(t.vital_before)}</td><td>{vitalsLabel(t.vital_after)}</td><td>{t.reaction_notes ?? "—"}</td></tr>;
            })}
          </tbody>
        </table></div>
      </section>
    </>
  );
}
