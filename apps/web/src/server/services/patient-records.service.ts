import "server-only";
import { Permissions } from "@clinic/permissions";
import { NotFoundError } from "@/server/errors";
import { requirePermission } from "@/server/permissions/require-permission";
import { hasRolePermission } from "@/server/repositories/staff.repository";
import { createClient } from "@/lib/supabase/server";

const untyped = async () => (await createClient()) as unknown as import("@supabase/supabase-js").SupabaseClient;

export async function listPatients(search?: string) {
  const staff = await requirePermission(Permissions.PATIENT_READ);
  const orgId = staff.membership.organization_id;
  const supabase = await untyped();
  let query = supabase.from("patients").select("id,patient_number,first_name,last_name,phone,email,date_of_birth,sex,is_active").eq("organization_id", orgId).eq("is_active", true).order("last_name").limit(100);
  if (search?.trim()) {
    const term = search.trim().replace(/[%_]/g, "");
    query = query.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,patient_number.ilike.%${term}%,phone.ilike.%${term}%`);
  }
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export type PatientBrief = {
  patient: {
    id: string;
    patient_number: string | null;
    first_name: string | null;
    last_name: string | null;
    phone: string | null;
    email: string | null;
    date_of_birth: string | null;
    sex: string | null;
    blood_group: string | null;
    address_line: string | null;
    city: string | null;
    district: string | null;
    is_active: boolean | null;
  };
  policies: {
    id: string;
    policy_number: string;
    member_number: string | null;
    coverage_percent: number | null;
    valid_from: string | null;
    valid_to: string | null;
    status: string;
    insurance_schemes: { name?: string | null; scheme_type?: string | null; coverage_percent?: number | null } | null;
  }[];
  invoices: {
    id: string;
    invoice_number: string;
    status: string;
    total: number;
    balance: number;
    currency_code: string;
    created_at: string;
  }[];
  outstanding: number;
  canViewRecord: boolean;
};

/** Small patient snapshot shown inside finance/insurance dialogs instead of navigating away. */
export async function getPatientBrief(id: string): Promise<PatientBrief> {
  const staff = await requirePermission(Permissions.PATIENT_READ);
  const orgId = staff.membership.organization_id;
  const supabase = await untyped();
  const { data: patient, error } = await supabase
    .from("patients")
    .select("id,patient_number,first_name,last_name,phone,email,date_of_birth,sex,blood_group,address_line,city,district,is_active")
    .eq("id", id)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (error) throw error;
  if (!patient) throw new NotFoundError("Patient not found");
  const [policiesResult, invoicesResult, canViewRecord] = await Promise.all([
    supabase
      .from("patient_insurance_policies")
      .select("id,policy_number,member_number,coverage_percent,valid_from,valid_to,status,insurance_schemes(name,scheme_type,coverage_percent)")
      .eq("patient_id", id)
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("invoices")
      .select("id,invoice_number,status,total,balance,currency_code,created_at")
      .eq("patient_id", id)
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(200),
    hasRolePermission(staff.membership.role_id, Permissions.PATIENT_READ).catch(() => false),
  ]);
  if (policiesResult.error) throw policiesResult.error;
  if (invoicesResult.error) throw invoicesResult.error;
  const invoices = (invoicesResult.data ?? []) as PatientBrief["invoices"];
  const outstanding = invoices
    .filter((invoice) => invoice.status !== "void" && invoice.status !== "refunded" && Number(invoice.balance) > 0)
    .reduce((sum, invoice) => sum + Number(invoice.balance), 0);
  return {
    patient: patient as PatientBrief["patient"],
    policies: (policiesResult.data ?? []) as unknown as PatientBrief["policies"],
    invoices: invoices.slice(0, 10),
    outstanding,
    canViewRecord,
  };
}

export async function getPatientRecord(id: string) {
  const staff = await requirePermission(Permissions.PATIENT_READ);
  const orgId = staff.membership.organization_id;
  const supabase = await untyped();
  const { data: patient, error } = await supabase.from("patients").select("*").eq("id", id).eq("organization_id", orgId).maybeSingle();
  if (error) throw error;
  if (!patient) throw new NotFoundError("Patient not found");

  const [appointments, encounters, diagnoses, notes, labResults, imagingReports, invoices, admissions, prescriptions, vitals, allergies] = await Promise.all([
    supabase.from("appointments").select("id,scheduled_start,status,reason,departments(name),services(name)").eq("patient_id", id).eq("organization_id", orgId).order("scheduled_start", { ascending: false }).limit(50),
    supabase.from("encounters").select("id,started_at,status,chief_complaint,departments(name)").eq("patient_id", id).eq("organization_id", orgId).order("started_at", { ascending: false }).limit(50),
    supabase.from("diagnoses").select("id,diagnosis_name,diagnosis_code,diagnosis_type,created_at,patient_visible").eq("patient_id", id).eq("organization_id", orgId).order("created_at", { ascending: false }).limit(50),
    supabase.from("clinical_notes").select("id,note_type,content,subjective,objective,assessment,plan,patient_visible,created_at,profiles!clinical_notes_author_user_id_fkey(full_name)").eq("patient_id", id).eq("organization_id", orgId).order("created_at", { ascending: false }).limit(50),
    supabase.from("lab_results").select("id,result_value,unit,reference_range,abnormal_flag,result_text,patient_visible,resulted_at,approved_at,lab_order_items!inner(lab_tests(name,code))").eq("patient_id", id).eq("organization_id", orgId).order("resulted_at", { ascending: false }).limit(50),
    supabase.from("imaging_reports").select("id,findings,impression,status,approved_at,patient_visible,imaging_orders!inner(imaging_tests(name,modality))").eq("patient_id", id).eq("organization_id", orgId).order("approved_at", { ascending: false }).limit(50),
    supabase.from("invoices").select("id,invoice_number,status,total,balance,currency_code,created_at").eq("patient_id", id).eq("organization_id", orgId).order("created_at", { ascending: false }).limit(50),
    supabase.from("admissions").select("id,admission_number,status,reason_for_admission,diagnosis_on_admission,admitted_at,discharged_at,wards(name)").eq("patient_id", id).eq("organization_id", orgId).order("admitted_at", { ascending: false }).limit(50),
    supabase.from("prescriptions").select("id,status,created_at,prescription_items(medication_name,dose,frequency,duration_days,quantity,status)").eq("patient_id", id).eq("organization_id", orgId).order("created_at", { ascending: false }).limit(50),
    supabase.from("vitals").select("id,recorded_at,temperature_c,pulse_bpm,respiratory_rate,systolic_bp,diastolic_bp,oxygen_saturation,weight_kg,height_cm,blood_glucose_mmol,muac_cm,pain_score").eq("patient_id", id).eq("organization_id", orgId).order("recorded_at", { ascending: false }).limit(100),
    supabase.from("patient_allergies").select("id,allergen,reaction,severity,notes,created_at").eq("patient_id", id).eq("organization_id", orgId).order("created_at", { ascending: false }).limit(50),
  ]);

  return {
    patient,
    timeline: {
      appointments: appointments.data ?? [],
      encounters: encounters.data ?? [],
      diagnoses: diagnoses.data ?? [],
      notes: notes.data ?? [],
      labResults: labResults.data ?? [],
      imagingReports: imagingReports.data ?? [],
      invoices: invoices.data ?? [],
      admissions: admissions.data ?? [],
      prescriptions: prescriptions.data ?? [],
      vitals: vitals.data ?? [],
      allergies: allergies.data ?? [],
    },
  };
}
