"use server";
import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";
import {patientProfileSchema} from "@clinic/validation";
import {safeServerMessage} from "@/server/errors";
import {requirePatient} from "@/server/auth/require-patient";
import {updatePatientProfile} from "@/server/repositories/patient.repository";
import {createClient} from "@/lib/supabase/server";
import {createAdminClient} from "@/lib/supabase/admin";
import {signOutUser} from "@/server/services/auth.service";
import {logServerError} from "@/server/logging";

export async function updatePatientProfileAction(_previous:unknown,formData:FormData){
  const {patient}=await requirePatient();
  const parsed=patientProfileSchema.safeParse({
    first_name:formData.get("first_name"),
    middle_name:formData.get("middle_name"),
    last_name:formData.get("last_name"),
    phone:formData.get("phone"),
    email:formData.get("email"),
    date_of_birth:formData.get("date_of_birth"),
    sex:formData.get("sex"),
    address_line:formData.get("address_line"),
    city:formData.get("city"),
    district:formData.get("district"),
    emergency_contact_name:formData.get("emergency_contact_name"),
    emergency_contact_phone:formData.get("emergency_contact_phone"),
    emergency_contact_relationship:formData.get("emergency_contact_relationship"),
    secondary_contact_name:formData.get("secondary_contact_name"),
    secondary_contact_phone:formData.get("secondary_contact_phone"),
    secondary_contact_relationship:formData.get("secondary_contact_relationship"),
    marital_status:formData.get("marital_status"),
    religion:formData.get("religion"),
    occupation:formData.get("occupation"),
    preferred_language:formData.get("preferred_language"),
  });
  if(!parsed.success)return {error:"Please check your information and try again."};
  try{
    await updatePatientProfile(patient.id,parsed.data);
    revalidatePath("/portal/profile");
    revalidatePath("/portal");
    return {success:"Profile updated successfully."};
  }catch(error){
    return {error:safeServerMessage(error,"Unable to update profile. Please try again.")};
  }
}

export async function deletePatientAccountAction(){
  const {user}=await requirePatient();
  let admin;
  try{admin=createAdminClient();}
  catch{ return {error:"Account deletion is temporarily unavailable. Please contact the clinic."}; }
  const supabase=await createClient();
  const {error}=await supabase.rpc("delete_patient_account");
  if(error)return {error:safeServerMessage(error,"Unable to delete your account. Please try again or contact the clinic.")};
  try{
    const {error:deleteError}=await admin.auth.admin.deleteUser(user.id);
    if(deleteError)logServerError("patient-profile","auth-user-delete-failed",deleteError,{userId:user.id});
  }catch(deleteError){
    logServerError("patient-profile","auth-user-delete-failed",deleteError,{userId:user.id});
  }
  await signOutUser();
  redirect("/");
}
