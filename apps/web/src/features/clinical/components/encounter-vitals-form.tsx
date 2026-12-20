"use client";

import { useState, useTransition } from "react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { recordEncounterVitalsAction } from "@/server/actions/clinical.actions";

export function EncounterVitalsForm({ encounterId, queueId }: { encounterId: string; queueId: string }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="btn btn--secondary btn--compact" onClick={() => { setMessage(""); setOpen(true); }} type="button">Record vitals</button>
      <WorkspaceDialog
        open={open}
        onClose={() => setOpen(false)}
        eyebrow="Clinical observations"
        title="Record vitals"
        description="Capture the patient's current observations for this visit."
        size="lg"
      >
        <form
          action={(fd) => startTransition(async () => {
            fd.set("encounter_id", encounterId);
            fd.set("queue_id", queueId);
            const result = await recordEncounterVitalsAction(null, fd);
            if (result.error) { setMessage(result.error); return; }
            setMessage("");
            setOpen(false);
          })}
          className="workspace-form"
        >
          <div className="workspace-form__grid">
            <label>Temperature (°C)<input max="45" min="30" name="temperature_c" step="0.1" type="number" placeholder="36.8" /></label>
            <label>Pulse (bpm)<input max="250" min="20" name="pulse_bpm" type="number" placeholder="72" /></label>
            <label>Respiratory rate (/min)<input max="60" min="5" name="respiratory_rate" type="number" placeholder="18" /></label>
            <label>Systolic (mmHg)<input max="250" min="40" name="systolic_bp" type="number" placeholder="120" /></label>
            <label>Diastolic (mmHg)<input max="150" min="20" name="diastolic_bp" type="number" placeholder="80" /></label>
            <label>SpO₂ (%)<input max="100" min="50" name="oxygen_saturation" type="number" placeholder="98" /></label>
            <label>Weight (kg)<input max="300" min="1" name="weight_kg" step="0.1" type="number" /></label>
            <label>Height (cm)<input max="250" min="30" name="height_cm" type="number" /></label>
            <label>Pain score (0-10)<input max="10" min="0" name="pain_score" type="number" /></label>
            <label>Blood glucose (mmol/L)<input max="40" min="0.5" name="blood_glucose_mmol" step="0.1" type="number" /></label>
            <label>MUAC (cm)<input max="60" min="5" name="muac_cm" step="0.1" type="number" /></label>
            <label className="workspace-form__wide">Observation note<input name="notes" placeholder="Optional note" /></label>
          </div>
          {message ? <p className="staff-form-message staff-form-message--error" role="alert">{message}</p> : null}
          <div className="staff-form-actions">
            <button className="btn" disabled={pending} type="submit">{pending ? "Saving..." : "Save vitals"}</button>
            <button className="btn btn--secondary" disabled={pending} onClick={() => setOpen(false)} type="button">Cancel</button>
          </div>
        </form>
      </WorkspaceDialog>
    </>
  );
}
