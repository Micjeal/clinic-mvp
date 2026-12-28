"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { createMortuaryEntryAction } from "@/server/actions/mortuary.actions";

type Facility = { id: string; name: string };
type Patient = { id: string; first_name: string; last_name: string; patient_number: string };

export function MortuaryRegisterDialog({ facilities, patients, triggerClassName }: { facilities: Facility[]; patients: Patient[]; triggerClassName?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const submit = (formData: FormData) => startTransition(async () => {
    const result = await createMortuaryEntryAction(null, formData);
    if (result?.error) setError(result.error);
    else { setError(""); setOpen(false); router.refresh(); }
  });

  return (
    <>
      <button className={triggerClassName ?? "btn btn--primary"} onClick={() => { setError(""); setOpen(true); }} type="button"><Plus aria-hidden="true" />Register deceased</button>
      <WorkspaceDialog eyebrow="Operations · Mortuary" onClose={() => setOpen(false)} open={open} size="lg" title="Register deceased">
        <form action={submit} className="staff-form-grid">
          <select name="facility_id" required><option value="">Facility…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <select name="patient_id"><option value="">Link patient (optional)…</option>{patients.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} ({p.patient_number})</option>)}</select>
          <input name="deceased_name" placeholder="Full name" required />
          <div style={{ display: "flex", gap: ".5rem" }}><input name="age" placeholder="Age" /><select name="sex" defaultValue=""><option value="">Sex…</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></div>
          <div style={{ display: "flex", gap: ".5rem" }}><input name="date_of_death" type="date" required /><input name="time_of_death" type="time" /></div>
          <input name="cause_of_death" placeholder="Cause of death" />
          <input name="notes" placeholder="Notes (optional)" />
          {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
          <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Register"}</button><button className="btn btn--secondary btn--compact" onClick={() => setOpen(false)} type="button">Cancel</button></div>
        </form>
      </WorkspaceDialog>
    </>
  );
}
