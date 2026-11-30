import { CalendarCheck2, FileText, Pill, Stethoscope } from "lucide-react";
import { requirePatient } from "@/server/auth/require-patient";
import { getPatientVisitSummaries } from "@/server/services/visit-summary.service";
import { PatientPageHeader } from "@/features/patient/components/patient-content";
import { safePortalName } from "@/lib/public-content";

export const metadata = { title: "Visit summaries" };

const NOTE_LABELS: Record<string, string> = {
  discharge: "Discharge instructions",
  consultation: "Consultation notes",
  progress: "Visit notes",
  admission: "Admission notes",
  procedure: "Procedure notes",
  prescription: "Prescription notes",
  other: "Notes",
};

export default async function PortalVisitsPage() {
  const { patient } = await requirePatient();
  const visits = await getPatientVisitSummaries();
  const firstName = patient.first_name || "Patient";

  return (
    <div className="patient-portal-page">
      <PatientPageHeader
        eyebrow="My health"
        title="Visit summaries"
        description={`Hello ${firstName} — plain-language summaries of your completed visits, including diagnoses, medications and discharge instructions shared by your care team.`}
      />

      {visits.length === 0 ? (
        <div className="patient-empty-state">
          <CalendarCheck2 aria-hidden="true" />
          <div>
            <h3>No visit summaries yet</h3>
            <p>When your clinician completes a visit and shares details with you, a summary will appear here.</p>
          </div>
        </div>
      ) : (
        <div className="patient-visit-list">
          {visits.map((visit) => (
            <article key={visit.id} className="patient-visit-card">
              <header className="patient-visit-card__header">
                <div>
                  <p className="eyebrow">{new Date(visit.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}</p>
                  <h2>{safePortalName(visit.departmentName, "Clinic visit")}</h2>
                </div>
                <span className="patient-visit-card__facility">{safePortalName(visit.facilityName, "Care location")}</span>
              </header>
              <dl className="patient-visit-card__meta">
                {visit.clinicianName ? <div><dt>Seen by</dt><dd>{visit.clinicianName}</dd></div> : null}
                {visit.chiefComplaint ? <div><dt>Reason for visit</dt><dd>{visit.chiefComplaint}</dd></div> : null}
              </dl>
              {visit.diagnoses.length > 0 ? (
                <div className="patient-visit-card__block">
                  <h3><Stethoscope aria-hidden="true" /> Diagnoses</h3>
                  <ul>{visit.diagnoses.map((d, i) => <li key={i}>{d}</li>)}</ul>
                </div>
              ) : null}
              {visit.medications.length > 0 ? (
                <div className="patient-visit-card__block">
                  <h3><Pill aria-hidden="true" /> Medications</h3>
                  <ul>
                    {visit.medications.map((m, i) => (
                      <li key={i}>
                        <strong>{m.name}</strong>
                        {m.detail ? <span className="patient-sub"> · {m.detail}</span> : null}
                        {m.instructions ? <span className="patient-sub"> — {m.instructions}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {visit.notes.map((note, i) => (
                <div key={i} className="patient-visit-card__block patient-visit-card__block--note">
                  <h3><FileText aria-hidden="true" /> {NOTE_LABELS[note.type] ?? "Notes"}</h3>
                  <p>{note.content}</p>
                </div>
              ))}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
