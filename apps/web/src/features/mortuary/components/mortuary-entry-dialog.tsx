"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { getMortuaryEntryAction, releaseMortuaryEntryAction, transferMortuaryEntryAction, updateMortuaryEntryAction } from "@/server/actions/mortuary.actions";

type Entry = {
  id: string; deceased_name: string; age: string | null; sex: string | null;
  date_of_death: string; time_of_death: string | null; cause_of_death: string | null; notes: string | null;
  status: string; released_to: string | null; released_at: string | null;
  transferred_to: string | null; transferred_at: string | null;
  created_at: string;
  patients?: { id?: string; first_name?: string; last_name?: string; patient_number?: string } | null;
  facilities?: { id?: string; name?: string } | null;
  received_by?: { full_name?: string | null } | null;
  created_by_profile?: { full_name?: string | null } | null;
};

type Facility = { id: string; name: string };
type Patient = { id: string; first_name: string; last_name: string; patient_number: string };

const STATUS_LABELS: Record<string, string> = { in_mortuary: "In mortuary", released: "Released", transferred: "Transferred" };

function fmtDate(value?: string | null) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

export function MortuaryEntryDialog({ entryId, name, facilities, patients, canManage }: { entryId: string; name: string; facilities: Facility[]; patients: Patient[]; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [entry, setEntry] = useState<Entry | null>(null);
  const [mode, setMode] = useState<"view" | "edit" | "release" | "transfer">("view");
  const [pending, startTransition] = useTransition();

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getMortuaryEntryAction(entryId);
      if ("error" in result) { setError(result.error ?? "We couldn't load this entry."); setEntry(null); }
      else setEntry(result.entry as Entry);
    } catch {
      setError("We couldn't load this entry.");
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

  const editable = canManage && entry?.status === "in_mortuary";

  return (
    <>
      <button className="workspace-link-trigger workspace-link-trigger--strong" onClick={openDialog} type="button">{name}</button>
      <WorkspaceDialog description={entry ? `${STATUS_LABELS[entry.status] ?? entry.status} · ${entry.facilities?.name ?? "Facility"}` : "Register entry details"} eyebrow="Operations · Mortuary" onClose={() => setOpen(false)} open={open} size="lg" title={entry?.deceased_name ?? name}>
        {loading ? <p className="workspace-dialog__state" role="status">Loading entry…</p> : null}
        {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
        {entry && mode === "view" ? (
          <div className="workspace-stack">
            <div className="workspace-figures">
              <div><span>Status</span><strong>{STATUS_LABELS[entry.status] ?? entry.status}</strong></div>
              <div><span>Date of death</span><strong>{fmtDate(entry.date_of_death)}{entry.time_of_death ? ` · ${entry.time_of_death}` : ""}</strong></div>
              <div><span>Facility</span><strong>{entry.facilities?.name ?? "—"}</strong></div>
            </div>
            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Details</h3>{editable ? <div style={{ display: "flex", gap: ".5rem" }}><button className="btn btn--secondary btn--compact" onClick={() => setMode("edit")} type="button">Edit</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("transfer")} type="button">Transfer</button><button className="btn btn--compact" onClick={() => setMode("release")} type="button">Release</button></div> : null}</div>
              <dl className="workspace-detail-grid">
                <div><dt>Age / Sex</dt><dd>{[entry.age, entry.sex].filter(Boolean).join(" / ") || "—"}</dd></div>
                <div><dt>Patient</dt><dd>{entry.patients ? `${entry.patients.first_name} ${entry.patients.last_name} (${entry.patients.patient_number})` : "Not linked"}</dd></div>
                <div><dt>Cause of death</dt><dd>{entry.cause_of_death ?? "—"}</dd></div>
                <div><dt>Received by</dt><dd>{entry.received_by?.full_name ?? "—"}</dd></div>
                <div><dt>Registered</dt><dd>{fmtDate(entry.created_at)}{entry.created_by_profile?.full_name ? ` · ${entry.created_by_profile.full_name}` : ""}</dd></div>
                {entry.status !== "in_mortuary" ? <div><dt>{entry.status === "released" ? "Released to" : "Transferred to"}</dt><dd>{entry.status === "released" ? entry.released_to : entry.transferred_to} · {fmtDate(entry.status === "released" ? entry.released_at : entry.transferred_at)}</dd></div> : null}
                {entry.notes ? <div style={{ gridColumn: "1 / -1" }}><dt>Notes</dt><dd>{entry.notes}</dd></div> : null}
              </dl>
            </section>
          </div>
        ) : null}

        {entry && mode === "edit" ? (
          <form action={(fd) => { fd.set("entry_id", entry.id); run(() => updateMortuaryEntryAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Edit entry</p>
            <select name="facility_id" defaultValue={entry.facilities?.id ?? ""} required><option value="">Facility…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
            <select name="patient_id" defaultValue={entry.patients?.id ?? ""}><option value="">Link patient (optional)…</option>{patients.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} ({p.patient_number})</option>)}</select>
            <input name="deceased_name" defaultValue={entry.deceased_name} placeholder="Full name" required />
            <div style={{ display: "flex", gap: ".5rem" }}><input name="age" defaultValue={entry.age ?? ""} placeholder="Age" /><select name="sex" defaultValue={entry.sex ?? ""}><option value="">Sex…</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></div>
            <div style={{ display: "flex", gap: ".5rem" }}><input name="date_of_death" type="date" defaultValue={entry.date_of_death?.slice(0, 10)} required /><input name="time_of_death" type="time" defaultValue={entry.time_of_death ?? ""} /></div>
            <input name="cause_of_death" defaultValue={entry.cause_of_death ?? ""} placeholder="Cause of death" />
            <input name="notes" defaultValue={entry.notes ?? ""} placeholder="Notes (optional)" />
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Save changes"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}

        {entry && mode === "release" ? (
          <form action={(fd) => { fd.set("entry_id", entry.id); run(() => releaseMortuaryEntryAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Release remains</p>
            <input name="released_to" placeholder="Released to (family member / funeral home)" required />
            <p className="staff-table-sub" style={{ gridColumn: "1 / -1" }}>Release marks the register closed and captures the mortuary storage charge.</p>
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Releasing…" : "Confirm release"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}

        {entry && mode === "transfer" ? (
          <form action={(fd) => { fd.set("entry_id", entry.id); run(() => transferMortuaryEntryAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Transfer to facility</p>
            <input name="transferred_to" placeholder="Receiving facility / mortuary" required />
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Transferring…" : "Confirm transfer"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}
      </WorkspaceDialog>
    </>
  );
}
