"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { addPatientAllergyAction } from "@/server/actions/patient-staff.actions";

export function PatientAllergyForm({ patientId }: { patientId: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  return <>
    <button className="btn btn--secondary btn--compact" onClick={() => { setOpen(true); setError(""); }} type="button">
      <Plus aria-hidden="true" size={14} /> Add allergy
    </button>
    <WorkspaceDialog
      open={open}
      onClose={() => setOpen(false)}
      eyebrow="Patient safety"
      title="Add allergy"
      description="Record an allergy or reaction for this patient."
      size="md"
    >
      <form action={(formData) => startTransition(async () => {
        setError("");
        const result = await addPatientAllergyAction(null, formData);
        if (result.error) { setError(result.error); return; }
        setOpen(false);
      })} className="workspace-form">
        <input name="patient_id" type="hidden" value={patientId} />
        <div className="workspace-form__grid">
          <label><span>Allergen</span><input name="allergen" placeholder="e.g. Penicillin" required /></label>
          <label><span>Severity</span>
            <select name="severity" defaultValue="moderate">
              <option value="mild">Mild</option>
              <option value="moderate">Moderate</option>
              <option value="severe">Severe</option>
            </select>
          </label>
          <label className="workspace-form__wide"><span>Reaction</span><input name="reaction" placeholder="e.g. Rash, swelling, anaphylaxis" /></label>
          <label className="workspace-form__wide"><span>Notes</span><textarea name="notes" rows={3} placeholder="Optional notes" /></label>
        </div>
        {error ? <p className="staff-form-message staff-form-message--error" role="alert">{error}</p> : null}
        <div className="staff-form-actions">
          <button className="btn" disabled={pending} type="submit">{pending ? "Saving..." : "Save allergy"}</button>
          <button className="btn btn--secondary" disabled={pending} onClick={() => setOpen(false)} type="button">Cancel</button>
        </div>
      </form>
    </WorkspaceDialog>
  </>;
}
