import Link from "next/link";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getWardFormData, listWardBoard } from "@/server/services/ward.service";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError } from "@/server/errors";
import { BedForm, WardForm } from "@/features/ward/components/ward-workspace";

export const metadata = { title: "Wards & admissions" };

const BED_TONE: Record<string, string> = { available: "staff-status--paid", occupied: "staff-status--issued", reserved: "staff-status--issued", maintenance: "staff-status--void", closed: "staff-status--void" };

export default async function WardsPage() {
  let board;
  try {
    board = await listWardBoard();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const canManageWards = await requirePermission(Permissions.WARD_MANAGE).then(() => true).catch(() => false);
  const canAdmit = await requirePermission(Permissions.ADMISSION_MANAGE).then(() => true).catch(() => false);
  const formData = canManageWards ? await getWardFormData().catch(() => ({ facilities: [] })) : { facilities: [] };
  const { wards, admissions } = board;
  const active = admissions.filter((admission) => ["admitted", "on_leave"].includes(admission.status));
  const occupancy = wards.reduce((sum, ward) => sum + ((ward.beds ?? []) as { status: string }[]).filter((bed) => bed.status === "occupied").length, 0);
  const availableBeds = wards.reduce((sum, ward) => sum + ((ward.beds ?? []) as { status: string }[]).filter((bed) => bed.status === "available").length, 0);
  const totalBeds = wards.reduce((sum, ward) => sum + ((ward.beds ?? []) as unknown[]).length, 0);
  const fillRate = totalBeds ? Math.round((occupancy / totalBeds) * 100) : 0;

  return (
    <div className="staff-page staff-wards-page">
      <StaffPageHeader eyebrow="Inpatient" title="Wards & admissions" description="Bed occupancy, admissions and discharges." actions={canAdmit ? <Link className="btn" href="/staff/wards/admissions/new">New admission</Link> : undefined} />
      <div className="staff-kpi-grid staff-wards-kpis">
        <div className="staff-kpi"><span>Active admissions</span><strong>{active.length}</strong><small>Patients admitted or on leave</small></div>
        <div className="staff-kpi"><span>Bed occupancy</span><strong>{occupancy}<small> / {totalBeds}</small></strong><div className="staff-wards-progress" role="img" aria-label={`${fillRate}% of beds occupied`}><span style={{ width: `${fillRate}%` }} /></div><small>{fillRate}% of configured beds occupied</small></div>
        <div className="staff-kpi"><span>Available beds</span><strong>{availableBeds}</strong><small>Ready for a new admission</small></div>
        <div className="staff-kpi"><span>Wards</span><strong>{wards.length}</strong><small>Across configured facilities</small></div>
      </div>

      {canManageWards ? <details className="staff-panel staff-wards-setup"><summary><span><small>Configuration</small><strong>Manage wards and beds</strong><em>Create wards or add beds to the inpatient map.</em></span><b aria-hidden="true">+</b></summary><div className="staff-wards-setup__forms"><div><h3>Create a ward</h3><WardForm facilities={formData.facilities as never} /></div><div><h3>Add a bed</h3><BedForm wards={wards as never} /></div></div></details> : null}

      <section className="staff-wards-section" aria-labelledby="ward-map-title">
        <div className="staff-wards-section__heading"><div><p className="eyebrow">Capacity</p><h2 id="ward-map-title">Ward overview</h2><p>Current bed status by ward and facility.</p></div><div className="staff-wards-legend" aria-label="Bed status legend"><span><i className="is-available" />Available</span><span><i className="is-occupied" />Occupied</span><span><i className="is-other" />Other status</span></div></div>
        {wards.length ? <div className="staff-wards-grid">{wards.map((ward) => {
          const beds = (ward.beds ?? []) as { id: string; bed_number: string; status: string }[];
          const facility = ward.facilities as { name?: string } | null;
          const occupied = beds.filter((bed) => bed.status === "occupied").length;
          const available = beds.filter((bed) => bed.status === "available").length;
          const other = beds.length - occupied - available;
          return <article className="staff-panel staff-ward-card" key={ward.id}>
            <header><div><h3>{ward.name}</h3><p>{ward.ward_type.replaceAll("_", " ")} <span>·</span> {facility?.name ?? "Facility unavailable"}</p></div><span className={`staff-ward-card__capacity${available === 0 && beds.length ? " is-full" : ""}`}>{available ? `${available} bed${available === 1 ? "" : "s"} available` : beds.length ? "At capacity" : "No beds"}</span></header>
            <div className="staff-ward-card__meter" role="img" aria-label={`${occupied} of ${beds.length} beds occupied`}><span className="is-occupied" style={{ width: `${beds.length ? (occupied / beds.length) * 100 : 0}%` }} /><span className="is-available" style={{ width: `${beds.length ? (available / beds.length) * 100 : 0}%` }} /><span className="is-other" style={{ width: `${beds.length ? (other / beds.length) * 100 : 0}%` }} /></div>
            <div className="staff-ward-card__summary"><span><i className="is-occupied" />{occupied} occupied</span><span><i className="is-available" />{available} available</span><span><i className="is-other" />{other} other</span></div>
            <div className="staff-ward-card__beds" aria-label={`${ward.name} bed status`}>
              {beds.length === 0 ? <p className="staff-table-empty">No beds configured yet.</p> : beds.map((bed) => <span className={`staff-status staff-ward-bed is-${bed.status} ${BED_TONE[bed.status] ?? ""}`} key={bed.id}><strong>{bed.bed_number}</strong><small>{bed.status.replaceAll("_", " ")}</small></span>)}
            </div>
            {canManageWards ? <details className="staff-ward-card__add-bed"><summary><span>Add bed</span><span className="staff-ward-card__add-bed-hint">to {ward.name}</span></summary><div className="staff-ward-card__add-bed-body"><BedForm wardId={ward.id} /></div></details> : null}
          </article>;
        })}</div> : <div className="staff-empty staff-wards-empty"><h2>No wards configured</h2><p>{canManageWards ? "Create a ward above to start tracking inpatient capacity." : "Wards will appear here once they have been configured."}</p></div>}
      </section>

      <section className="staff-panel staff-wards-admissions">
        <div className="staff-panel__header"><div><p className="eyebrow">Patient flow</p><h2>Recent admissions</h2><p className="staff-section-description">The latest inpatient activity across your wards.</p></div><span className="staff-table-sub">Latest {Math.min(admissions.length, 20)} of {admissions.length}</span></div>
        {admissions.length === 0 ? <p className="staff-table-empty">No admissions yet.</p> : <ul className="staff-simple-list staff-wards-admissions__list">{admissions.slice(0, 20).map((admission) => {
          const patient = admission.patients as { first_name?: string; last_name?: string } | null;
          const ward = admission.wards as { name?: string } | null;
          const bed = admission.beds as { bed_number?: string } | null;
          const patientName = patient ? `${patient.first_name} ${patient.last_name}` : "Patient";
          const initials = patient ? `${patient.first_name?.[0] ?? ""}${patient.last_name?.[0] ?? ""}` : "P";
          return <li key={admission.id}><span className="staff-wards-admission__person"><span aria-hidden="true" className="staff-wards-admission__avatar">{initials}</span><span><Link className="staff-table-link" href={`/staff/wards/admissions/${admission.id}`}>{admission.admission_number}</Link><strong>{patientName}</strong><small>{ward?.name}{bed?.bed_number ? ` · Bed ${bed.bed_number}` : ""}</small></span></span><span className="staff-wards-admission__meta"><b className={`staff-ward-admission-status is-${admission.status}`}>{admission.status.replaceAll("_", " ")}</b><small>Admitted {new Date(admission.admitted_at).toLocaleDateString("en-UG", { dateStyle: "medium" })}</small></span></li>;
        })}</ul>}
      </section>
    </div>
  );
}
