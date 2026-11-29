import Link from "next/link";
import { ArrowLeft, History } from "lucide-react";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { getStaffAppointmentAuditTrail } from "@/server/services/appointment.service";

export const metadata = { title: "Appointment history" };

const actionLabel: Record<string, string> = {
  "appointment.patient.request": "Appointment requested",
  "appointment.patient.cancel": "Cancelled by patient",
  "appointment.status.update": "Status changed",
  "appointment.clinician.assign": "Clinician assignment changed",
};

export default async function AppointmentAuditPage() {
  const entries = await getStaffAppointmentAuditTrail();
  return <main className="staff-page">
    <Link className="staff-settings-back" href="/staff/appointments"><ArrowLeft aria-hidden="true" />Appointments</Link>
    <StaffPageHeader eyebrow="Appointment operations" title="Appointment history" description="Recent appointment requests, status changes, cancellations and clinician assignments." context={<div className="staff-count"><strong>{entries.length}</strong><span>recent events</span></div>} />
    {entries.length ? <section aria-label="Appointment history" className="staff-panel-table-wrap"><table className="staff-table"><thead><tr><th>When</th><th>Event</th><th>Appointment</th><th>Change</th><th>Actor</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}>
      <td>{new Intl.DateTimeFormat("en-UG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kampala" }).format(new Date(entry.created_at))}</td>
      <td><strong>{actionLabel[entry.action] ?? entry.action}</strong></td>
      <td><Link className="staff-table-action" href={`/staff/appointments/${entry.entity_id}`}>{entry.entity_id}</Link></td>
      <td className="staff-audit-change">{JSON.stringify({ before: entry.before_data, after: entry.after_data })}</td>
      <td>{entry.actor_user_id ? "Authenticated user" : "System"}</td>
    </tr>)}</tbody></table></section> : <section className="staff-panel staff-empty"><History aria-hidden="true"/><h2>No appointment events yet</h2><p>New appointment requests and staff changes will appear here.</p></section>}
  </main>;
}
