"use client";

import { EquipmentDetailDialog } from "@/features/equipment/components/equipment-detail-dialog";
import { EquipmentRegisterDialog } from "@/features/equipment/components/equipment-register-dialog";
import { EQUIPMENT_STATUS_LABELS } from "@/features/equipment/equipment-shared";

type Equipment = { id: string; name: string; category: string | null; asset_tag: string | null; status: string; warranty_expiry?: string | null; facilities?: { name?: string } | null; departments?: { name?: string } | null; equipment_maintenance?: { performed_at: string; maintenance_type: string; next_due_date: string | null }[] };

const STATUS_TONE: Record<string, string> = { in_service: "staff-status--success", under_maintenance: "staff-status--warning", out_of_service: "staff-status--danger", retired: "" };

export function EquipmentWorkspace({ items, facilities, departments, canManage }: { items: Equipment[]; facilities: { id: string; name: string }[]; departments: { id: string; name: string }[]; canManage: boolean }) {
  const today = new Date().toISOString().slice(0, 10);
  return (
    <section className="staff-panel">
      <div className="staff-panel__header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".75rem", flexWrap: "wrap" }}>
        <div><h2>Equipment register</h2><p className="staff-table-sub">{items.length} {items.length === 1 ? "asset" : "assets"}</p></div>
        {canManage ? <EquipmentRegisterDialog facilities={facilities} departments={departments} /> : null}
      </div>
      <div className="staff-table-wrap"><table className="staff-table">
        <thead><tr><th>Name</th><th>Location</th><th>Asset tag</th><th>Status</th><th>Last service</th><th>Next due</th></tr></thead>
        <tbody>
          {items.length === 0 ? <tr><td colSpan={6} className="staff-table-empty">No equipment registered.</td></tr> : items.map((e) => {
            const maint = [...(e.equipment_maintenance ?? [])].sort((a, b) => b.performed_at.localeCompare(a.performed_at));
            const last = maint[0];
            const nextDue = maint.find((m) => m.next_due_date);
            const dueSoon = nextDue?.next_due_date && nextDue.next_due_date <= today ? true : !!(nextDue?.next_due_date && nextDue.next_due_date <= new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
            return (
              <tr key={e.id}>
                <td><EquipmentDetailDialog equipmentId={e.id} name={e.name} facilities={facilities} departments={departments} canManage={canManage} />{e.category ? <span className="staff-table-sub"> {e.category}</span> : null}</td>
                <td>{[e.facilities?.name, e.departments?.name].filter(Boolean).join(" · ") || "—"}</td>
                <td>{e.asset_tag ?? "—"}</td>
                <td><span className={`staff-status ${STATUS_TONE[e.status] ?? ""}`}>{EQUIPMENT_STATUS_LABELS[e.status] ?? e.status.replace("_", " ")}</span></td>
                <td>{last ? `${last.maintenance_type} · ${new Date(last.performed_at).toLocaleDateString()}` : "—"}</td>
                <td>{nextDue?.next_due_date ? <span className={dueSoon ? "staff-status staff-status--warning" : ""}>{nextDue.next_due_date}</span> : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </section>
  );
}
