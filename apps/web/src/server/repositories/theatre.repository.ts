import "server-only";
import { createClient } from "@/lib/supabase/server";

const untyped = async () => (await createClient()) as unknown as import("@supabase/supabase-js").SupabaseClient;

const SESSION_SELECT = "*,facilities!theatre_sessions_facility_id_fkey(id,name),surgeries(id,procedure_name,status,patient_id,scheduled_at)";
const SURGERY_SELECT = "*,patients!surgeries_patient_id_fkey(id,first_name,last_name,patient_number),theatre_sessions!surgeries_theatre_session_id_fkey(id,theatre_name,session_date,status),facilities!surgeries_facility_id_fkey(id,name),surgeon:profiles!surgeries_surgeon_user_id_fkey(full_name),anaesthetist:profiles!surgeries_anaesthetist_user_id_fkey(full_name)";

export async function listSessions(organizationId: string) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("theatre_sessions").select(SESSION_SELECT).eq("organization_id", organizationId).order("session_date", { ascending: false }).limit(100);
  if (error) throw error;
  return data ?? [];
}

export async function getSession(id: string, organizationId: string) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("theatre_sessions").select(`${SESSION_SELECT},created_by_profile:profiles!theatre_sessions_created_by_fkey(full_name)`).eq("id", id).eq("organization_id", organizationId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { data: surgeries, error: sError } = await supabase
    .from("surgeries")
    .select("id,procedure_name,procedure_code,status,scheduled_at,patient_id,patients!surgeries_patient_id_fkey(id,first_name,last_name,patient_number)")
    .eq("theatre_session_id", id).eq("organization_id", organizationId).order("scheduled_at");
  if (sError) throw sError;
  return { ...data, session_surgeries: surgeries ?? [] };
}

export async function updateSession(id: string, organizationId: string, patch: Record<string, unknown>) {
  const supabase = await untyped();
  const { error } = await supabase.from("theatre_sessions").update(patch).eq("id", id).eq("organization_id", organizationId);
  if (error) throw error;
}

export async function listSurgeries(organizationId: string) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("surgeries").select(SURGERY_SELECT).eq("organization_id", organizationId).order("scheduled_at", { ascending: false }).limit(200);
  if (error) throw error;
  return data ?? [];
}

export async function getSurgery(id: string, organizationId: string) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("surgeries").select(`${SURGERY_SELECT},created_by_profile:profiles!surgeries_created_by_fkey(full_name)`).eq("id", id).eq("organization_id", organizationId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function listSurgicalTeam(organizationId: string) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("staff_memberships").select("user_id,profiles!staff_memberships_user_id_fkey(full_name)").eq("organization_id", organizationId).eq("is_active", true).order("created_at");
  if (error) throw error;
  return (data ?? []).map((m) => {
    const prof = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    return { user_id: m.user_id as string, full_name: (prof as { full_name?: string } | null)?.full_name ?? "Staff member" };
  });
}

export async function createSession(input: { organizationId: string; facilityId: string; theatreName: string; sessionDate: string; startTime: string | null; endTime: string | null }) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("theatre_sessions").insert({
    organization_id: input.organizationId, facility_id: input.facilityId, theatre_name: input.theatreName,
    session_date: input.sessionDate, start_time: input.startTime, end_time: input.endTime,
  }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function createSurgery(input: { organizationId: string; facilityId: string; patientId: string; encounterId: string | null; theatreSessionId: string | null; procedureName: string; procedureCode: string | null; surgeonUserId: string | null; anaesthetistUserId: string | null; scheduledAt: string | null; createdBy: string }) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("surgeries").insert({
    organization_id: input.organizationId, facility_id: input.facilityId, patient_id: input.patientId,
    encounter_id: input.encounterId, theatre_session_id: input.theatreSessionId,
    procedure_name: input.procedureName, procedure_code: input.procedureCode,
    surgeon_user_id: input.surgeonUserId, anaesthetist_user_id: input.anaesthetistUserId,
    scheduled_at: input.scheduledAt, created_by: input.createdBy,
  }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function updateSurgery(id: string, organizationId: string, patch: Record<string, unknown>) {
  const supabase = await untyped();
  const { error } = await supabase.from("surgeries").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).eq("organization_id", organizationId);
  if (error) throw error;
}

export async function listPatientsForSurgery(organizationId: string) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("patients").select("id,first_name,last_name,patient_number").eq("organization_id", organizationId).eq("is_active", true).order("last_name").limit(500);
  if (error) throw error;
  return data ?? [];
}
