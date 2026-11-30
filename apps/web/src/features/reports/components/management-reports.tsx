"use client";

import { Activity, ArrowUpRight, CalendarDays, CheckCircle2, Clock3, Download, FileText, FlaskConical, Receipt, ScanLine, UserRound, Users, Wallet, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type ActivityBucket = { date: string; endDate: string; appointments: number; encounters: number };
type StatusCount = { status: string; count: number };
type DrawerAppointment = { id: string; scheduledStart: string; status: string; reason: string | null; patientName: string; patientNumber: string | null };
type DrawerQueueEntry = { id: string; status: string; priority: string; checkedInAt: string; patientName: string; patientNumber: string | null; department: string | null };

type ReportData = {
  range: number;
  firstDay: string;
  today: string;
  appointmentsToday: number;
  appointmentsInRange: number;
  encountersToday: number;
  encountersTotal: number;
  revenueCollected: number;
  revenueOutstanding: number;
  openClaims: number;
  labPending: number;
  imagingPending: number;
  admissionsActive: number;
  patientsTotal: number;
  queueActive: number;
  activity: ActivityBucket[];
  appointmentStatuses: StatusCount[];
  queueStages: StatusCount[];
  debtorAging: { current: number; days30: number; days60: number; days90: number };
  recentAppointments: DrawerAppointment[];
  queueDetails: DrawerQueueEntry[];
};

type Props = {
  organization: string;
  timeZone: string;
  generatedAt: string;
  report: ReportData;
  exportUrl: string;
};

const STAGE_LABELS: Record<string, string> = {
  waiting_triage: "Waiting for triage",
  in_triage: "In triage",
  waiting_clinician: "Ready for clinician",
  with_clinician: "With clinician",
};

const APPOINTMENT_LABELS: Record<string, string> = {
  scheduled: "Scheduled",
  confirmed: "Confirmed",
  checked_in: "Checked in",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No show",
};

function money(value: number) {
  return `${Math.round(value).toLocaleString("en-UG")} UGX`;
}

function dayLabel(dateKey: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-UG", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(new Date(`${dateKey}T12:00:00Z`));
}

function dateOnly(dateKey: string) {
  return new Date(`${dateKey}T12:00:00Z`).toLocaleDateString("en-UG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function statusLabel(status: string) {
  return APPOINTMENT_LABELS[status] ?? status.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  const points = values.map((value, index) => {
    const x = values.length === 1 ? 50 : (index / (values.length - 1)) * 100;
    const y = 30 - (value / max) * 26;
    return `${x},${y}`;
  }).join(" ");
  return <svg aria-hidden="true" className="mgmt-spark" preserveAspectRatio="none" viewBox="0 0 100 32">
    <polyline fill="none" points={points} stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" />
  </svg>;
}

function VolumeChart({ data, range, timeZone }: { data: ActivityBucket[]; range: number; timeZone: string }) {
  const [hidden, setHidden] = useState<{ appointments: boolean; encounters: boolean }>({ appointments: false, encounters: false });
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((bucket) => Math.max(bucket.appointments, bucket.encounters)));
  const axisMax = Math.max(1, Math.ceil(max / 2) * 2);
  const gridValues = [0, 1, 2, 3, 4].map((index) => Math.round((axisMax / 4) * index));
  const toggle = (key: "appointments" | "encounters") => setHidden((current) => ({ ...current, [key]: !current[key] }));

  return <>
    <div className="mgmt-chart-legend">
      <button aria-pressed={!hidden.appointments} className={hidden.appointments ? "is-off" : ""} onClick={() => toggle("appointments")} type="button"><i className="mgmt-dot mgmt-dot--navy" />Appointments</button>
      <button aria-pressed={!hidden.encounters} className={hidden.encounters ? "is-off" : ""} onClick={() => toggle("encounters")} type="button"><i className="mgmt-dot mgmt-dot--teal" />Encounters</button>
    </div>
    <div className="mgmt-volume">
      <div className="mgmt-volume__axis" aria-hidden="true">{[...gridValues].reverse().map((value) => <span key={value}>{value}</span>)}</div>
      <div className="mgmt-volume__plot">
        <div aria-hidden="true" className="mgmt-volume__grid">{gridValues.map((value) => <i key={value} style={{ bottom: `${(value / axisMax) * 100}%` }} />)}</div>
        {data.map((bucket, index) => {
          const total = (hidden.appointments ? 0 : bucket.appointments) + (hidden.encounters ? 0 : bucket.encounters);
          return <div className="mgmt-volume__col" key={bucket.date} onMouseEnter={() => setHover(index)} onMouseLeave={() => setHover(null)}>
            {hover === index ? <div className="mgmt-volume__tooltip" role="tooltip">
              <strong>{dayLabel(bucket.date, timeZone)}{bucket.endDate !== bucket.date ? ` – ${dayLabel(bucket.endDate, timeZone)}` : ""}</strong>
              {!hidden.appointments ? <span><i className="mgmt-dot mgmt-dot--navy" />{bucket.appointments} appointment{bucket.appointments === 1 ? "" : "s"}</span> : null}
              {!hidden.encounters ? <span><i className="mgmt-dot mgmt-dot--teal" />{bucket.encounters} encounter{bucket.encounters === 1 ? "" : "s"}</span> : null}
              {total === 0 ? <span className="mgmt-volume__tooltip-empty">No activity</span> : null}
            </div> : null}
            <div className="mgmt-volume__bars">
              {!hidden.appointments ? <span className="mgmt-bar mgmt-bar--navy" style={{ height: `${Math.max(bucket.appointments > 0 ? 4 : 0, (bucket.appointments / axisMax) * 100)}%` }} /> : null}
              {!hidden.encounters ? <span className="mgmt-bar mgmt-bar--teal" style={{ height: `${Math.max(bucket.encounters > 0 ? 4 : 0, (bucket.encounters / axisMax) * 100)}%` }} /> : null}
            </div>
            <span className="mgmt-volume__label">{range <= 14 ? new Intl.DateTimeFormat("en-UG", { timeZone: "UTC", weekday: "short" }).format(new Date(`${bucket.date}T12:00:00Z`)) : dateOnly(bucket.date).replace(/, \d{4}$/, "")}</span>
          </div>;
        })}
      </div>
    </div>
  </>;
}

function Drawer({ title, eyebrow, onClose, children }: { title: string; eyebrow: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return <div className="mgmt-drawer-root">
    <button aria-label="Close panel" className="mgmt-drawer__backdrop" onClick={onClose} type="button" />
    <aside aria-label={title} className="mgmt-drawer" role="dialog">
      <header className="mgmt-drawer__header">
        <div><p className="mgmt-eyebrow">{eyebrow}</p><h2>{title}</h2></div>
        <button aria-label="Close" className="mgmt-drawer__close" onClick={onClose} type="button"><X aria-hidden="true" /></button>
      </header>
      <div className="mgmt-drawer__body">{children}</div>
    </aside>
  </div>;
}

export function ManagementReports({ organization, timeZone, generatedAt, report, exportUrl }: Props) {
  const [drawer, setDrawer] = useState<"appointments" | "queue" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const appointmentTotal = report.appointmentStatuses.reduce((sum, item) => sum + item.count, 0);
  const sortedStatuses = useMemo(() => [...report.appointmentStatuses].sort((a, b) => b.count - a.count), [report.appointmentStatuses]);
  const maxStatus = Math.max(1, ...sortedStatuses.map((item) => item.count));
  const queueTotal = report.queueStages.reduce((sum, item) => sum + item.count, 0);
  const lastNonEmptyStage = [...report.queueStages].map((stage, index) => ({ stage, index })).filter(({ stage }) => stage.count > 0).pop()?.index ?? -1;

  const agingBuckets = [
    { label: "0–30 days", value: report.debtorAging.current, tone: "teal" },
    { label: "31–60 days", value: report.debtorAging.days30, tone: "amber" },
    { label: "61–90 days", value: report.debtorAging.days60, tone: "orange" },
    { label: "Over 90 days", value: report.debtorAging.days90, tone: "red" },
  ];
  const agingTotal = agingBuckets.reduce((sum, bucket) => sum + bucket.value, 0);
  const collectionRate = agingTotal === 0 ? 100 : Math.round((report.revenueCollected / (report.revenueCollected + agingTotal)) * 100);
  const settled = report.revenueOutstanding <= 0;

  const workItems = [
    { label: "Lab orders pending", value: report.labPending, icon: FlaskConical, href: "/staff/lab", hot: true },
    { label: "Imaging pending", value: report.imagingPending, icon: ScanLine, href: "/staff/radiology", hot: true },
    { label: "Insurance claims open", value: report.openClaims, icon: FileText, href: "/staff/insurance", hot: true },
    { label: "Active admissions", value: report.admissionsActive, icon: UserRound, href: "/staff/wards", hot: true },
    { label: "Registered patients", value: report.patientsTotal, icon: Users, href: "/staff/patients", hot: false },
  ];

  const sparkAppointments = report.activity.map((bucket) => bucket.appointments);
  const sparkEncounters = report.activity.map((bucket) => bucket.encounters);

  const exportCsv = () => {
    window.open(exportUrl, "_blank", "noopener");
    setToast("Report exported — check your downloads.");
    window.setTimeout(() => setToast(null), 3200);
  };

  return <div className="staff-page mgmt-reports">
    <header className="mgmt-header">
      <div className="mgmt-header__title">
        <p className="mgmt-eyebrow">{organization} · Management</p>
        <h1>Reports</h1>
        <p className="mgmt-header__sub">A clear view of clinic activity, patient flow and outstanding revenue.</p>
      </div>
      <div className="mgmt-header__controls">
        <div className="mgmt-segmented" aria-label="Reporting period">
          {[7, 30, 90].map((days) => <Link aria-current={report.range === days ? "page" : undefined} className={report.range === days ? "is-active" : ""} href={`/staff/reports?range=${days}`} key={days}>{days} days</Link>)}
        </div>
        <div className="mgmt-header__meta">
          <span className="mgmt-live"><i aria-hidden="true" />{dateOnly(report.firstDay)} – {dateOnly(report.today)}</span>
          <span className="mgmt-updated"><Clock3 aria-hidden="true" />Updated {generatedAt}</span>
        </div>
        <button className="mgmt-export" onClick={exportCsv} type="button"><Download aria-hidden="true" />Export CSV</button>
      </div>
    </header>

    <section aria-label="Key metrics" className="mgmt-kpis">
      <article className="mgmt-kpi">
        <span className="mgmt-kpi__icon mgmt-kpi__icon--blue"><CalendarDays aria-hidden="true" /></span>
        <div className="mgmt-kpi__body"><span className="mgmt-kpi__label">Appointments today</span><strong>{report.appointmentsToday}</strong><small>{report.appointmentsInRange} in selected period</small></div>
        <Sparkline color="#0F172A" values={sparkAppointments} />
      </article>
      <article className="mgmt-kpi">
        <span className="mgmt-kpi__icon mgmt-kpi__icon--teal"><Activity aria-hidden="true" /></span>
        <div className="mgmt-kpi__body"><span className="mgmt-kpi__label">Encounters today</span><strong>{report.encountersToday}</strong><small>{report.encountersTotal} recorded overall</small></div>
        <Sparkline color="#0D9488" values={sparkEncounters} />
      </article>
      <article className="mgmt-kpi">
        <span className="mgmt-kpi__icon mgmt-kpi__icon--green"><Wallet aria-hidden="true" /></span>
        <div className="mgmt-kpi__body"><span className="mgmt-kpi__label">Revenue collected to date</span><strong>{money(report.revenueCollected)}</strong><small>Paid invoice totals · all time</small></div>
      </article>
      <article className="mgmt-kpi">
        <span className="mgmt-kpi__icon mgmt-kpi__icon--slate"><Receipt aria-hidden="true" /></span>
        <div className="mgmt-kpi__body"><span className="mgmt-kpi__label">Outstanding balance</span><strong>{money(report.revenueOutstanding)}</strong><small>Current issued invoices</small>{settled ? <em className="mgmt-kpi__badge mgmt-kpi__badge--green">Settled</em> : <em className="mgmt-kpi__badge mgmt-kpi__badge--amber">Open</em>}</div>
      </article>
    </section>

    <section aria-label="Operational workload" className="mgmt-ops">
      {workItems.map((item) => {
        const Icon = item.icon;
        return <Link className={`mgmt-ops__item${item.hot && item.value > 0 ? " is-hot" : ""}`} href={item.href} key={item.label}>
          <span className="mgmt-ops__label"><Icon aria-hidden="true" />{item.label}</span>
          <strong>{item.value.toLocaleString("en-UG")}</strong>
        </Link>;
      })}
    </section>

    <section className="mgmt-card mgmt-volume-card">
      <header className="mgmt-card__header">
        <div><p className="mgmt-eyebrow">Volume</p><h2>Appointments and encounters</h2></div>
        <span className="mgmt-period-tag">Last {report.range} days</span>
      </header>
      <VolumeChart data={report.activity} range={report.range} timeZone={timeZone} />
    </section>

    <div className="mgmt-split">
      <section className="mgmt-card">
        <header className="mgmt-card__header">
          <div><p className="mgmt-eyebrow">Appointments</p><h2>Status breakdown</h2></div>
          <button className="mgmt-link" onClick={() => setDrawer("appointments")} type="button">Open list <ArrowUpRight aria-hidden="true" /></button>
        </header>
        {appointmentTotal === 0 ? <p className="mgmt-empty">No appointments in the selected period.</p> : <>
          <div aria-hidden="true" className="mgmt-stacked">
            {sortedStatuses.map((item, index) => <span key={item.status} className={`mgmt-stacked__seg mgmt-stacked__seg--${index % 4}`} style={{ width: `${(item.count / appointmentTotal) * 100}%` }} />)}
          </div>
          <ul className="mgmt-breakdown">
            {sortedStatuses.map((item, index) => <li key={item.status}>
              <span className="mgmt-breakdown__label"><i className={`mgmt-dot mgmt-dot--s${index % 4}`} />{statusLabel(item.status)}</span>
              <span className="mgmt-breakdown__track"><span style={{ width: `${(item.count / maxStatus) * 100}%` }} /></span>
              <strong>{item.count}</strong>
              <small>{Math.round((item.count / appointmentTotal) * 100)}%</small>
            </li>)}
          </ul>
        </>}
      </section>

      <section className="mgmt-card">
        <header className="mgmt-card__header">
          <div><p className="mgmt-eyebrow">Patient flow</p><h2>Active queue</h2></div>
          <button className="mgmt-link" onClick={() => setDrawer("queue")} type="button">Open queue <ArrowUpRight aria-hidden="true" /></button>
        </header>
        {queueTotal === 0 ? <p className="mgmt-empty">No patients currently in the queue.</p> : <ol className="mgmt-pipeline">
          {report.queueStages.map((stage, index) => {
            const active = stage.count > 0;
            const pulsing = active && index === lastNonEmptyStage;
            return <li className={`mgmt-pipeline__stage${active ? " is-active" : ""}${pulsing ? " is-pulsing" : ""}`} key={stage.status}>
              <span className="mgmt-pipeline__dot" aria-hidden="true" />
              <span className="mgmt-pipeline__label">{STAGE_LABELS[stage.status] ?? statusLabel(stage.status)}</span>
              <strong>{stage.count}</strong>
            </li>;
          })}
        </ol>}
        <p className="mgmt-card__foot">{queueTotal} patient{queueTotal === 1 ? "" : "s"} in the active care flow</p>
      </section>
    </div>

    <section className="mgmt-card mgmt-aging">
      <header className="mgmt-card__header">
        <div><p className="mgmt-eyebrow">Finance</p><h2>Outstanding balance aging</h2><p className="mgmt-card__sub">Open invoice balances grouped by age. Review older balances first.</p></div>
        <Link className="mgmt-link" href="/staff/billing">Billing <ArrowUpRight aria-hidden="true" /></Link>
      </header>
      <div className="mgmt-aging__grid">
        <div className="mgmt-collection">
          <span className="mgmt-collection__rate">{collectionRate}%</span>
          <span className="mgmt-collection__label">Collection rate</span>
          <p>{settled ? "All issued invoices are settled" : `${money(agingTotal)} still outstanding across ${agingBuckets.filter((bucket) => bucket.value > 0).length} age bucket${agingBuckets.filter((bucket) => bucket.value > 0).length === 1 ? "" : "s"}`}</p>
          {settled ? <em className="mgmt-kpi__badge mgmt-kpi__badge--green"><CheckCircle2 aria-hidden="true" />Settled</em> : null}
        </div>
        <ul className="mgmt-aging__rows">
          {agingBuckets.map((bucket) => <li key={bucket.label}>
            <span className="mgmt-aging__label">{bucket.label}</span>
            <span className="mgmt-aging__track"><span className={`mgmt-aging__fill mgmt-aging__fill--${bucket.tone}`} style={{ width: `${agingTotal === 0 ? 0 : Math.max(bucket.value > 0 ? 3 : 0, (bucket.value / agingTotal) * 100)}%` }} /></span>
            <strong>{money(bucket.value)}</strong>
          </li>)}
        </ul>
      </div>
    </section>

    {drawer === "appointments" ? <Drawer eyebrow="Appointments" onClose={() => setDrawer(null)} title="Recent appointments">
      {report.recentAppointments.length === 0 ? <p className="mgmt-empty">No appointments found.</p> : <ul className="mgmt-drawer__list">
        {report.recentAppointments.map((appointment) => <li key={appointment.id}>
          <span className="mgmt-drawer__avatar" aria-hidden="true">{appointment.patientName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
          <span className="mgmt-drawer__main">
            <strong>{appointment.patientName}</strong>
            <small>{appointment.reason ?? "General visit"}{appointment.patientNumber ? ` · ${appointment.patientNumber}` : ""}</small>
            <small>{new Intl.DateTimeFormat("en-UG", { timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(appointment.scheduledStart))}</small>
          </span>
          <em className={`mgmt-status mgmt-status--${appointment.status}`}>{statusLabel(appointment.status)}</em>
        </li>)}
      </ul>}
    </Drawer> : null}

    {drawer === "queue" ? <Drawer eyebrow="Patient flow" onClose={() => setDrawer(null)} title="Active queue">
      {report.queueDetails.length === 0 ? <p className="mgmt-empty">Queue is empty right now.</p> : <ul className="mgmt-drawer__list">
        {report.queueDetails.map((entry) => <li key={entry.id}>
          <span className="mgmt-drawer__avatar mgmt-drawer__avatar--queue" aria-hidden="true">{entry.patientName.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>
          <span className="mgmt-drawer__main">
            <strong>{entry.patientName}</strong>
            <small>{entry.department ?? "General"}{entry.patientNumber ? ` · ${entry.patientNumber}` : ""}</small>
            <small>Checked in {new Intl.DateTimeFormat("en-UG", { timeZone, hour: "2-digit", minute: "2-digit" }).format(new Date(entry.checkedInAt))}</small>
          </span>
          <em className="mgmt-status mgmt-status--queue">{STAGE_LABELS[entry.status] ?? statusLabel(entry.status)}</em>
        </li>)}
      </ul>}
    </Drawer> : null}

    {toast ? <div className="mgmt-toast" role="status"><CheckCircle2 aria-hidden="true" />{toast}</div> : null}
  </div>;
}
