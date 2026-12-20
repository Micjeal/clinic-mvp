"use client";

import { useState, useTransition } from "react";
import { addClinicalNoteAction, addDiagnosisAction } from "@/server/actions/clinical.actions";
import { useSoftRefresh } from "@/lib/use-soft-refresh";

export function DiagnosisForm({ encounterId, patientId }: { encounterId: string; patientId: string }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const refresh = useSoftRefresh();
  return (
    <form action={(formData) => startTransition(async () => {
      const result = await addDiagnosisAction(null, formData);
      setMessage(result.error ?? "Diagnosis added.");
      if (!result.error) refresh();
    })} className="clinic-form clinic-form--diagnosis">
      <input name="encounter_id" type="hidden" value={encounterId} />
      <input name="patient_id" type="hidden" value={patientId} />
      <div className="clinic-form__section-head">
        <p className="eyebrow">Add diagnosis</p>
        <p>Record the working or confirmed diagnosis for this encounter.</p>
      </div>
      <div className="clinic-form__grid">
        <label className="clinic-field clinic-field--wide">
          <span>Diagnosis</span>
          <input name="diagnosis_name" placeholder="e.g. Acute malaria" required />
        </label>
        <label className="clinic-field">
          <span>Type</span>
          <select name="diagnosis_type" defaultValue="working">
            <option value="working">Working</option>
            <option value="confirmed">Confirmed</option>
            <option value="differential">Differential</option>
            <option value="historical">Historical</option>
          </select>
        </label>
        <label className="clinic-field">
          <span>Code system</span>
          <input name="code_system" placeholder="e.g. ICD-10" />
        </label>
        <label className="clinic-field">
          <span>Code</span>
          <input name="diagnosis_code" placeholder="e.g. B54" />
        </label>
        <label className="clinic-field clinic-field--wide">
          <span>Clinical notes</span>
          <input name="notes" placeholder="Optional context for this diagnosis" />
        </label>
      </div>
      <div className="clinic-form__footer">
        <label className="clinic-check">
          <input defaultChecked name="patient_visible" type="checkbox" value="true" />
          <span>Visible to patient</span>
        </label>
        <div className="clinic-form__footer-actions">
          {message ? <span className={message === "Diagnosis added." ? "clinic-form__message is-success" : "clinic-form__message is-error"} role="status">{message}</span> : null}
          <button className="btn" disabled={pending} type="submit">{pending ? "Saving..." : "Add diagnosis"}</button>
        </div>
      </div>
    </form>
  );
}

export function ClinicalNoteForm({ encounterId, patientId }: { encounterId: string; patientId: string }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const refresh = useSoftRefresh();
  return (
    <form action={(formData) => startTransition(async () => {
      const result = await addClinicalNoteAction(null, formData);
      setMessage(result.error ?? "Note saved.");
      if (!result.error) refresh();
    })} className="clinic-form clinic-form--note">
      <input name="encounter_id" type="hidden" value={encounterId} />
      <input name="patient_id" type="hidden" value={patientId} />
      <div className="clinic-form__section-head clinic-form__section-head--row">
        <div>
          <p className="eyebrow">New clinical note</p>
          <p>Document the visit using a clear SOAP-style plan.</p>
        </div>
        <label className="clinic-field clinic-field--inline">
          <span>Note type</span>
          <select name="note_type" defaultValue="progress">
            <option value="progress">Progress</option>
            <option value="admission">Admission</option>
            <option value="discharge">Discharge</option>
            <option value="procedure">Procedure</option>
            <option value="consultation">Consultation</option>
            <option value="other">Other</option>
          </select>
        </label>
      </div>

      <div className="clinic-soap-grid">
        <label className="clinic-field clinic-soap-card">
          <span className="clinic-soap-card__label"><strong>S</strong> Subjective</span>
          <textarea name="subjective" placeholder="Patient's reported symptoms and history" rows={4} />
        </label>
        <label className="clinic-field clinic-soap-card">
          <span className="clinic-soap-card__label"><strong>O</strong> Objective</span>
          <textarea name="objective" placeholder="Examination findings, vitals, test results" rows={4} />
        </label>
        <label className="clinic-field clinic-soap-card">
          <span className="clinic-soap-card__label"><strong>A</strong> Assessment</span>
          <textarea name="assessment" placeholder="Clinical impression and diagnosis" rows={4} />
        </label>
        <label className="clinic-field clinic-soap-card">
          <span className="clinic-soap-card__label"><strong>P</strong> Plan</span>
          <textarea name="plan" placeholder="Treatment plan, medications, follow-up" rows={4} />
        </label>
      </div>

      <label className="clinic-field">
        <span>Additional notes <small>(optional)</small></span>
        <textarea name="content" placeholder="Anything not covered above" rows={3} />
      </label>

      <div className="clinic-form__footer">
        <label className="clinic-check">
          <input name="patient_visible" type="checkbox" value="true" />
          <span>Visible to patient</span>
        </label>
        <div className="clinic-form__footer-actions">
          {message ? <span className={message === "Note saved." ? "clinic-form__message is-success" : "clinic-form__message is-error"} role="status">{message}</span> : null}
          <button className="btn" disabled={pending} type="submit">{pending ? "Saving..." : "Save note"}</button>
        </div>
      </div>
    </form>
  );
}
