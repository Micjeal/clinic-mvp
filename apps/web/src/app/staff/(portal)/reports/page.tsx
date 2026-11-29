import { Activity, CalendarDays, ChartColumn, Clock3, Download, Wallet } from "lucide-react";
import Link from "next/link";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { StaffKpiCard, StaffPageHeader } from "@/features/staff/components/staff-content";
import { ActivityChart, AppointmentStatusChart, DebtorAgingChart, QueueStageChart, ReportPanel } from "@/features/reports/components/report-visuals";
import { getOperationalReports, type ReportRange } from "@/server/services/reports.service";
import { getStaffPortalContext } from "@/server/services/staff-portal.service";
import { AuthorizationError } from "@/server/errors";

export const metadata = { title: "Reports" };

const ranges: ReportRange[] = [7, 30, 90];

function parseRange(value?: string | string[]): ReportRange {
  const candidate = Number(Array.isArray(value) ? value[0] : value);
  return ranges.includes(candidate as ReportRange) ? candidate as ReportRange : 7;
}

function money(value: number) {
  return `${Math.round(value).toLocaleString("en-UG")} UGX`;
}

function rangeDate(value: string) {
  return new Date(`${value}T12:00:00Z`).toLocaleDateString("en-UG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string | string[] }> }) {
  const params = await searchParams;
  const range = parseRange(params.range);
  let report;
  let context;
  try {
    context = await getStaffPortalContext();
    report = await getOperationalReports(context.timezone, range);
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }

  const generatedAt = new Intl.DateTimeFormat("en-UG", { timeZone: context.timezone, dateStyle: "medium", timeStyle: "short" }).format(new Date());
  const workItems = [
    { label: "Lab orders pending", value: report.labPending, href: "/staff/lab" },
    { label: "Imaging pending", value: report.imagingPending, href: "/staff/radiology" },
    { label: "Insurance claims open", value: report.openClaims, href: "/staff/insurance" },
    { label: "Active admissions", value: report.admissionsActive, href: "/staff/wards" },
    { label: "Registered patients", value: report.patientsTotal, href: "/staff/patients" },
  ];

  return <div className="staff-page staff-reports">
    <StaffPageHeader
      eyebrow={`${context.organization} · Management`}
      title="Reports"
      description="A clear view of clinic activity, patient flow and outstanding revenue."
      actions={<Link className="btn btn-primary" href={`/staff/reports/export?range=${range}`}><Download aria-hidden="true" />Export CSV</Link>}
    />

    <div className="reports-toolbar">
      <div className="reports-range" aria-label="Reporting period">
        <span>Period</span>
        {ranges.map((days) => <Link aria-current={range === days ? "page" : undefined} className={range === days ? "is-active" : ""} href={`/staff/reports?range=${days}`} key={days}>{days} days</Link>)}
      </div>
      <p><Clock3 aria-hidden="true" />{rangeDate(report.firstDay)} – {rangeDate(report.today)} <span>· Updated {generatedAt}</span></p>
    </div>

    <section aria-label="Report summary" className="reports-summary">
      <StaffKpiCard icon={CalendarDays} label="Appointments today" value={report.appointmentsToday} hint={`${report.appointmentsInRange} in selected period`} tone="blue" href="/staff/appointments" />
      <StaffKpiCard icon={Activity} label="Encounters today" value={report.encountersToday} hint={`${report.encountersTotal} recorded overall`} tone="teal" href="/staff/triage" />
      <StaffKpiCard icon={Wallet} label="Revenue collected to date" value={money(report.revenueCollected)} hint="Paid invoice totals · all time" tone="green" href="/staff/billing" />
      <StaffKpiCard icon={ChartColumn} label="Outstanding balance" value={money(report.revenueOutstanding)} hint="Current issued invoices" tone="amber" href="/staff/billing" />
    </section>

    <section className="reports-workload" aria-label="Operational workload">
      {workItems.map((item) => <Link className="reports-workload__item" href={item.href} key={item.label}>
        <span>{item.label}</span><strong>{item.value.toLocaleString()}</strong>
      </Link>)}
    </section>

    <div className="reports-grid">
      <ReportPanel className="reports-panel--wide" eyebrow="Volume" title="Appointments and encounters" action={<span className="reports-period-tag">Last {range} days</span>}>
        <ActivityChart data={report.activity} range={range} />
      </ReportPanel>
      <ReportPanel eyebrow="Appointments" title="Status breakdown" action={<Link className="staff-panel-link" href="/staff/appointments">Open list →</Link>}>
        <AppointmentStatusChart data={report.appointmentStatuses} />
      </ReportPanel>
      <ReportPanel eyebrow="Patient flow" title="Active queue" action={<Link className="staff-panel-link" href="/staff/queue">Open queue →</Link>}>
        <QueueStageChart data={report.queueStages} />
      </ReportPanel>
      <ReportPanel className="reports-panel--wide" eyebrow="Finance" title="Outstanding balance aging" action={<Link className="staff-panel-link" href="/staff/billing">Billing →</Link>}>
        <p className="reports-panel__intro">Open invoice balances grouped by age. Review older balances first.</p>
        <DebtorAgingChart data={report.debtorAging} />
      </ReportPanel>
    </div>
  </div>;
}
