"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { createEquipmentAction } from "@/server/actions/equipment.actions";

type Facility = { id: string; name: string };
type Department = { id: string; name: string };

export function EquipmentRegisterDialog({ facilities, departments, triggerClassName }: { facilities: Facility[]; departments: Department[]; triggerClassName?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const submit = (formData: FormData) => startTransition(async () => {
    const result = await createEquipmentAction(null, formData);
    if (result?.error) setError(result.error);
    else { setError(""); setOpen(false); router.refresh(); }
  });

  return (
    <>
      <button className={triggerClassName ?? "btn btn--primary"} onClick={() => { setError(""); setOpen(true); }} type="button"><Plus aria-hidden="true" />Register equipment</button>
      <WorkspaceDialog eyebrow="Operations · Assets" onClose={() => setOpen(false)} open={open} size="lg" title="Register equipment">
        <form action={submit} className="staff-form-grid">
          <input name="name" placeholder="Equipment name (e.g. X-ray machine)" required />
          <input name="category" placeholder="Category (e.g. Imaging)" />
          <input name="asset_tag" placeholder="Asset tag" />
          <input name="serial_number" placeholder="Serial number" />
          <select name="facility_id"><option value="">Facility (optional)…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <select name="department_id"><option value="">Department (optional)…</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          <div style={{ display: "flex", gap: ".5rem" }}><input name="purchase_date" type="date" /><input name="warranty_expiry" type="date" /></div>
          <input name="notes" placeholder="Notes (optional)" />
          {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
          <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Register"}</button><button className="btn btn--secondary btn--compact" onClick={() => setOpen(false)} type="button">Cancel</button></div>
        </form>
      </WorkspaceDialog>
    </>
  );
}
