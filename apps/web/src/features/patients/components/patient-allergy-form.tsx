"use client";

import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { addPatientAllergyAction } from "@/server/actions/patient-staff.actions";

export function PatientAllergyForm({ patientId }: { patientId: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  return <>
    <button className="btn btn--secondary btn--compact" onClick={() => { setOpen((v) => !v); setSaved(false); setError(""); }} type="button">
      <Plus aria-hidden="true" size={14} />{open ? "Close" : "Add allergy"}
    </button>
    {open ? <form action={(formData) => startTransition(async () => {
      setError("");
      const result = await addPatientAllergyAction(null, formData);
      if (result.error) { setError(result.error); return; }
      setSaved(true);
      setOpen(false);
    })} className="patient-allergy-form">
      <input name="patient_id" type="hidden" value={patientId} />
      <div className="staff-form-grid">
        <label>Allergen<input name="allergen" required /></label>
        <label>Severity
          <select name="severity" defaultValue="moderate">
            <option value="mild">Mild</option>
            <option value="moderate">Moderate</option>
            <option value="severe">Severe</option>
          </select>
        </label>
        <label className="staff-form-grid__wide">Reaction<input name="reaction" placeholder="e.g. rash, anaphylaxis" /></label>
        <label className="staff-form-grid__wide">Notes<textarea name="notes" rows={2} /></label>
      </div>
      {error ? <p className="staff-form-message staff-form-message--error" role="alert">{error}</p> : null}
      {saved ? <p className="staff-form-message staff-form-message--success" role="status">Allergy recorded.</p> : null}
      <div className="staff-form-actions">
        <button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Save allergy"}</button>
        <button className="btn btn--secondary btn--compact" onClick={() => setOpen(false)} type="button">Cancel</button>
      </div>
    </form> : null}
  </>;
}
