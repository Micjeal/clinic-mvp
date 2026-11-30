import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { listPatients } from "@/server/services/patient-records.service";
import { AuthorizationError } from "@/server/errors";
import Link from "next/link";
import { Search, Users, ArrowRight } from "lucide-react";
import { SoftGetForm } from "@/components/forms/soft-get-form";

export const metadata = { title: "Patients" };

type PatientRow = {
  id: string;
  patient_number: string | null;
  first_name: string;
  last_name: string;
  phone: string | null;
  email: string | null;
  date_of_birth: string | null;
  sex: string | null;
};

function ageFromDob(dob: string | null): number | null {
  if (!dob) return null;
  const date = new Date(dob);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - date.getFullYear();
  const beforeBirthday = now.getMonth() < date.getMonth() || (now.getMonth() === date.getMonth() && now.getDate() < date.getDate());
  if (beforeBirthday) age -= 1;
  return age >= 0 ? age : null;
}

function initials(first: string, last: string) {
  return `${first?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase() || "P";
}

function sexLabel(sex: string | null) {
  if (!sex) return null;
  return sex.charAt(0).toUpperCase() + sex.slice(1);
}

export default async function PatientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  let patients;
  try {
    patients = (await listPatients(q)) as PatientRow[];
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const term = q?.trim() ?? "";

  return (
    <div className="staff-page">
      <StaffPageHeader eyebrow="Records" title="Patients" description="Search the patient register and open a full medical record." />
      <div className="patient-directory">
        <SoftGetForm className="patient-directory__search">
          <Search aria-hidden="true" size={17} />
          <input defaultValue={term} name="q" placeholder="Search name, patient number or phone…" />
          <button className="btn btn--compact" type="submit">Search</button>
        </SoftGetForm>
        <p className="patient-directory__count" role="status">
          <Users aria-hidden="true" size={14} />
          {patients.length === 0 ? "No patients found" : `${patients.length} patient${patients.length === 1 ? "" : "s"}${term ? ` matching “${term}”` : " on the register"}`}
        </p>
      </div>
      <section className="staff-panel patient-directory__panel">
        {patients.length === 0 ? (
          <div className="patient-directory__empty">
            <Users aria-hidden="true" size={30} />
            <h2>{term ? "No matches" : "No patients yet"}</h2>
            <p>{term ? "Try a different name, patient number or phone number." : "Patients appear here once they are registered or checked in."}</p>
            {term ? <Link className="btn btn--secondary" href="/staff/patients">Clear search</Link> : null}
          </div>
        ) : (
          <ul className="patient-directory__list">
            {patients.map((patient) => {
              const age = ageFromDob(patient.date_of_birth);
              return (
                <li key={patient.id}>
                  <Link className="patient-directory__row" href={`/staff/patients/${patient.id}`}>
                    <span className="patient-avatar" aria-hidden="true">{initials(patient.first_name, patient.last_name)}</span>
                    <span className="patient-directory__identity">
                      <strong>{patient.first_name} {patient.last_name}</strong>
                      <small>{patient.patient_number ?? "No number"}</small>
                    </span>
                    <span className="patient-directory__contact">
                      <span>{patient.phone ?? patient.email ?? "No contact"}</span>
                    </span>
                    <span className="patient-directory__meta">
                      <span>{patient.date_of_birth ? new Date(patient.date_of_birth).toLocaleDateString("en-UG", { day: "numeric", month: "short", year: "numeric" }) : "DOB —"}{age !== null ? ` · ${age}y` : ""}</span>
                      {sexLabel(patient.sex) ? <span className={`patient-directory__sex patient-directory__sex--${patient.sex}`}>{sexLabel(patient.sex)}</span> : null}
                    </span>
                    <ArrowRight aria-hidden="true" className="patient-directory__chevron" size={16} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
