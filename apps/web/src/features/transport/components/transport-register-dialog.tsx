"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { createTransportRequestAction } from "@/server/actions/transport.actions";
import { TRANSPORT_TYPE_LABELS, TRANSPORT_PRIORITY_LABELS } from "@/features/transport/transport-shared";

type Facility = { id: string; name: string };
type Patient = { id: string; first_name: string; last_name: string; patient_number: string };

export function TransportRegisterDialog({ facilities, patients, triggerClassName }: { facilities: Facility[]; patients: Patient[]; triggerClassName?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const submit = (formData: FormData) => startTransition(async () => {
    const result = await createTransportRequestAction(null, formData);
    if (result?.error) setError(result.error);
    else { setError(""); setOpen(false); router.refresh(); }
  });

  return (
    <>
      <button className={triggerClassName ?? "btn btn--primary"} onClick={() => { setError(""); setOpen(true); }} type="button"><Plus aria-hidden="true" />New request</button>
      <WorkspaceDialog eyebrow="Operations · Transport" onClose={() => setOpen(false)} open={open} size="lg" title="New transport request">
        <form action={submit} className="staff-form-grid">
          <select name="request_type" required><option value="">Request type…</option>{Object.entries(TRANSPORT_TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select name="patient_id"><option value="">Patient (optional)…</option>{patients.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name} ({p.patient_number})</option>)}</select>
          <select name="facility_id"><option value="">Facility (optional)…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <select name="priority" defaultValue="routine"><option value="routine">Routine</option><option value="urgent">Urgent</option><option value="emergency">Emergency</option></select>
          <input name="pickup_location" placeholder="Pickup location" required />
          <input name="destination" placeholder="Destination" />
          <div style={{ display: "flex", gap: ".5rem" }}><input name="scheduled_at" type="datetime-local" /><input name="vehicle" placeholder="Vehicle" /></div>
          <input name="driver_name" placeholder="Driver (optional)" />
          <input name="notes" placeholder="Notes (optional)" />
          {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
          <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Create request"}</button><button className="btn btn--secondary btn--compact" onClick={() => setOpen(false)} type="button">Cancel</button></div>
        </form>
      </WorkspaceDialog>
    </>
  );
}
