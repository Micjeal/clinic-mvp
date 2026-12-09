"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Pencil, X } from "lucide-react";
import { updateStaffPatientAction } from "@/server/actions/patient-staff.actions";

type Patient = {
  id: string;
  first_name: string;
  middle_name?: string | null;
  last_name: string;
  phone?: string | null;
  email?: string | null;
  date_of_birth?: string | null;
  sex?: string | null;
  national_id?: string | null;
  blood_group?: string | null;
  address_line?: string | null;
  city?: string | null;
  district?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  emergency_contact_relationship?: string | null;
  secondary_contact_name?: string | null;
  secondary_contact_phone?: string | null;
  secondary_contact_relationship?: string | null;
  marital_status?: string | null;
  religion?: string | null;
  occupation?: string | null;
  preferred_language?: string | null;
};

const field = (label: string, name: string, value: string | null | undefined, opts: { type?: string; wide?: boolean; placeholder?: string } = {}) => (
  <label className={opts.wide ? "staff-form-grid__wide" : undefined} key={name}>
    {label}
    <input defaultValue={value ?? ""} name={name} placeholder={opts.placeholder} type={opts.type ?? "text"} />
  </label>
);

export function PatientEditForm({ patient, canEdit }: { patient: Patient; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  if (!canEdit) return null;

  return <>
    <button className="btn btn--secondary btn--compact" onClick={() => { setOpen((v) => !v); setSaved(false); setError(""); }} type="button">
      {open ? <X aria-hidden="true" size={14} /> : <Pencil aria-hidden="true" size={14} />}{open ? "Close" : "Edit details"}
    </button>
    {open ? <div className="patient-edit-panel">
      <form action={(formData) => startTransition(async () => {
        setError("");
        const result = await updateStaffPatientAction(null, formData);
        if (result.error) { setError(result.error); return; }
        setSaved(true);
      })} className="staff-editor-sections">
        <input name="patient_id" type="hidden" value={patient.id} />
        <section className="staff-editor-section">
          <p className="eyebrow">Identity</p>
          <h2>Edit patient details</h2>
          <div className="staff-form-grid">
            {field("First name", "first_name", patient.first_name)}
            {field("Middle name", "middle_name", patient.middle_name)}
            {field("Last name", "last_name", patient.last_name)}
            {field("Date of birth", "date_of_birth", patient.date_of_birth?.slice(0, 10), { type: "date" })}
            <label>Sex
              <select defaultValue={patient.sex ?? ""} name="sex">
                <option value="">Not recorded</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="intersex">Intersex</option>
                <option value="unknown">Unknown</option>
              </select>
            </label>
            {field("National ID", "national_id", patient.national_id)}
            {field("Blood group", "blood_group", patient.blood_group, { placeholder: "e.g. O+" })}
          </div>
        </section>
        <section className="staff-editor-section">
          <p className="eyebrow">Contact</p>
          <h2>Reach the patient</h2>
          <div className="staff-form-grid">
            {field("Phone", "phone", patient.phone, { type: "tel" })}
            {field("Email", "email", patient.email, { type: "email" })}
            {field("Address", "address_line", patient.address_line, { wide: true })}
            {field("City", "city", patient.city)}
            {field("District", "district", patient.district)}
            {field("Preferred language", "preferred_language", patient.preferred_language)}
          </div>
        </section>
        <section className="staff-editor-section">
          <p className="eyebrow">Demographics</p>
          <h2>Background</h2>
          <div className="staff-form-grid">
            {field("Marital status", "marital_status", patient.marital_status)}
            {field("Religion", "religion", patient.religion)}
            {field("Occupation", "occupation", patient.occupation)}
          </div>
        </section>
        <section className="staff-editor-section">
          <p className="eyebrow">Emergency contacts</p>
          <h2>Next of kin</h2>
          <div className="staff-form-grid">
            {field("Contact name", "emergency_contact_name", patient.emergency_contact_name)}
            {field("Relationship", "emergency_contact_relationship", patient.emergency_contact_relationship)}
            {field("Phone", "emergency_contact_phone", patient.emergency_contact_phone, { type: "tel" })}
            {field("Secondary name", "secondary_contact_name", patient.secondary_contact_name)}
            {field("Secondary relationship", "secondary_contact_relationship", patient.secondary_contact_relationship)}
            {field("Secondary phone", "secondary_contact_phone", patient.secondary_contact_phone, { type: "tel" })}
          </div>
        </section>
        {error ? <p className="staff-form-message staff-form-message--error" role="alert">{error}</p> : null}
        {saved ? <p className="staff-form-message staff-form-message--success" role="status"><CheckCircle2 aria-hidden="true" size={14} /> Patient record updated.</p> : null}
        <div className="staff-form-actions">
          <button className="btn" disabled={pending} type="submit">{pending ? "Saving…" : "Save changes"}</button>
          <button className="btn btn--secondary" onClick={() => setOpen(false)} type="button">Cancel</button>
        </div>
      </form>
    </div> : null}
  </>;
}
