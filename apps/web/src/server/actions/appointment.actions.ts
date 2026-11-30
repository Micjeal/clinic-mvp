"use server";
import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";
import {appointmentRequestSchema} from "@clinic/validation";
import {safeServerMessage} from "@/server/errors";
import {requestAppointment,cancelPatientAppointmentById,reschedulePatientAppointment} from "@/server/services/appointment.service";
import { getAvailableBookingSlots } from "@/server/services/booking.service";
import { portalBookingPathWithContext } from "@/features/appointments/utils/portal-booking";
export async function createAppointmentAction(_previous:unknown,formData:FormData){if(formData.get("booking_context")==="public"){const next=portalBookingPathWithContext({facility:String(formData.get("facility_id")||"")||undefined,department:String(formData.get("department_id")||"")||undefined,service:String(formData.get("service_id")||"")||undefined,doctor:String(formData.get("clinician_slug")||"")||undefined,date:String(formData.get("booking_date")||"")||undefined,scheduledStart:String(formData.get("scheduled_start")||"")||undefined});redirect(`/login?next=${encodeURIComponent(next)}`);}const parsed=appointmentRequestSchema.safeParse(Object.fromEntries(formData.entries()));if(!parsed.success)return {error:"Please complete all required booking fields."};let appointment;try{appointment=await requestAppointment(parsed.data);}catch(error){return {error:safeServerMessage(error,"We could not submit the request. Please try again.")};}redirect(`/portal/appointments/${appointment.id}`);}
export async function getRescheduleDaysAction(id:string){try{const {getPatientAppointmentRescheduleDays}=await import("@/server/services/appointment.service");return await getPatientAppointmentRescheduleDays(id);}catch{return {days:[]};}}
export async function rescheduleAppointmentAction(id:string,_previous:unknown,formData:FormData){try{const scheduledStart=String(formData.get("scheduled_start")||"");const result=await reschedulePatientAppointment(id,scheduledStart);revalidatePath("/portal/appointments");revalidatePath(`/portal/appointments/${id}`);revalidatePath("/portal");return {success:"Appointment rescheduled."};}catch(error){return {error:safeServerMessage(error,"We couldn't reschedule this appointment.")};}}
export async function cancelAppointmentAction(id:string,_previous:unknown){try{await cancelPatientAppointmentById(id);revalidatePath("/portal");revalidatePath("/portal/appointments");revalidatePath(`/portal/appointments/${id}`);return {success:"Appointment cancelled."};}catch(error){return {error:safeServerMessage(error,"This appointment could not be cancelled.")};}}

export async function bulkUpdateStaffAppointmentsAction(_previous: unknown, formData: FormData) {
  const ids = [...new Set(formData.getAll("appointment_ids").map(String).filter(Boolean))];
  const status = String(formData.get("status") ?? "");
  if (!ids.length) return { error: "Select at least one appointment." };
  if (ids.length > 25) return { error: "Bulk updates are limited to 25 appointments at a time." };
  if (!status) return { error: "Choose a status to apply." };
  const { updateStaffAppointmentStatus } = await import("@/server/services/appointment.service");
  let updated = 0;
  let skipped = 0;
  for (const id of ids) {
    try { await updateStaffAppointmentStatus(id, status); updated += 1; }
    catch { skipped += 1; }
  }
  revalidatePath("/staff/appointments");
  revalidatePath("/staff/queue");
  return { success: `${updated} appointment${updated === 1 ? "" : "s"} updated${skipped ? `; ${skipped} skipped because their status or clinical checks did not allow the change` : ""}.` };
}

export async function getUpcomingAppointmentSlots(input: { facilityId: string; departmentId: string; serviceId?: string; clinicianSlug?: string }) {
  try {
    const { getUpcomingBookingSlots } = await import("@/server/services/booking.service");
    return { days: await getUpcomingBookingSlots(input) };
  } catch (error) { return { error: safeServerMessage(error, "We couldn't load available appointment times."), days: [] }; }
}
export async function getAvailableAppointmentSlots(input: { facilityId: string; departmentId: string; serviceId?: string; clinicianSlug?: string; date: string }) {
  try {
    return { slots: await getAvailableBookingSlots(input) };
  } catch (error) { return { error: safeServerMessage(error, "We couldn't load available appointment times."), slots: [] }; }
}
