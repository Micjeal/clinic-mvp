import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { appointmentStatusLabel } from "@clinic/shared";

export type ReportActivityBin = { date: string; endDate: string; appointments: number; encounters: number };
export type ReportCount = { status: string; count: number };
export type AgingBuckets = { current: number; days30: number; days60: number; days90: number };

function dayLabel(date: string, range: number) {
  const value = new Date(`${date}T12:00:00Z`);
  return value.toLocaleDateString("en-UG", range === 7 ? { weekday: "short", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" });
}

export function ActivityChart({ data, range }: { data: ReportActivityBin[]; range: number }) {
  const max = Math.max(1, ...data.flatMap((item) => [item.appointments, item.encounters]));
  const hasActivity = data.some((item) => item.appointments > 0 || item.encounters > 0);
  const description = data.map((item) => `${item.date}: ${item.appointments} appointments, ${item.encounters} encounters`).join("; ");
  return <div className="reports-activity" role="img" aria-label={`Appointments and encounters over the last ${range} days. ${description}`}>
    <div className="reports-activity__plot" style={{ "--report-bins": data.length } as CSSProperties}>
      {data.map((item) => <div className="reports-activity__column" key={item.date} title={`${item.date}${item.endDate !== item.date ? ` to ${item.endDate}` : ""}: ${item.appointments} appointments, ${item.encounters} encounters`}>
        <div className="reports-activity__bars">
          <span className="reports-activity__bar reports-activity__bar--appointments" style={{ height: `${item.appointments ? Math.max(3, (item.appointments / max) * 100) : 0}%` }} />
          <span className="reports-activity__bar reports-activity__bar--encounters" style={{ height: `${item.encounters ? Math.max(3, (item.encounters / max) * 100) : 0}%` }} />
        </div>
        <span className="reports-activity__label">{dayLabel(item.date, range)}</span>
      </div>)}
    </div>
    {!hasActivity ? <p className="reports-empty">No appointments or encounters recorded in this period.</p> : null}
    <ul className="reports-legend" aria-hidden="true"><li><span className="reports-legend__swatch reports-legend__swatch--appointments" />Appointments</li><li><span className="reports-legend__swatch reports-legend__swatch--encounters" />Encounters</li></ul>
    <ul className="sr-only">{data.map((item) => <li key={item.date}>{item.date}{item.endDate !== item.date ? ` to ${item.endDate}` : ""}: {item.appointments} appointments and {item.encounters} encounters</li>)}</ul>
  </div>;
}

const queueLabels: Record<string, string> = {
  waiting_triage: "Waiting for triage",
  in_triage: "In triage",
  waiting_clinician: "Ready for clinician",
  with_clinician: "With clinician",
};

export function QueueStageChart({ data }: { data: ReportCount[] }) {
  const max = Math.max(1, ...data.map((item) => item.count));
  return <div className="reports-count-list">
    {data.map((item) => <Link className="reports-count-row" href="/staff/queue" key={item.status}>
      <span className="reports-count-row__label">{queueLabels[item.status] ?? item.status}</span>
      <span className="reports-count-row__track"><span style={{ width: `${(item.count / max) * 100}%` }} /></span>
      <strong>{item.count}</strong>
    </Link>)}
  </div>;
}

export function AppointmentStatusChart({ data }: { data: ReportCount[] }) {
  const max = Math.max(1, ...data.map((item) => item.count));
  const sorted = [...data].sort((a, b) => b.count - a.count);
  return <div className="reports-count-list">
    {sorted.length ? sorted.map((item) => <Link className="reports-count-row" href={`/staff/appointments?status=${encodeURIComponent(item.status)}`} key={item.status}>
      <span className="reports-count-row__label">{appointmentStatusLabel(item.status)}</span>
      <span className="reports-count-row__track"><span className={`reports-count-row__fill reports-count-row__fill--${item.status}`} style={{ width: `${(item.count / max) * 100}%` }} /></span>
      <strong>{item.count}</strong>
    </Link>) : <p className="reports-empty">No appointments in this period.</p>}
  </div>;
}

const agingLabels: Array<{ key: keyof AgingBuckets; label: string }> = [
  { key: "current", label: "0–30 days" },
  { key: "days30", label: "31–60 days" },
  { key: "days60", label: "61–90 days" },
  { key: "days90", label: "Over 90 days" },
];

export function DebtorAgingChart({ data }: { data: AgingBuckets }) {
  const max = Math.max(1, ...agingLabels.map(({ key }) => data[key]));
  return <div className="reports-count-list reports-count-list--aging">
    {agingLabels.map(({ key, label }) => <Link className="reports-count-row" href="/staff/billing" key={key}>
      <span className="reports-count-row__label">{label}</span>
      <span className="reports-count-row__track"><span className="reports-count-row__fill reports-count-row__fill--aging" style={{ width: `${(data[key] / max) * 100}%` }} /></span>
      <strong>{data[key].toLocaleString()} <small>UGX</small></strong>
    </Link>)}
  </div>;
}

export function ReportPanel({ eyebrow, title, action, children, className = "" }: { eyebrow: string; title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`staff-panel reports-panel ${className}`.trim()}>
    <header className="reports-panel__header"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div>{action}</header>
    {children}
  </section>;
}
