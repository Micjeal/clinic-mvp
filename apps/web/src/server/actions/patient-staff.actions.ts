"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Permissions } from "@clinic/permissions";
import { safeServerMessage } from "@/server/errors";
import { logServerError } from "@/server/logging";
import { requirePermission } from "@/server/permissions/require-permission";
import { createAdminClient } from "@/lib/supabase/admin";
import { updatePatientProfile } from "@/server/repositories/patient.repository";

const allergySchema = z.object({
  patient_id: z.string().uuid(),
  allergen: z.string().trim().min(1).max(120),
  reaction: z.string().trim().max(300).optional().or(z.literal("")),
  severity: z.enum(["mild", "moderate", "severe"]),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export async function addPatientAllergyAction(_prev: unknown, formData: FormData) {
  try {
    const input = allergySchema.parse({
      patient_id: formData.get("patient_id"),
      allergen: formData.get("allergen"),
      reaction: formData.get("reaction") || "",
      severity: formData.get("severity") || "moderate",
      notes: formData.get("notes") || "",
    });
    const staff = await requirePermission(Permissions.PATIENT_UPDATE);
    const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
    const { error } = await admin.from("patient_allergies").insert({
      organization_id: staff.membership.organization_id,
      patient_id: input.patient_id,
      allergen: input.allergen,
      reaction: input.reaction || null,
      severity: input.severity,
      notes: input.notes || null,
      recorded_by: staff.user.id,
    });
    if (error) throw error;
    revalidatePath(`/staff/patients/${input.patient_id}`);
    return { success: true };
  } catch (error) {
    logServerError("patients", "allergy-add-failed", error);
    return { error: safeServerMessage(error, "We couldn't save the allergy.") };
  }
}

const staffPatientSchema = z.object({
  patient_id: z.string().uuid(),
  first_name: z.string().trim().min(1).max(80),
  middle_name: z.string().trim().max(80).optional().or(z.literal("")),
  last_name: z.string().trim().min(1).max(80),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  email: z.string().trim().email().max(160).optional().or(z.literal("")),
  date_of_birth: z.string().optional().or(z.literal("")),
  sex: z.enum(["female", "male", "intersex", "unknown"]).optional().or(z.literal("")),
  national_id: z.string().trim().max(60).optional().or(z.literal("")),
  blood_group: z.string().trim().max(10).optional().or(z.literal("")),
  address_line: z.string().trim().max(200).optional().or(z.literal("")),
  city: z.string().trim().max(80).optional().or(z.literal("")),
  district: z.string().trim().max(80).optional().or(z.literal("")),
  emergency_contact_name: z.string().trim().max(120).optional().or(z.literal("")),
  emergency_contact_phone: z.string().trim().max(40).optional().or(z.literal("")),
  emergency_contact_relationship: z.string().trim().max(60).optional().or(z.literal("")),
  secondary_contact_name: z.string().trim().max(120).optional().or(z.literal("")),
  secondary_contact_phone: z.string().trim().max(40).optional().or(z.literal("")),
  secondary_contact_relationship: z.string().trim().max(60).optional().or(z.literal("")),
  marital_status: z.string().trim().max(40).optional().or(z.literal("")),
  religion: z.string().trim().max(60).optional().or(z.literal("")),
  occupation: z.string().trim().max(80).optional().or(z.literal("")),
  preferred_language: z.string().trim().max(40).optional().or(z.literal("")),
});

const emptyToNull = (value: string | undefined) => (value && value.trim() ? value.trim() : null);

export async function updateStaffPatientAction(_prev: unknown, formData: FormData) {
  try {
    const raw = Object.fromEntries(formData.entries());
    const input = staffPatientSchema.parse(raw);
    const staff = await requirePermission(Permissions.PATIENT_UPDATE);
    const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
    const { data: patient, error: lookupError } = await admin.from("patients").select("id,organization_id").eq("id", input.patient_id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!patient || patient.organization_id !== staff.membership.organization_id) throw new Error("Patient not found");
    await updatePatientProfile(input.patient_id, {
      first_name: input.first_name,
      middle_name: emptyToNull(input.middle_name),
      last_name: input.last_name,
      phone: emptyToNull(input.phone),
      email: emptyToNull(input.email),
      date_of_birth: emptyToNull(input.date_of_birth),
      sex: (input.sex || null) as "female" | "male" | "intersex" | "unknown" | null,
      national_id: emptyToNull(input.national_id),
      blood_group: emptyToNull(input.blood_group),
      address_line: emptyToNull(input.address_line),
      city: emptyToNull(input.city),
      district: emptyToNull(input.district),
      emergency_contact_name: emptyToNull(input.emergency_contact_name),
      emergency_contact_phone: emptyToNull(input.emergency_contact_phone),
      emergency_contact_relationship: emptyToNull(input.emergency_contact_relationship),
      secondary_contact_name: emptyToNull(input.secondary_contact_name),
      secondary_contact_phone: emptyToNull(input.secondary_contact_phone),
      secondary_contact_relationship: emptyToNull(input.secondary_contact_relationship),
      marital_status: emptyToNull(input.marital_status),
      religion: emptyToNull(input.religion),
      occupation: emptyToNull(input.occupation),
      preferred_language: emptyToNull(input.preferred_language),
    });
    revalidatePath(`/staff/patients/${input.patient_id}`);
    return { success: true };
  } catch (error) {
    logServerError("patients", "staff-update-failed", error);
    return { error: safeServerMessage(error, "We couldn't update the patient record.") };
  }
}
