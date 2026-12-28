"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { getEquipmentAction, logMaintenanceAction, updateEquipmentAction, updateEquipmentStatusAction } from "@/server/actions/equipment.actions";
import { EQUIPMENT_STATUS_LABELS, MAINTENANCE_TYPE_LABELS } from "@/features/equipment/equipment-shared";

type Maintenance = { id: string; maintenance_type: string; performed_at: string; description: string; cost: number | null; next_due_date: string | null; performed_by?: string | null };
type Equipment = {
  id: string; name: string; category: string | null; asset_tag: string | null; serial_number: string | null;
  purchase_date: string | null; warranty_expiry: string | null; status: string; notes: string | null; created_at: string;
  facilities?: { id?: string; name?: string } | null;
  departments?: { id?: string; name?: string } | null;
  created_by_profile?: { full_name?: string | null } | null;
  equipment_maintenance?: Maintenance[] | null;
};

type Facility = { id: string; name: string };
type Department = { id: string; name: string };

const STATUS_TONE: Record<string, string> = { in_service: "staff-status--success", under_maintenance: "staff-status--warning", out_of_service: "staff-status--danger", retired: "" };
const MAINT_TONE: Record<string, string> = { scheduled: "staff-status--info", repair: "staff-status--warning", calibration: "staff-status--info", inspection: "" };

export function EquipmentDetailDialog({ equipmentId, name, facilities, departments, canManage }: { equipmentId: string; name: string; facilities: Facility[]; departments: Department[]; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [item, setItem] = useState<Equipment | null>(null);
  const [mode, setMode] = useState<"view" | "edit" | "service">("view");
  const [pending, startTransition] = useTransition();

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getEquipmentAction(equipmentId);
      if ("error" in result) { setError(result.error ?? "We couldn't load this equipment."); setItem(null); }
      else setItem(result.equipment as Equipment);
    } catch {
      setError("We couldn't load this equipment.");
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

  const setStatus = (status: string) => {
    const fd = new FormData();
    fd.set("equipment_id", equipmentId);
    fd.set("status", status);
    run(() => updateEquipmentStatusAction(null, fd));
  };

  const maintenance = [...(item?.equipment_maintenance ?? [])].sort((a, b) => b.performed_at.localeCompare(a.performed_at));
  const warrantyExpired = item?.warranty_expiry ? new Date(item.warranty_expiry) < new Date(new Date().toDateString()) : false;
  const editable = canManage && item?.status !== "retired";

  return (
    <>
      <button className="workspace-link-trigger workspace-link-trigger--strong" onClick={openDialog} type="button">{name}</button>
      <WorkspaceDialog description={item ? `${item.category ?? "Asset"} · ${EQUIPMENT_STATUS_LABELS[item.status] ?? item.status}` : "Equipment details"} eyebrow="Operations · Assets" onClose={() => setOpen(false)} open={open} size="lg" title={item?.name ?? name}>
        {loading ? <p className="workspace-dialog__state" role="status">Loading equipment…</p> : null}
        {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
        {item && mode === "view" ? (
          <div className="workspace-stack">
            <div className="workspace-figures">
              <div><span>Status</span><strong>{EQUIPMENT_STATUS_LABELS[item.status] ?? item.status}</strong></div>
              <div><span>Location</span><strong>{[item.facilities?.name, item.departments?.name].filter(Boolean).join(" · ") || "—"}</strong></div>
              <div><span>Warranty</span><strong>{item.warranty_expiry ?? "—"}{warrantyExpired ? " (expired)" : ""}</strong></div>
            </div>
            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Details</h3>{canManage ? <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                {editable ? <button className="btn btn--secondary btn--compact" onClick={() => setMode("edit")} type="button">Edit</button> : null}
                {item.status !== "retired" ? <button className="btn btn--compact" onClick={() => setMode("service")} type="button">Log service</button> : null}
                {item.status === "in_service" ? <button className="btn btn--secondary btn--compact" onClick={() => setStatus("under_maintenance")} type="button">Send to maintenance</button> : null}
                {item.status === "under_maintenance" || item.status === "out_of_service" ? <button className="btn btn--secondary btn--compact" onClick={() => setStatus("in_service")} type="button">Back in service</button> : null}
                {item.status !== "retired" ? <button className="btn btn--secondary btn--compact" onClick={() => setStatus("retired")} type="button">Retire</button> : null}
              </div> : null}</div>
              <dl className="workspace-detail-grid">
                <div><dt>Category</dt><dd>{item.category ?? "—"}</dd></div>
                <div><dt>Asset tag</dt><dd>{item.asset_tag ?? "—"}</dd></div>
                <div><dt>Serial number</dt><dd>{item.serial_number ?? "—"}</dd></div>
                <div><dt>Purchase date</dt><dd>{item.purchase_date ?? "—"}</dd></div>
                <div><dt>Registered</dt><dd>{new Date(item.created_at).toLocaleDateString()}{item.created_by_profile?.full_name ? ` · ${item.created_by_profile.full_name}` : ""}</dd></div>
                {item.notes ? <div style={{ gridColumn: "1 / -1" }}><dt>Notes</dt><dd>{item.notes}</dd></div> : null}
              </dl>
            </section>
            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Maintenance history</h3><span className="staff-table-sub">{maintenance.length}</span></div>
              {maintenance.length === 0 ? <p className="staff-table-empty">No service records yet.</p> : (
                <div className="staff-table-wrap"><table className="staff-table">
                  <thead><tr><th>Date</th><th>Type</th><th>Work done</th><th>By</th><th className="staff-col-amount">Cost</th><th>Next due</th></tr></thead>
                  <tbody>
                    {maintenance.map((m) => (
                      <tr key={m.id}>
                        <td>{new Date(m.performed_at).toLocaleDateString()}</td>
                        <td><span className={`staff-status ${MAINT_TONE[m.maintenance_type] ?? ""}`}>{MAINTENANCE_TYPE_LABELS[m.maintenance_type] ?? m.maintenance_type}</span></td>
                        <td>{m.description}</td>
                        <td>{m.performed_by ?? "—"}</td>
                        <td className="staff-col-amount">{m.cost != null ? Number(m.cost).toLocaleString() : "—"}</td>
                        <td>{m.next_due_date ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              )}
            </section>
          </div>
        ) : null}

        {item && mode === "edit" ? (
          <form action={(fd) => { fd.set("equipment_id", item.id); run(() => updateEquipmentAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Edit equipment</p>
            <input name="name" defaultValue={item.name} placeholder="Equipment name" required />
            <input name="category" defaultValue={item.category ?? ""} placeholder="Category" />
            <input name="asset_tag" defaultValue={item.asset_tag ?? ""} placeholder="Asset tag" />
            <input name="serial_number" defaultValue={item.serial_number ?? ""} placeholder="Serial number" />
            <select name="facility_id" defaultValue={item.facilities?.id ?? ""}><option value="">Facility (optional)…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
            <select name="department_id" defaultValue={item.departments?.id ?? ""}><option value="">Department (optional)…</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <div style={{ display: "flex", gap: ".5rem" }}><input name="purchase_date" type="date" defaultValue={item.purchase_date ?? ""} /><input name="warranty_expiry" type="date" defaultValue={item.warranty_expiry ?? ""} /></div>
            <input name="notes" defaultValue={item.notes ?? ""} placeholder="Notes (optional)" />
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Save changes"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}

        {item && mode === "service" ? (
          <form action={(fd) => { fd.set("equipment_id", item.id); run(() => logMaintenanceAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Log maintenance</p>
            <select name="maintenance_type" required><option value="">Type…</option>{Object.entries(MAINTENANCE_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <input name="performed_by" placeholder="Performed by" />
            <input name="description" placeholder="Work done" required />
            <div style={{ display: "flex", gap: ".5rem" }}><input name="cost" type="number" step="0.01" min="0" placeholder="Cost" /><input name="next_due_date" type="date" /></div>
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Log service"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}
      </WorkspaceDialog>
    </>
  );
}
