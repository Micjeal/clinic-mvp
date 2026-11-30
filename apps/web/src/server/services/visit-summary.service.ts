import "server-only";
import { requirePatient } from "@/server/auth/require-patient";
import { createAdminClient } from "@/lib/supabase/admin";
import { clinicalNoteText } from "@/lib/clinical-note-text";

export type VisitSummary = {
  id: string;
  date: string;
  facilityName: string | null;
  departmentName: string | null;
  clinicianName: string | null;
  chiefComplaint: string | null;
  diagnoses: string[];
  medications: { name: string; detail: string | null; instructions: string | null }[];
  notes: { type: string; content: string }[];
};

export async function getPatientVisitSummaries(): Promise<VisitSummary[]> {
  const { patient } = await requirePatient();
  const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;

  const { data: encounters, error } = await admin
    .from("encounters")
    .select("id,started_at,ended_at,chief_complaint,departments(name),facilities(name),profiles!encounters_clinician_user_id_fkey(full_name)")
    .eq("patient_id", patient.id)
    .eq("organization_id", patient.organization_id)
    .eq("status", "completed")
    .order("ended_at", { ascending: false, nullsFirst: false })
    .limit(20);
  if (error) throw error;
  const rows = encounters ?? [];
  if (rows.length === 0) return [];

  const encounterIds = rows.map((row: { id: string }) => row.id);
  const [diagnosesRes, notesRes, prescriptionsRes] = await Promise.all([
    admin.from("diagnoses").select("encounter_id,diagnosis_name,diagnosis_type").eq("patient_id", patient.id).eq("organization_id", patient.organization_id).eq("patient_visible", true).in("encounter_id", encounterIds),
    admin.from("clinical_notes").select("encounter_id,note_type,content,subjective,objective,assessment,plan").eq("patient_id", patient.id).eq("organization_id", patient.organization_id).eq("patient_visible", true).in("encounter_id", encounterIds).order("created_at", { ascending: true }),
    admin.from("prescriptions").select("encounter_id,notes,prescription_items!inner(medication_name,dose,frequency,duration_days,instructions,status)").eq("patient_id", patient.id).eq("organization_id", patient.organization_id).neq("status", "cancelled").in("encounter_id", encounterIds),
  ]);

  const diagnosesByEncounter = new Map<string, string[]>();
  for (const d of diagnosesRes.data ?? []) {
    const list = diagnosesByEncounter.get(d.encounter_id) ?? [];
    list.push(d.diagnosis_name);
    diagnosesByEncounter.set(d.encounter_id, list);
  }

  const notesByEncounter = new Map<string, { type: string; content: string }[]>();
  for (const n of notesRes.data ?? []) {
    const text = clinicalNoteText(n);
    if (!text) continue;
    const list = notesByEncounter.get(n.encounter_id) ?? [];
    list.push({ type: n.note_type, content: text });
    notesByEncounter.set(n.encounter_id, list);
  }

  const medicationsByEncounter = new Map<string, { name: string; detail: string | null; instructions: string | null }[]>();
  for (const rx of prescriptionsRes.data ?? []) {
    const list = medicationsByEncounter.get(rx.encounter_id) ?? [];
    for (const item of rx.prescription_items ?? []) {
      if (item.status === "cancelled") continue;
      const detail = [item.dose, item.frequency, item.duration_days ? `${item.duration_days} day${item.duration_days === 1 ? "" : "s"}` : null].filter(Boolean).join(" · ") || null;
      list.push({ name: item.medication_name, detail, instructions: item.instructions });
    }
    if (rx.notes?.trim()) {
      const list2 = notesByEncounter.get(rx.encounter_id) ?? [];
      list2.push({ type: "prescription", content: rx.notes });
      notesByEncounter.set(rx.encounter_id, list2);
    }
    medicationsByEncounter.set(rx.encounter_id, list);
  }

  return rows.map((row: {
    id: string;
    started_at: string;
    ended_at: string | null;
    chief_complaint: string | null;
    departments: { name: string } | { name: string }[] | null;
    facilities: { name: string } | { name: string }[] | null;
    profiles: { full_name: string | null } | { full_name: string | null }[] | null;
  }) => {
    const dept = Array.isArray(row.departments) ? row.departments[0] : row.departments;
    const fac = Array.isArray(row.facilities) ? row.facilities[0] : row.facilities;
    const prof = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      id: row.id,
      date: row.ended_at ?? row.started_at,
      facilityName: fac?.name ?? null,
      departmentName: dept?.name ?? null,
      clinicianName: prof?.full_name ?? null,
      chiefComplaint: row.chief_complaint,
      diagnoses: diagnosesByEncounter.get(row.id) ?? [],
      medications: medicationsByEncounter.get(row.id) ?? [],
      notes: notesByEncounter.get(row.id) ?? [],
    };
  });
}
