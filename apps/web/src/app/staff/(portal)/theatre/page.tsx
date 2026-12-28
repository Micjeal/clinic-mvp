import Link from "next/link";
import { CalendarDays, CircleCheck, Play, Scissors } from "lucide-react";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getTheatreData } from "@/server/actions/theatre.actions";
import { listPatientsForSurgery } from "@/server/repositories/theatre.repository";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError } from "@/server/errors";
import { TheatreWorkspace } from "@/features/theatre/components/theatre-workspace";
import { TheatreSessionDialog } from "@/features/theatre/components/theatre-session-dialog";
import { SurgeryDialog } from "@/features/theatre/components/surgery-dialog";
import { SURGERY_STATUS_LABELS } from "@/features/theatre/theatre-shared";
import { listOrgFacilities } from "@/server/repositories/billing.repository";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { AutoSubmitSearchInput, AutoSubmitSelect } from "@/components/forms/auto-submit-fields";

export const metadata = { title: "Theatre" };

type Session = { id: string; theatre_name: string; session_date: string; status: string; facility_id: string | null; facilities?: { id?: string; name?: string } | null };
type Surgery = { id: string; procedure_name: string; procedure_code?: string | null; status: string; scheduled_at: string | null; facility_id?: string | null; patient_id: string; patients?: { first_name?: string; last_name?: string; patient_number?: string } | null; theatre_sessions?: { theatre_name?: string; session_date?: string } | null; facilities?: { name?: string } | null };

function getParam(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export default async function TheatrePage({ searchParams }: { searchParams: Promise<{ status?: string | string[]; facility?: string | string[]; q?: string | string[] }> }) {
  const params = await searchParams;
  let data;
  try {
    data = await getTheatreData();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const staff = await requirePermission(Permissions.THEATRE_READ);
  const [patients, facilities] = await Promise.all([listPatientsForSurgery(staff.membership.organization_id), listOrgFacilities(staff.membership.organization_id)]);

  const statusFilter = getParam(params.status);
  const facilityFilter = getParam(params.facility);
  const query = getParam(params.q).toLowerCase();
  const validStatuses = Object.keys(SURGERY_STATUS_LABELS);

  const allSessions = data.sessions as Session[];
  const allSurgeries = data.surgeries as Surgery[];
  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);

  const sessionsToday = allSessions.filter((s) => s.session_date === today).length;
  const surgeriesScheduled = allSurgeries.filter((s) => s.status === "scheduled" || s.status === "postponed").length;
  const surgeriesInProgress = allSurgeries.filter((s) => s.status === "in_progress").length;
  const completedThisMonth = allSurgeries.filter((s) => s.status === "completed" && s.scheduled_at && new Date(s.scheduled_at) >= monthStart).length;

  const filteredSurgeries = allSurgeries.filter((s) => {
    if (statusFilter && statusFilter !== "all" && validStatuses.includes(statusFilter) && s.status !== statusFilter) return false;
    if (facilityFilter && s.facility_id !== facilityFilter) return false;
    if (query) {
      const hay = `${s.procedure_name} ${s.procedure_code ?? ""} ${s.patients?.first_name ?? ""} ${s.patients?.last_name ?? ""} ${s.patients?.patient_number ?? ""} ${s.theatre_sessions?.theatre_name ?? ""}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
  const filteredSessions = allSessions.filter((s) => {
    if (facilityFilter && s.facility_id !== facilityFilter) return false;
    if (query && !`${s.theatre_name} ${s.facilities?.name ?? ""}`.toLowerCase().includes(query)) return false;
    return true;
  });
  const hasFilters = Boolean(statusFilter || facilityFilter || query);

  return (
    <div className="staff-page">
      <StaffPageHeader eyebrow="Clinical" title="Theatre & surgery" description="Sessions, surgical bookings and operative notes." />

      <section aria-label="Theatre totals" className="billing-summary">
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--blue"><CalendarDays aria-hidden="true" /></span><span className="billing-metric__label">Sessions today</span><strong>{sessionsToday}</strong><small>Scheduled or running</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--amber"><Scissors aria-hidden="true" /></span><span className="billing-metric__label">Awaiting surgery</span><strong>{surgeriesScheduled}</strong><small>Scheduled or postponed</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--teal"><Play aria-hidden="true" /></span><span className="billing-metric__label">In progress</span><strong>{surgeriesInProgress}</strong><small>On the table now</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--blue"><CircleCheck aria-hidden="true" /></span><span className="billing-metric__label">Completed</span><strong>{completedThisMonth}</strong><small>This month</small></article>
      </section>

      <SoftGetForm className="billing-invoice-tools">
        <label className="billing-status-filter"><span className="sr-only">Search surgeries and sessions</span><AutoSubmitSearchInput defaultValue={query} name="q" placeholder="Search patient, procedure, theatre…" /></label>
        <label className="billing-status-filter"><span className="sr-only">Filter surgeries by status</span><AutoSubmitSelect defaultValue={statusFilter || "all"} name="status"><option value="all">All statuses</option>{validStatuses.map((s) => <option key={s} value={s}>{SURGERY_STATUS_LABELS[s]}</option>)}</AutoSubmitSelect></label>
        <label className="billing-status-filter"><span className="sr-only">Filter by facility</span><AutoSubmitSelect defaultValue={facilityFilter} name="facility"><option value="">All facilities</option>{facilities.map((f: { id: string; name: string }) => <option key={f.id} value={f.id}>{f.name}</option>)}</AutoSubmitSelect></label>
        {hasFilters ? <Link className="billing-clear-filter" href="/staff/theatre">Clear</Link> : null}
      </SoftGetForm>

      {data.canManage ? (
        <div className="billing-invoice-tools">
          <TheatreSessionDialog facilities={facilities} canManage={data.canManage} trigger={<button className="btn btn--secondary btn--compact" type="button">New session</button>} />
          <SurgeryDialog sessions={allSessions as never} facilities={facilities} patients={patients} team={data.team as never} canManage={data.canManage} trigger={<button className="btn btn--compact" type="button">Book surgery</button>} />
        </div>
      ) : null}

      <TheatreWorkspace sessions={filteredSessions as never} surgeries={filteredSurgeries as never} facilities={facilities} patients={patients} team={data.team as never} canManage={data.canManage} />
    </div>
  );
}
