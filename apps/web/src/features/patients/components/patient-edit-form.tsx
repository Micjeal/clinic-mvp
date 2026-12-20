"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Pencil } from "lucide-react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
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

function Field({ label, name, value, type = "text", placeholder, wide = false }: { label: string; name: string; value?: string | null; type?: string; placeholder?: string; wide?: boolean }) {
  return <label className={wide ? "workspace-form__wide" : undefined}>
    <span>{label}</span>
    <input defaultValue={value ?? ""} name={name} placeholder={placeholder} type={type} />
  </label>;
}

export function PatientEditForm({ patient, canEdit }: { patient: Patient; canEdit: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  if (!canEdit) return null;

  return <>
    <button className="btn btn--secondary btn--compact" onClick={() => { setOpen(true); setSaved(false); setError(""); }} type="button">
      <Pencil aria-hidden="true" size={14} /> Edit details
    </button>
    <WorkspaceDialog
      open={open}
      onClose={() => setOpen(false)}
      eyebrow="Patient record"
      title="Edit patient details"
      description="Update identity, contact, and emergency information."
      size="lg"
    >
      <form action={(formData) => startTransition(async () => {
        setError("");
        const result = await updateStaffPatientAction(null, formData);
        if (result.error) { setError(result.error); return; }
        setSaved(true);
        setOpen(false);
      })} className="workspace-form">
        <input name="patient_id" type="hidden" value={patient.id} />

        <section className="workspace-form__section">
          <div className="workspace-form__section-head"><p className="eyebrow">Identity</p><h3>Personal details</h3></div>
          <div className="workspace-form__grid">
            <Field label="First name" name="first_name" value={patient.first_name} />
            <Field label="Middle name" name="middle_name" value={patient.middle_name} />
            <Field label="Last name" name="last_name" value={patient.last_name} />
            <Field label="Date of birth" name="date_of_birth" value={patient.date_of_birth?.slice(0, 10)} type="date" />
            <label><span>Sex</span>
              <select defaultValue={patient.sex ?? ""} name="sex">
                <option value="">Not recorded</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="intersex">Intersex</option>
                <option value="unknown">Unknown</option>
              </select>
            </label>
            <Field label="National ID" name="national_id" value={patient.national_id} />
            <Field label="Blood group" name="blood_group" value={patient.blood_group} placeholder="e.g. O+" />
          </div>
        </section>

        <section className="workspace-form__section">
          <div className="workspace-form__section-head"><p className="eyebrow">Contact</p><h3>Contact information</h3></div>
          <div className="workspace-form__grid">
            <Field label="Phone" name="phone" value={patient.phone} type="tel" />
            <Field label="Email" name="email" value={patient.email} type="email" />
            <Field label="Address" name="address_line" value={patient.address_line} wide />
            <Field label="City" name="city" value={patient.city} />
            <Field label="District" name="district" value={patient.district} />
            <Field label="Preferred language" name="preferred_language" value={patient.preferred_language} />
          </div>
        </section>

        <section className="workspace-form__section">
          <div className="workspace-form__section-head"><p className="eyebrow">Background</p><h3>Demographics</h3></div>
          <div className="workspace-form__grid">
            <Field label="Marital status" name="marital_status" value={patient.marital_status} />
            <Field label="Religion" name="religion" value={patient.religion} />
            <Field label="Occupation" name="occupation" value={patient.occupation} />
          </div>
        </section>

        <section className="workspace-form__section">
          <div className="workspace-form__section-head"><p className="eyebrow">Emergency contacts</p><h3>Next of kin</h3></div>
          <div className="workspace-form__grid">
            <Field label="Contact name" name="emergency_contact_name" value={patient.emergency_contact_name} />
            <Field label="Relationship" name="emergency_contact_relationship" value={patient.emergency_contact_relationship} />
            <Field label="Phone" name="emergency_contact_phone" value={patient.emergency_contact_phone} type="tel" />
            <Field label="Secondary name" name="secondary_contact_name" value={patient.secondary_contact_name} />
            <Field label="Secondary relationship" name="secondary_contact_relationship" value={patient.secondary_contact_relationship} />
            <Field label="Secondary phone" name="secondary_contact_phone" value={patient.secondary_contact_phone} type="tel" />
          </div>
        </section>

        {error ? <p className="staff-form-message staff-form-message--error" role="alert">{error}</p> : null}
        {saved ? <p className="staff-form-message staff-form-message--success" role="status"><CheckCircle2 aria-hidden="true" size={14} /> Patient record updated.</p> : null}
        <div className="staff-form-actions">
          <button className="btn" disabled={pending} type="submit">{pending ? "Saving..." : "Save changes"}</button>
          <button className="btn btn--secondary" disabled={pending} onClick={() => setOpen(false)} type="button">Cancel</button>
        </div>
      </form>
    </WorkspaceDialog>
  </>;
}
