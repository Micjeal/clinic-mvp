import {CalendarX2,ChevronRight} from "lucide-react";
import Link from "next/link";
import type {StaffAppointment} from "@/features/appointments/types/staff-appointment.types";
import {formatAppointmentDate,formatAppointmentTime} from "@/features/appointments/utils/staff-appointments";
import {StatusChip} from "@/features/appointments/components/status-chip";

export function StaffAppointmentList({appointments,timeZone,canAssignClinicians=false}:{appointments:StaffAppointment[];timeZone:string;canAssignClinicians?:boolean}){
  if(!appointments.length)return <div className="staff-empty"><CalendarX2 aria-hidden="true"/><h2>No appointments found</h2><p>Try changing the filters or clear them to see all appointment requests.</p><Link className="btn btn--secondary" href="/staff/appointments">Clear filters</Link></div>;
  return <>
    <div className="staff-table-wrap"><table className="staff-table staff-appointments-table"><thead><tr><th scope="col">Date / time</th><th scope="col">Patient</th><th scope="col">Visit</th><th scope="col">Clinician</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead><tbody>{appointments.map(item=><tr key={item.id}>
      <td><div className="staff-cell-stack"><strong>{formatAppointmentTime(item.scheduledStart,timeZone)}</strong><small>{formatAppointmentDate(item.scheduledStart,timeZone)}</small></div></td>
      <td><div className="staff-cell-stack"><strong>{item.patient.name}</strong><small>{item.patient.number}</small></div></td>
      <td><div className="staff-cell-stack"><strong>{item.department.name}</strong><small>{item.service?.name??"General consultation"}</small></div></td>
      <td><div className="staff-appointment-clinician-cell"><span>{item.clinician?.name??"Unassigned"}</span>{!item.clinician&&canAssignClinicians?<Link href={`/staff/appointments/${item.id}#clinician-assignment`}>Assign doctor</Link>:null}</div></td><td><StatusChip status={item.status}/></td>
      <td><Link className="staff-table-action" href={`/staff/appointments/${item.id}`}>View<span className="sr-only"> {item.patient.name}&apos;s appointment</span><ChevronRight aria-hidden="true"/></Link></td>
    </tr>)}</tbody></table></div>
    <div className="staff-mobile-list staff-appointments-mobile">{appointments.map(item=><article className="staff-appointment-card" key={item.id}><div className="staff-appointment-card__time"><strong>{formatAppointmentTime(item.scheduledStart,timeZone)}</strong><span>{formatAppointmentDate(item.scheduledStart,timeZone)}</span></div><StatusChip status={item.status}/><div className="staff-appointment-card__patient"><h2>{item.patient.name}</h2><p>{item.patient.number}</p></div><dl><div><dt>Department</dt><dd>{item.department.name}</dd></div><div><dt>Service</dt><dd>{item.service?.name??"General consultation"}</dd></div><div><dt>Clinician</dt><dd>{item.clinician?.name??"Unassigned"}</dd></div></dl>{!item.clinician&&canAssignClinicians?<Link className="staff-appointment-assign-link" href={`/staff/appointments/${item.id}#clinician-assignment`}>Assign a doctor <ChevronRight aria-hidden="true"/></Link>:null}<Link className="btn btn--secondary" href={`/staff/appointments/${item.id}`}>View appointment</Link></article>)}</div>
  </>;
}
