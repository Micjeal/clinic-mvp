import Link from "next/link";
import { CalendarDays, CircleCheck, Users } from "lucide-react";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getRoster } from "@/server/services/hr.service";
import { requirePermission, requireStaffPortalAccess } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError } from "@/server/errors";
import { ShiftDialog, LeaveRequestForm, LeaveReviewDialog, LeaveCancelButton, type Shift, type LeaveRequest } from "@/features/hr/components/hr-workspace";
import { LEAVE_TYPE_LABELS, LEAVE_STATUS_LABELS, leaveDays } from "@/features/hr/hr-shared";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { AutoSubmitSelect } from "@/components/forms/auto-submit-fields";

export const metadata = { title: "Staff scheduling" };

const RANGES: Record<string, number> = { "7": 7, "14": 14, "30": 30 };
const LEAVE_STATUSES = ["pending", "approved", "rejected", "cancelled"];

function getParam(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

const STATUS_TONE: Record<string, string> = { pending: "staff-status--warning", approved: "staff-status--paid", rejected: "staff-status--void", cancelled: "" };

export default async function HrPage({ searchParams }: { searchParams: Promise<{ range?: string | string[]; staff?: string | string[]; leave_status?: string | string[] }> }) {
  const params = await searchParams;
  const rangeKey = getParam(params.range) || "7";
  const days = RANGES[rangeKey] ?? 7;
  const from = new Date().toISOString().slice(0, 10);
  const to = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

  let roster;
  try {
    roster = await getRoster({ from, to });
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const staffFilter = getParam(params.staff);
  const requestedLeaveStatus = getParam(params.leave_status);
  const leaveStatusFilter = LEAVE_STATUSES.includes(requestedLeaveStatus) ? requestedLeaveStatus : "all";

  const { shifts, leave, memberships, facilities } = roster;
  const canManage = await requirePermission(Permissions.HR_MANAGE).then(() => true).catch(() => false);
  const me = await requireStaffPortalAccess().then((s) => s.membership.id).catch(() => null);

  const typedShifts = shifts as Shift[];
  const typedLeave = leave as LeaveRequest[];
  const filteredShifts = typedShifts.filter((s) => !staffFilter || s.staff_membership_id === staffFilter);
  const filteredLeave = typedLeave.filter((l) => leaveStatusFilter === "all" || l.status === leaveStatusFilter);

  const pendingLeave = typedLeave.filter((l) => l.status === "pending").length;
  const today = new Date().toISOString().slice(0, 10);
  const onLeaveToday = typedLeave.filter((l) => l.status === "approved" && l.start_date <= today && l.end_date >= today).length;

  const yearStart = `${new Date().getFullYear()}-01-01`;
  const balances = memberships.map((m: { id: string; profiles?: { full_name?: string } | null }) => {
    const approved = typedLeave.filter((l) => l.staff_membership_id === m.id && l.status === "approved" && l.start_date >= yearStart);
    const daysByType = approved.reduce<Record<string, number>>((acc, l) => { acc[l.leave_type] = (acc[l.leave_type] ?? 0) + leaveDays(l.start_date, l.end_date); return acc; }, {});
    return { id: m.id, name: (m.profiles as { full_name?: string } | null)?.full_name ?? "—", total: Object.values(daysByType).reduce((a, b) => a + b, 0), byType: daysByType };
  }).filter((b) => b.total > 0).sort((a, b) => b.total - a.total);

  const rangeLinks = Object.entries(RANGES).map(([key, n]) => ({ key, label: `Next ${n} days`, active: rangeKey === key }));

  return (
    <div className="staff-page hr-page">
      <StaffPageHeader eyebrow="People" title="Staff scheduling" description={`Roster and leave — showing ${from} to ${to}.`} />

      <section aria-label="HR totals" className="billing-summary">
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--blue"><CalendarDays aria-hidden="true" /></span><span className="billing-metric__label">Shifts</span><strong>{filteredShifts.length}</strong><small>In selected range</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--amber"><Users aria-hidden="true" /></span><span className="billing-metric__label">Pending leave</span><strong>{pendingLeave}</strong><small>Awaiting review</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--teal"><CircleCheck aria-hidden="true" /></span><span className="billing-metric__label">On leave today</span><strong>{onLeaveToday}</strong><small>Approved &amp; current</small></article>
      </section>

      <SoftGetForm className="billing-invoice-tools">
        <label className="billing-status-filter"><span className="sr-only">Filter shifts by staff</span><AutoSubmitSelect defaultValue={staffFilter} name="staff"><option value="">All staff</option>{memberships.map((m: { id: string; profiles?: { full_name?: string; email?: string } | null }) => <option key={m.id} value={m.id}>{(m.profiles as { full_name?: string; email?: string } | null)?.full_name ?? (m.profiles as { email?: string } | null)?.email}</option>)}</AutoSubmitSelect></label>
        <label className="billing-status-filter"><span className="sr-only">Filter leave by status</span><AutoSubmitSelect defaultValue={leaveStatusFilter} name="leave_status"><option value="all">All leave</option>{LEAVE_STATUSES.map((s) => <option key={s} value={s}>{LEAVE_STATUS_LABELS[s]}</option>)}</AutoSubmitSelect></label>
        <input type="hidden" name="range" value={rangeKey} />
        {(staffFilter || leaveStatusFilter !== "all") ? <Link className="billing-clear-filter" href={`/staff/hr?range=${rangeKey}`}>Clear</Link> : null}
      </SoftGetForm>

      <div className="billing-invoice-tools" role="group" aria-label="Roster range">
        {rangeLinks.map((r) => <Link key={r.key} className={`btn btn--compact ${r.active ? "btn--primary" : "btn--secondary"}`} href={`/staff/hr?range=${r.key}${staffFilter ? `&staff=${staffFilter}` : ""}`}>{r.label}</Link>)}
      </div>

      <div className="hr-workspace">
        <div className="hr-workspace__forms">
          {canManage ? <section className="staff-panel hr-panel">
            <div className="staff-panel__header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".75rem" }}><div><h2>Schedule a shift</h2><p>Add a staff member to the roster.</p></div><ShiftDialog memberships={memberships as never} facilities={facilities as never} /></div>
          </section> : null}
          <section className="staff-panel hr-panel">
            <div className="staff-panel__header"><div><h2>Request leave</h2><p>Submit a leave request for review.</p></div></div>
            <LeaveRequestForm />
          </section>
          {balances.length ? <section className="staff-panel hr-panel">
            <div className="staff-panel__header"><div><h2>Leave balances</h2><p>Approved days this year</p></div></div>
            <div className="staff-table-wrap"><table className="staff-table">
              <thead><tr><th>Staff</th><th className="staff-col-amount">Days</th><th>Breakdown</th></tr></thead>
              <tbody>
                {balances.map((b) => <tr key={b.id}><td>{b.name}</td><td className="staff-col-amount"><strong>{b.total}</strong></td><td>{Object.entries(b.byType).map(([t, d]) => `${LEAVE_TYPE_LABELS[t] ?? t}: ${d}`).join(" · ")}</td></tr>)}
              </tbody>
            </table></div>
          </section> : null}
        </div>
        <div className="hr-workspace__records">
          <section className="staff-panel hr-panel">
            <div className="staff-panel__header"><div><h2>Upcoming shifts</h2><p>Roster for the selected range</p></div><span className="staff-table-sub">{filteredShifts.length} scheduled</span></div>
            <div className="staff-table-wrap"><table className="staff-table">
              <thead><tr><th>Date</th><th>Staff</th><th>Time</th><th>Role</th><th>Facility</th>{canManage ? <th /> : null}</tr></thead>
              <tbody>
                {filteredShifts.length === 0 ? <tr><td colSpan={6} className="staff-table-empty">No shifts scheduled in this range.</td></tr> :
                  filteredShifts.map((shift) => {
                    const member = shift.staff_memberships as { profiles?: { full_name?: string } | null } | null;
                    return <tr key={shift.id}><td>{shift.shift_date}</td><td>{member?.profiles?.full_name ?? "-"}</td><td>{shift.start_time} - {shift.end_time}</td><td>{shift.role_on_duty ?? "-"}</td><td>{(shift.facilities as { name?: string } | null)?.name ?? "-"}</td>{canManage ? <td><ShiftDialog memberships={memberships as never} facilities={facilities as never} shift={shift} trigger={<button className="btn btn--secondary btn--compact" type="button">Edit</button>} /></td> : null}</tr>;
                  })}
              </tbody>
            </table></div>
          </section>
          <section className="staff-panel hr-panel">
            <div className="staff-panel__header"><div><h2>Leave requests</h2><p>Review staff availability requests.</p></div><span className="staff-table-sub">{filteredLeave.filter((l) => l.status === "pending").length} pending</span></div>
            {filteredLeave.length === 0 ? <p className="staff-table-empty">No leave requests{leaveStatusFilter !== "all" ? " for this filter" : ""}.</p> : (
              <div className="staff-table-wrap"><table className="staff-table">
                <thead><tr><th>Staff</th><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {filteredLeave.map((l) => {
                    const member = l.staff_memberships as { profiles?: { full_name?: string } | null } | null;
                    const isMine = l.staff_membership_id === me;
                    return <tr key={l.id}><td>{member?.profiles?.full_name ?? "-"}{isMine ? <span className="staff-table-sub"> (you)</span> : null}</td><td>{LEAVE_TYPE_LABELS[l.leave_type] ?? l.leave_type}</td><td>{l.start_date} to {l.end_date}</td><td>{leaveDays(l.start_date, l.end_date)}</td><td>{l.reason ?? "-"}{l.review_notes ? <span className="staff-table-sub"> · {l.review_notes}</span> : null}</td><td><span className={`staff-status ${STATUS_TONE[l.status] ?? ""}`}>{LEAVE_STATUS_LABELS[l.status] ?? l.status}</span></td><td><div style={{ display: "flex", gap: ".4rem", flexWrap: "wrap" }}>{canManage && l.status === "pending" ? <LeaveReviewDialog leave={l} /> : null}{isMine && l.status === "pending" ? <LeaveCancelButton leaveId={l.id} /> : null}</div></td></tr>;
                  })}
                </tbody>
              </table></div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
