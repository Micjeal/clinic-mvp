"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { createBloodUnitAction } from "@/server/actions/bloodbank.actions";
import { BLOOD_GROUPS, COMPONENT_LABELS } from "@/features/bloodbank/bloodbank-shared";

type Facility = { id: string; name: string };

export function BloodUnitRegisterDialog({ facilities }: { facilities: Facility[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  return (
    <>
      <button className="btn btn--compact" onClick={() => { setOpen(true); setError(""); }} type="button">Register unit</button>
      <WorkspaceDialog description="Add a blood unit to inventory." eyebrow="Clinical · Blood bank" onClose={() => setOpen(false)} open={open} title="Register blood unit">
        <form action={(fd) => startTransition(async () => {
          const result = await createBloodUnitAction(null, fd);
          if (result?.error) setError(result.error);
          else { setOpen(false); setError(""); router.refresh(); }
        })} className="staff-form-grid">
          {error ? <p className="workspace-message workspace-message--error" role="alert" style={{ gridColumn: "1 / -1" }}>{error}</p> : null}
          <input name="unit_number" placeholder="Unit number" required />
          <select name="blood_group" required defaultValue=""><option value="" disabled>Blood group…</option>{BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}</select>
          <select name="component" defaultValue="whole_blood">{Object.entries(COMPONENT_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <input name="volume_ml" type="number" min="0" step="0.1" placeholder="Volume (ml)" />
          <input name="donor_name" placeholder="Donor name" />
          <select name="facility_id" defaultValue=""><option value="">Facility (optional)…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <div style={{ display: "flex", gap: ".5rem" }}><input name="collection_date" type="date" /><input name="expiry_date" type="date" /></div>
          <input name="notes" placeholder="Notes (optional)" />
          <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Register unit"}</button><button className="btn btn--secondary btn--compact" onClick={() => setOpen(false)} type="button">Cancel</button></div>
        </form>
      </WorkspaceDialog>
    </>
  );
}
