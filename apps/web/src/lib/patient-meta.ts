export type PatientMetaSource = {
  date_of_birth?: string | null;
  sex?: string | null;
} | null | undefined;

export function patientAge(dob: string | null | undefined): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const beforeBirthday = now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
  if (beforeBirthday) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

const SEX_LABELS: Record<string, string> = { female: "F", male: "M", other: "Other" };

/** Short identity line for worklists, e.g. "34y · F". Returns "" when nothing is known. */
export function patientMeta(patient: PatientMetaSource): string {
  if (!patient) return "";
  const parts: string[] = [];
  const age = patientAge(patient.date_of_birth);
  if (age != null) parts.push(`${age}y`);
  const sex = patient.sex ? (SEX_LABELS[patient.sex.toLowerCase()] ?? patient.sex) : null;
  if (sex) parts.push(sex);
  return parts.join(" · ");
}
