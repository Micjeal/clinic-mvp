"use client";

import { useState } from "react";
import { PrintButton } from "@/features/billing/components/print-button";

type DocType = "referral" | "discharge";

type Props = {
  type: DocType;
  today: string;
  patientName: string;
  patientNumber: string | null;
  dob: string | null;
  sex: string | null;
  phone: string | null;
  backHref: string;
  defaults: {
    to?: string;
    reason?: string;
    clinicalSummary?: string;
    instructions?: string;
    admission?: string;
    diagnoses?: string;
    course?: string;
    medications?: string;
    followUp?: string;
    clinician?: string;
  };
};

function Field({ label, value, onChange, rows = 4 }: { label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <label className="print-editor__field">
      <span>{label}</span>
      <textarea onChange={(e) => onChange(e.target.value)} rows={rows} value={value} />
    </label>
  );
}

function InputField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <label className="print-editor__field">
      <span>{label}</span>
      <input onChange={(e) => onChange(e.target.value)} placeholder={placeholder} value={value} />
    </label>
  );
}

export function ClinicalDocumentEditor({ type, today, patientName, patientNumber, dob, sex, phone, backHref, defaults }: Props) {
  const [to, setTo] = useState(defaults.to ?? "[Specialist / Facility name]\n[Address]\nDear Colleague,");
  const [reason, setReason] = useState(defaults.reason ?? "");
  const [clinicalSummary, setClinicalSummary] = useState(defaults.clinicalSummary ?? "");
  const [instructions, setInstructions] = useState(defaults.instructions ?? "Please review this patient and advise on further management. Relevant records are available on request.");
  const [admission, setAdmission] = useState(defaults.admission ?? "");
  const [diagnoses, setDiagnoses] = useState(defaults.diagnoses ?? "");
  const [course, setCourse] = useState(defaults.course ?? "");
  const [medications, setMedications] = useState(defaults.medications ?? "");
  const [followUp, setFollowUp] = useState(defaults.followUp ?? "Return to clinic if symptoms worsen or new concerns arise.");
  const [clinician, setClinician] = useState(defaults.clinician ?? "");
  const [date, setDate] = useState(today);

  return (
    <div className="print-editor">
      <div className="print-editor__controls no-print" data-print-hide="true">
        <div className="print-editor__controls-left">
          <a className="btn btn--secondary btn--compact" href={backHref}>Back to record</a>
          <p className="print-editor__hint">Edit the fields below, then print. Only the document will be printed.</p>
        </div>
        <PrintButton label={type === "referral" ? "Print referral" : "Print summary"} />
      </div>

      <div className="print-editor__layout">
        <section className="print-editor__form no-print" data-print-hide="true">
          <div className="print-editor__form-head">
            <p className="eyebrow">Editable document</p>
            <h2>{type === "referral" ? "Referral letter" : "Discharge summary"}</h2>
            <p>Update the content before printing.</p>
          </div>
          <div className="print-editor__grid">
            <InputField label="Date" value={date} onChange={setDate} />
            <InputField label="Clinician name" value={clinician} onChange={setClinician} placeholder="Dr. Name" />
            {type === "referral" ? (
              <>
                <Field label="To" value={to} onChange={setTo} rows={3} />
                <Field label="Reason for referral" value={reason} onChange={setReason} rows={4} />
                <Field label="Clinical summary" value={clinicalSummary} onChange={setClinicalSummary} rows={8} />
                <Field label="Instructions / request" value={instructions} onChange={setInstructions} rows={4} />
              </>
            ) : (
              <>
                <Field label="Admission details" value={admission} onChange={setAdmission} rows={4} />
                <Field label="Diagnoses" value={diagnoses} onChange={setDiagnoses} rows={4} />
                <Field label="Course in hospital / clinical notes" value={course} onChange={setCourse} rows={8} />
                <Field label="Discharge medications" value={medications} onChange={setMedications} rows={5} />
                <Field label="Follow-up instructions" value={followUp} onChange={setFollowUp} rows={4} />
              </>
            )}
          </div>
        </section>

        <article className="print-area print-document" data-print-area="clinical-document">
          <header className="print-document__header">
            <div>
              <p className="print-document__eyebrow">Clinical document</p>
              <h1>{type === "referral" ? "Referral Letter" : "Discharge Summary"}</h1>
              <p className="print-document__date">Date: {date}</p>
            </div>
            <div className="print-document__patient">
              <p><strong>Patient:</strong> {patientName}</p>
              <p><strong>Patient No:</strong> {patientNumber || "—"}</p>
              <p><strong>DOB:</strong> {dob || "—"} <span>·</span> <strong>Sex:</strong> {sex || "—"}</p>
              {phone ? <p><strong>Phone:</strong> {phone}</p> : null}
            </div>
          </header>

          {type === "referral" ? (
            <div className="print-document__body">
              <section className="print-document__section">
                <h2>To</h2>
                <p className="print-document__text">{to}</p>
              </section>
              <section className="print-document__section">
                <h2>Reason for referral</h2>
                <p className="print-document__text">{reason || "—"}</p>
              </section>
              <section className="print-document__section">
                <h2>Clinical summary</h2>
                <p className="print-document__text">{clinicalSummary || "No clinical summary recorded."}</p>
              </section>
              <section className="print-document__section">
                <h2>Request</h2>
                <p className="print-document__text">{instructions || "—"}</p>
              </section>
            </div>
          ) : (
            <div className="print-document__body">
              <section className="print-document__section">
                <h2>Admission details</h2>
                <p className="print-document__text">{admission || "No admission on record."}</p>
              </section>
              <section className="print-document__section">
                <h2>Diagnoses</h2>
                <p className="print-document__text">{diagnoses || "No diagnoses recorded."}</p>
              </section>
              <section className="print-document__section">
                <h2>Course in hospital / clinical notes</h2>
                <p className="print-document__text">{course || "No clinical notes recorded."}</p>
              </section>
              <section className="print-document__section">
                <h2>Discharge medications</h2>
                <p className="print-document__text">{medications || "No medications recorded."}</p>
              </section>
              <section className="print-document__section">
                <h2>Follow-up instructions</h2>
                <p className="print-document__text">{followUp || "—"}</p>
              </section>
            </div>
          )}

          <footer className="print-document__sign">
            <div>
              <p className="print-document__line" />
              <p>{clinician || "Referring clinician"}</p>
            </div>
            <div>
              <p className="print-document__line" />
              <p>Signature / Date</p>
            </div>
          </footer>
        </article>
      </div>
    </div>
  );
}
