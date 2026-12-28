"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { getBloodUnitAction, updateBloodUnitAction, updateBloodUnitStatusAction, recordTransfusionAction } from "@/server/actions/bloodbank.actions";
import { BLOOD_GROUPS, COMPONENT_LABELS, UNIT_STATUS_LABELS, daysUntil } from "@/features/bloodbank/bloodbank-shared";

type Transfusion = {
  id: string; transfused_at: string; reaction_notes: string | null; vital_before: Record<string, number> | null; vital_after: Record<string, number> | null;
  patients?: { first_name?: string; last_name?: string; patient_number?: string } | null;
  transfused_by_profile?: { full_name?: string | null } | null;
};
type Unit = {
  id: string; unit_number: string; blood_group: string; component: string; volume_ml: number | null; status: string;
  donor_name: string | null; collection_date: string | null; expiry_date: string | null; notes: string | null; created_at: string;
  facilities?: { id?: string; name?: string } | null;
  created_by_profile?: { full_name?: string | null } | null;
  transfusions?: Transfusion[] | null;
};
type Facility = { id: string; name: string };
type Patient = { id: string; first_name: string; last_name: string; patient_number: string };

function vitalsLabel(v: Record<string, number> | null | undefined) {
  if (!v) return "—";
  const parts: string[] = [];
  if (v.temperature_c != null) parts.push(`${v.temperature_c}°C`);
  if (v.heart_rate != null) parts.push(`${v.heart_rate} bpm`);
  return parts.join(" · ") || "—";
}

export function BloodUnitDetailDialog({ unitId, unitNumber, facilities, patients, canManage }: { unitId: string; unitNumber: string; facilities: Facility[]; patients: Patient[]; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [unit, setUnit] = useState<Unit | null>(null);
  const [mode, setMode] = useState<"view" | "edit" | "transfuse">("view");
  const [pending, startTransition] = useTransition();

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getBloodUnitAction(unitId);
      if ("error" in result) { setError(result.error ?? "We couldn't load this unit."); setUnit(null); }
      else setUnit(result.unit as Unit);
    } catch {
      setError("We couldn't load this unit.");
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
    fd.set("unit_id", unitId);
    fd.set("status", status);
    run(() => updateBloodUnitStatusAction(null, fd));
  };

  const transfusions = unit?.transfusions ?? [];
  const expiryDays = daysUntil(unit?.expiry_date);
  const expired = expiryDays != null && expiryDays < 0 && (unit?.status === "available" || unit?.status === "reserved");
  const editable = canManage && (unit?.status === "available" || unit?.status === "reserved");

  return (
    <>
      <button className="workspace-link-trigger workspace-link-trigger--strong" onClick={openDialog} type="button">{unitNumber}</button>
      <WorkspaceDialog description={unit ? `${unit.blood_group} · ${COMPONENT_LABELS[unit.component] ?? unit.component} · ${UNIT_STATUS_LABELS[unit.status] ?? unit.status}` : "Blood unit details"} eyebrow="Clinical · Blood bank" onClose={() => setOpen(false)} open={open} size="lg" title={unit?.unit_number ?? unitNumber}>
        {loading ? <p className="workspace-dialog__state" role="status">Loading unit…</p> : null}
        {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
        {expired ? <p className="workspace-message workspace-message--error" role="alert">This unit is past its expiry date — discard it.</p> : null}
        {unit && mode === "view" ? (
          <div className="workspace-stack">
            <div className="workspace-figures">
              <div><span>Status</span><strong>{UNIT_STATUS_LABELS[unit.status] ?? unit.status}</strong></div>
              <div><span>Blood group</span><strong>{unit.blood_group}</strong></div>
              <div><span>Expiry</span><strong>{unit.expiry_date ?? "—"}{expiryDays != null && expiryDays >= 0 ? ` (${expiryDays}d)` : ""}</strong></div>
            </div>
            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Unit details</h3>{canManage ? <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                {editable ? <button className="btn btn--secondary btn--compact" onClick={() => setMode("edit")} type="button">Edit</button> : null}
                {unit.status === "available" ? <button className="btn btn--compact" onClick={() => setMode("transfuse")} type="button">Record transfusion</button> : null}
                {unit.status === "available" ? <button className="btn btn--secondary btn--compact" onClick={() => setStatus("reserved")} type="button">Reserve</button> : null}
                {unit.status === "reserved" ? <button className="btn btn--secondary btn--compact" onClick={() => setStatus("available")} type="button">Release</button> : null}
                {unit.status === "available" || unit.status === "reserved" ? <button className="btn btn--secondary btn--compact" onClick={() => setStatus("expired")} type="button">Mark expired</button> : null}
                {unit.status !== "issued" && unit.status !== "discarded" ? <button className="btn btn--secondary btn--compact" onClick={() => setStatus("discarded")} type="button">Discard</button> : null}
              </div> : null}</div>
              <dl className="workspace-detail-grid">
                <div><dt>Component</dt><dd>{COMPONENT_LABELS[unit.component] ?? unit.component}</dd></div>
                <div><dt>Volume</dt><dd>{unit.volume_ml != null ? `${unit.volume_ml} ml` : "—"}</dd></div>
                <div><dt>Donor</dt><dd>{unit.donor_name ?? "—"}</dd></div>
                <div><dt>Facility</dt><dd>{unit.facilities?.name ?? "—"}</dd></div>
                <div><dt>Collected</dt><dd>{unit.collection_date ?? "—"}</dd></div>
                <div><dt>Registered</dt><dd>{new Date(unit.created_at).toLocaleDateString()}{unit.created_by_profile?.full_name ? ` · ${unit.created_by_profile.full_name}` : ""}</dd></div>
                {unit.notes ? <div style={{ gridColumn: "1 / -1" }}><dt>Notes</dt><dd>{unit.notes}</dd></div> : null}
              </dl>
            </section>
            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Transfusion history</h3><span className="staff-table-sub">{transfusions.length}</span></div>
              {transfusions.length === 0 ? <p className="staff-table-empty">No transfusions recorded for this unit.</p> : (
                <div className="staff-table-wrap"><table className="staff-table">
                  <thead><tr><th>When</th><th>Patient</th><th>Pre vitals</th><th>Post vitals</th><th>By</th><th>Notes</th></tr></thead>
                  <tbody>
                    {transfusions.map((t) => {
                      const p = t.patients;
                      return <tr key={t.id}>
                        <td>{new Date(t.transfused_at).toLocaleString()}</td>
                        <td>{p ? `${p.first_name} ${p.last_name} (${p.patient_number})` : "—"}</td>
                        <td>{vitalsLabel(t.vital_before)}</td>
                        <td>{vitalsLabel(t.vital_after)}</td>
                        <td>{t.transfused_by_profile?.full_name ?? "—"}</td>
                        <td>{t.reaction_notes ?? "—"}</td>
                      </tr>;
                    })}
                  </tbody>
                </table></div>
              )}
            </section>
          </div>
        ) : null}

        {unit && mode === "edit" ? (
          <form action={(fd) => { fd.set("unit_id", unit.id); run(() => updateBloodUnitAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Edit blood unit</p>
            <input name="unit_number" defaultValue={unit.unit_number} placeholder="Unit number" required />
            <select name="blood_group" required defaultValue={unit.blood_group}>{BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}</select>
            <select name="component" defaultValue={unit.component}>{Object.entries(COMPONENT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <input name="volume_ml" type="number" min="0" step="0.1" defaultValue={unit.volume_ml ?? ""} placeholder="Volume (ml)" />
            <input name="donor_name" defaultValue={unit.donor_name ?? ""} placeholder="Donor name" />
            <select name="facility_id" defaultValue={unit.facilities?.id ?? ""}><option value="">Facility (optional)…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
            <div style={{ display: "flex", gap: ".5rem" }}><input name="collection_date" type="date" defaultValue={unit.collection_date ?? ""} /><input name="expiry_date" type="date" defaultValue={unit.expiry_date ?? ""} /></div>
            <input name="notes" defaultValue={unit.notes ?? ""} placeholder="Notes (optional)" />
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Save changes"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}

        {unit && mode === "transfuse" ? (
          <form action={(fd) => { fd.set("blood_unit_id", unit.id); run(() => recordTransfusionAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Record transfusion — {unit.unit_number} ({unit.blood_group})</p>
            <select name="patient_id" required defaultValue=""><option value="" disabled>Patient…</option>{patients.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} ({p.patient_number})</option>)}</select>
            <div style={{ display: "flex", gap: ".5rem" }}><input name="temp_before" type="number" step="0.1" min="30" max="45" placeholder="Temp before (°C)" /><input name="hr_before" type="number" min="0" max="250" placeholder="HR before" /></div>
            <div style={{ display: "flex", gap: ".5rem" }}><input name="temp_after" type="number" step="0.1" min="30" max="45" placeholder="Temp after (°C)" /><input name="hr_after" type="number" min="0" max="250" placeholder="HR after" /></div>
            <input name="reaction_notes" placeholder="Reaction notes (optional)" />
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Recording…" : "Record transfusion"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}
      </WorkspaceDialog>
    </>
  );
}
