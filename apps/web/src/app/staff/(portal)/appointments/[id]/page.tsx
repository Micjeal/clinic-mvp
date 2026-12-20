import { AtSign, Building2, CalendarDays, Clock3, MapPin, Phone, UserRound } from "lucide-react";
import { appointmentStatusLabels } from "@clinic/shared";
import { Permissions } from "@clinic/permissions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PatientQuickViewDialog } from "@/features/patients/components/patient-quick-view-dialog";
import { AppointmentStatusActions } from "@/features/appointments/components/appointment-status-actions";
import { StaffClinicianAssignment } from "@/features/appointments/components/staff-clinician-assignment";
import { StatusChip } from "@/features/appointments/components/status-chip";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { formatAppointmentDate, formatAppointmentDateTime, formatAppointmentTime } from "@/features/appointments/utils/staff-appointments";
import { NotFoundError } from "@/server/errors";
import { getAssignableCliniciansForAppointment, getStaffAppointment } from "@/server/services/appointment.service";
import { getStaffPortalContext } from "@/server/services/staff-portal.service";

export const metadata = { title: "Appointment" };
const workflow = ["requested", "scheduled", "confirmed", "checked_in", "in_progress", "completed"];

export default async function StaffAppointmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let appointment;
  try {
    appointment = await getStaffAppointment(id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const context = await getStaffPortalContext();
  const canUpdate = context.permissions.includes(Permissions.APPOINTMENT_UPDATE);
  const canReadPatient = context.permissions.includes(Permissions.PATIENT_READ);
  const clinicians = canUpdate ? await getAssignableCliniciansForAppointment(id) : [];
  const isTerminal = appointment.status === "cancelled" || appointment.status === "no_show";

  return <div className="staff-page staff-appointment-detail">
    <nav aria-label="Breadcrumb" className="staff-breadcrumb"><Link href="/staff/appointments">Appointments</Link><span aria-hidden="true">/</span><span aria-current="page">Appointment details</span></nav>
    <StaffPageHeader
      className="staff-appointment-detail__heading"
      eyebrow="Appointment management"
      title={appointment.patient.name}
      description={`${appointment.patient.number} · ${appointment.department.name} · ${appointment.service?.name ?? "General consultation"}`}
      context={<div className="staff-page-heading__context"><span>Appointment status</span><StatusChip status={appointment.status} /></div>}
      actions={canReadPatient ? <PatientQuickViewDialog className="btn btn--secondary" name="Open patient details" patientId={appointment.patient.id} /> : undefined}
    />

    <section aria-labelledby="staff-status-timeline-title" className="staff-panel staff-status-timeline">
      <div className="staff-panel-heading"><div><p className="eyebrow">Visit workflow</p><h2 id="staff-status-timeline-title">Appointment progress</h2></div></div>
      <ol>{workflow.map((status, index) => {
        const current = appointment.status === status;
        const completed = !isTerminal && workflow.indexOf(appointment.status) > index;
        return <li aria-current={current ? "step" : undefined} className={`${current ? "is-current " : ""}${completed ? "is-complete" : ""}`} key={status}>
          <span>{index + 1}</span><div><strong>{appointmentStatusLabels[status as keyof typeof appointmentStatusLabels]}</strong>{current ? <small>Current status</small> : null}</div>
        </li>;
      })}</ol>
      {isTerminal ? <p className="staff-terminal-status"><strong>{appointmentStatusLabels[appointment.status as keyof typeof appointmentStatusLabels]}</strong> This appointment is no longer active.</p> : null}
    </section>

    <div className="appointment-detail-grid">
      <section className="staff-panel appointment-detail-card appointment-detail-card--visit">
        <div className="staff-panel-heading"><div><p className="eyebrow">Visit details</p><h2>Appointment request</h2></div></div>
        <div className="appointment-detail-schedule">
          <div className="appointment-detail-schedule__date"><CalendarDays aria-hidden="true" /><span><small>Scheduled date</small><strong>{formatAppointmentDate(appointment.scheduledStart, context.timezone)}</strong></span></div>
          <div className="appointment-detail-schedule__time"><Clock3 aria-hidden="true" /><span><small>Appointment time</small><strong>{formatAppointmentTime(appointment.scheduledStart, context.timezone)}</strong></span></div>
        </div>
        <dl className="staff-detail-list appointment-detail-list">
          <div><dt><MapPin aria-hidden="true" />Facility</dt><dd>{appointment.facility.name}</dd></div>
          <div><dt><Building2 aria-hidden="true" />Department</dt><dd>{appointment.department.name}</dd></div>
          <div><dt>Service</dt><dd>{appointment.service?.name ?? "General consultation"}</dd></div>
          <div className="staff-detail-list__wide"><dt>Reason for visit</dt><dd>{appointment.reason || "No reason was provided."}</dd></div>
        </dl>
      </section>

      <section className="staff-panel appointment-detail-card">
        <div className="staff-panel-heading"><div><p className="eyebrow">Patient</p><h2>Contact details</h2></div></div>
        <dl className="appointment-contact-list">
          <div><dt><UserRound aria-hidden="true" />Patient</dt><dd>{appointment.patient.name}</dd></div>
          <div><dt>Patient number</dt><dd>{appointment.patient.number}</dd></div>
          <div><dt><Phone aria-hidden="true" />Phone</dt><dd>{appointment.patient.phone ? <a href={`tel:${appointment.patient.phone}`}>{appointment.patient.phone}</a> : "Not provided"}</dd></div>
          <div><dt><AtSign aria-hidden="true" />Email</dt><dd>{appointment.patient.email ? <a href={`mailto:${appointment.patient.email}`}>{appointment.patient.email}</a> : "Not provided"}</dd></div>
        </dl>
        {canReadPatient ? <PatientQuickViewDialog className="appointment-contact-record workspace-link-trigger" name="View patient details" patientId={appointment.patient.id} /> : null}
      </section>

      {canUpdate ? <div id="clinician-assignment"><StaffClinicianAssignment appointmentId={appointment.id} currentUserId={appointment.clinicianUserId} clinicians={clinicians} /></div> : null}

      <section className="staff-panel appointment-detail-card appointment-submission">
        <div className="staff-panel-heading"><div><p className="eyebrow">Record history</p><h2>Submitted</h2></div></div>
        <dl className="appointment-contact-list appointment-submission__details">
          <div><dt>Created</dt><dd>{formatAppointmentDateTime(appointment.createdAt, context.timezone)}</dd></div>
          <div><dt>Submitted by</dt><dd>{appointment.createdByLabel}</dd></div>
        </dl>
      </section>
    </div>

    <AppointmentStatusActions appointmentId={appointment.id} canUpdate={canUpdate} currentStatus={appointment.status} />
  </div>;
}
