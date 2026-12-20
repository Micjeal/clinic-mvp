"use client";

import { Activity, ArrowDownLeft, ArrowUpRight, CalendarDays, ClipboardList, Download, FileText, Plus, Search, SlidersHorizontal, Wallet } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { InvoiceWorkspaceDialog } from "@/features/billing/components/invoice-workspace-dialog";

type Payment = {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  patientName: string;
  patientNumber: string;
  amount: number;
  currencyCode: string;
  date: string;
  method: string;
  status: string;
};

type FinanceData = {
  year: number;
  period: "year" | "12m";
  periodLabel: string;
  currencyCode: string;
  canReadBilling: boolean;
  canReadExpenses: boolean;
  collected: number;
  recordedExpenses: number | null;
  outstanding: number | null;
  balanceAfterExpenses: number | null;
  monthly: { month: number; label: string; collected: number }[];
  recentPayments: Payment[];
};

type SummaryProps = {
  name: string;
  finance: FinanceData;
  operations: { appointmentsToday: number; queueActive: number; labPending: number; imagingPending: number; patientsTotal: number };
  timeZone: string;
  canCreateInvoice: boolean;
  canReadExpenses: boolean;
  canReadAppointments: boolean;
  canReadQueue: boolean;
  canReadLab: boolean;
  canReadRadiology: boolean;
};

const tabs = [
  { label: "Summary", target: "summary-overview" },
  { label: "Cashflow", target: "cash-breakdown" },
  { label: "Transactions", target: "recent-activity" },
  { label: "Clinic operations", target: "clinic-operations" },
];

function money(value: number, currencyCode: string, compact = false) {
  try {
    return new Intl.NumberFormat("en-UG", {
      style: "currency", currency: currencyCode, maximumFractionDigits: 0,
      ...(compact ? { notation: "compact" as const, maximumSignificantDigits: 3 } : {}),
    }).format(value);
  } catch {
    return `${currencyCode} ${Math.round(value).toLocaleString("en-UG")}`;
  }
}

function paymentStatus(status: string) {
  if (status === "completed") return { label: "Completed", tone: "success" };
  if (status === "pending") return { label: "Pending", tone: "warning" };
  if (status === "refunded") return { label: "Refunded", tone: "neutral" };
  return { label: status === "void" ? "Voided" : "Failed", tone: "danger" };
}

function SummaryTabs() {
  const [active, setActive] = useState(() => {
    if (typeof window === "undefined") return "summary-overview";
    const initialTarget = window.location.hash.slice(1);
    return tabs.some((tab) => tab.target === initialTarget) ? initialTarget : "summary-overview";
  });
  useEffect(() => {
    const sections = tabs.map((tab) => document.getElementById(tab.target)).filter((section): section is HTMLElement => section instanceof HTMLElement);
    if (!("IntersectionObserver" in window) || sections.length === 0) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActive(visible.target instanceof HTMLElement ? visible.target.id : "summary-overview");
    }, { rootMargin: "-18% 0px -58% 0px", threshold: [0, .2, .45, .7] });
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);
  return <nav aria-label="Summary sections" className="summary-tabs">
    {tabs.map((tab) => <a aria-current={active === tab.target ? "location" : undefined} className={active === tab.target ? "is-active" : ""} href={`#${tab.target}`} key={tab.target} onClick={() => setActive(tab.target)}>{tab.label}</a>)}
    <Link className="summary-tabs__reports" href="/staff/reports">Reports <ArrowUpRight aria-hidden="true" /></Link>
  </nav>;
}

function CashBreakdown({ data, currencyCode, periodLabel, available }: { data: FinanceData["monthly"]; currencyCode: string; periodLabel: string; available: boolean }) {
  const julyIndex = Math.max(0, data.findIndex((item) => item.label.startsWith("Jul")));
  const [selectedMonth, setSelectedMonth] = useState(julyIndex);
  const max = Math.max(1, ...data.map((item) => item.collected));
  const roughStep = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep || 1));
  const axisMax = Math.ceil(roughStep / magnitude) * magnitude * 4;
  const selected = data[selectedMonth] ?? { month: 7, collected: 0 };
  return <section className="summary-card summary-cash-card" id="cash-breakdown">
    <header className="summary-card__header">
      <div><p className="summary-eyebrow">Finance</p><h2>Cash breakdown</h2><p className="summary-card__sub">Completed payments by month</p></div>
      <span className="summary-period">{periodLabel}</span>
    </header>
    {!available ? <p className="summary-empty">Billing figures are not available for your account.</p> : data.length ? <>
      <div className="summary-chart-legend"><span><i aria-hidden="true" />Payments collected</span><strong>{selected.label} · {money(selected.collected, currencyCode)}</strong></div>
      <div className="summary-chart" role="group" aria-label={`Monthly payments collected, selected ${selected.label}`}>
        <div className="summary-chart__axis" aria-hidden="true">{[axisMax, axisMax * .75, axisMax * .5, axisMax * .25, 0].map((value, index) => <span key={index}>{money(value, currencyCode, true)}</span>)}</div>
        <div className="summary-chart__plot">
          <div aria-hidden="true" className="summary-chart__gridlines"><i /><i /><i /><i /><i /></div>
          {data.map((item, index) => {
            const height = max === 0 ? 0 : Math.max(item.collected > 0 ? 3 : 0, (item.collected / axisMax) * 100);
            return <button aria-label={`${item.label}: ${money(item.collected, currencyCode)}`} aria-pressed={selectedMonth === index} className={`summary-bar${selectedMonth === index ? " is-selected" : ""}`} key={item.month} onClick={() => setSelectedMonth(index)} onMouseEnter={() => setSelectedMonth(index)} style={{ "--bar-height": `${height}%` } as React.CSSProperties} type="button">
              <span className="summary-bar__tooltip"><b>{item.label}</b><strong>{money(item.collected, currencyCode)}</strong></span>
              <span className="summary-bar__fill" />
              <span className="summary-bar__label">{item.label}</span>
            </button>;
          })}
        </div>
      </div>
    </> : <p className="summary-empty">No payments recorded for the selected year.</p>}
  </section>;
}

function RecentActivity({ payments, currencyCode, timeZone, periodLabel, canReadBilling }: { payments: Payment[]; currencyCode: string; timeZone: string; periodLabel: string; canReadBilling: boolean }) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const visible = payments.filter((payment) => {
    const text = `${payment.invoiceNumber} ${payment.patientName} ${payment.patientNumber} ${payment.method}`.toLowerCase();
    return text.includes(search.trim().toLowerCase()) && (statusFilter === "all" || payment.status === statusFilter);
  });
  const allVisibleSelected = visible.length > 0 && visible.every((payment) => selected.has(payment.id));
  const toggleAll = () => setSelected((current) => {
    const next = new Set(current);
    if (allVisibleSelected) visible.forEach((payment) => next.delete(payment.id));
    else visible.forEach((payment) => next.add(payment.id));
    return next;
  });
  const formatDate = (value: string) => new Intl.DateTimeFormat("en-UG", { timeZone, day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));

  return <section className="summary-card summary-activity-card" id="recent-activity">
    <header className="summary-card__header summary-activity-header">
      <div><p className="summary-eyebrow">Payments</p><h2>Recent activity</h2><p className="summary-card__sub">Payment records · {periodLabel}</p></div>
      {canReadBilling ? <Link className="summary-text-link" href="/staff/billing">See all <ArrowUpRight aria-hidden="true" /></Link> : null}
    </header>
    {!canReadBilling ? <p className="summary-empty">Billing activity is not available for your account.</p> : <>
      <div className="summary-activity-tools">
        <label className="summary-search"><Search aria-hidden="true" /><span className="sr-only">Search payments</span><input onChange={(event) => setSearch(event.target.value)} placeholder="Search payments or patient" value={search} /></label>
        <label className="summary-filter"><SlidersHorizontal aria-hidden="true" /><span className="sr-only">Filter by status</span><select onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}><option value="all">All statuses</option><option value="completed">Completed</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="refunded">Refunded</option><option value="void">Voided</option></select></label>
        {selected.size ? <span className="summary-selection">{selected.size} selected</span> : null}
      </div>
      <div className="summary-activity-table-wrap"><table className="summary-activity-table">
        <thead><tr><th><input aria-label="Select all visible payments" checked={allVisibleSelected} onChange={toggleAll} type="checkbox" /></th><th>Invoice</th><th>Activity</th><th>Amount</th><th>Date</th><th>Status</th></tr></thead>
        <tbody>{visible.map((payment) => {
          const status = paymentStatus(payment.status);
          return <tr key={payment.id}>
            <td><input aria-label={`Select payment ${payment.invoiceNumber}`} checked={selected.has(payment.id)} onChange={() => setSelected((current) => { const next = new Set(current); if (next.has(payment.id)) next.delete(payment.id); else next.add(payment.id); return next; })} type="checkbox" /></td>
            <td><InvoiceWorkspaceDialog invoiceId={payment.invoiceId} triggerClassName="summary-invoice-link" triggerLabel={payment.invoiceNumber} /></td>
            <td><span className="summary-activity-name"><span className="summary-activity-icon"><Wallet aria-hidden="true" /></span><span><strong>Payment received</strong><small>{payment.patientName}{payment.patientNumber ? ` · ${payment.patientNumber}` : ""}</small></span></span></td>
            <td className="summary-amount">{money(payment.amount, payment.currencyCode || currencyCode)}</td>
            <td className="summary-date">{formatDate(payment.date)}</td>
            <td><span className={`summary-status summary-status--${status.tone}`}><i aria-hidden="true" />{status.label}</span></td>
          </tr>;
        })}{visible.length === 0 ? <tr><td className="summary-no-rows" colSpan={6}>{payments.length ? "No payments match your search." : "No payment activity recorded for this year."}</td></tr> : null}</tbody>
      </table></div>
    </>}
  </section>;
}

export function StaffSummaryDashboard({ name, finance, operations, timeZone, canCreateInvoice, canReadExpenses, canReadAppointments, canReadQueue, canReadLab, canReadRadiology }: SummaryProps) {
  const router = useRouter();
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone }).format(now));
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const cashAfterExpenses = finance.balanceAfterExpenses;

  return <div className="staff-page staff-summary-page">
    <header className="summary-welcome" id="summary-overview">
      <div><p className="summary-eyebrow">Clinic overview · {finance.periodLabel}</p><h1>{greeting}, {name.split(" ")[0]}</h1><p>Here is your clinic performance at a glance.</p></div>
      <div className="summary-welcome__actions"><label className="summary-period-select"><span className="sr-only">Reporting period</span><select onChange={(event) => { router.replace(`/staff/summary?period=${event.target.value}`, { scroll: false }); }} value={finance.period}><option value="year">This year</option><option value="12m">Last 12 months</option></select></label><Link className="summary-download" href={`/staff/summary/export?period=${finance.period}`}><Download aria-hidden="true" />Download report</Link></div>
    </header>
    <SummaryTabs />

    <div className="summary-dashboard-grid">
      <main className="summary-main-column">
        <section aria-label="Finance summary" className="summary-kpis">
          <article className="summary-kpi"><span className="summary-kpi__icon summary-kpi__icon--teal"><ArrowDownLeft aria-hidden="true" /></span><span className="summary-kpi__label">Payments collected</span><strong>{finance.canReadBilling ? money(finance.collected, finance.currencyCode) : "Restricted"}</strong><small>{finance.canReadBilling ? `Completed payments · ${finance.periodLabel}` : "Requires billing access"}</small></article>
          <article className="summary-kpi"><span className="summary-kpi__icon summary-kpi__icon--amber"><ArrowUpRight aria-hidden="true" /></span><span className="summary-kpi__label">Expenses recorded</span><strong>{finance.recordedExpenses == null ? "Restricted" : money(finance.recordedExpenses, finance.currencyCode)}</strong><small>{canReadExpenses ? `Non-void expenses · ${finance.periodLabel}` : "Requires expenses access"}</small></article>
          <article className="summary-kpi"><span className="summary-kpi__icon summary-kpi__icon--blue"><Wallet aria-hidden="true" /></span><span className="summary-kpi__label">Outstanding invoices</span><strong>{finance.outstanding == null ? "Restricted" : money(finance.outstanding, finance.currencyCode)}</strong><small>{finance.canReadBilling ? "Issued balances due" : "Requires billing access"}</small></article>
        </section>
        <CashBreakdown data={finance.monthly} currencyCode={finance.currencyCode} periodLabel={finance.periodLabel} available={finance.canReadBilling} />
        <RecentActivity payments={finance.recentPayments} currencyCode={finance.currencyCode} timeZone={timeZone} periodLabel={finance.periodLabel} canReadBilling={finance.canReadBilling} />
      </main>
      <aside className="summary-side-column">
        <section className="summary-card summary-cash-position">
          <header className="summary-card__header"><div><p className="summary-eyebrow">Cash position</p><h2>Collected less expenses</h2></div><span className="summary-cash-position__mark"><Activity aria-hidden="true" /></span></header>
          <strong className="summary-cash-position__amount">{cashAfterExpenses == null ? "Not available" : money(cashAfterExpenses, finance.currencyCode)}</strong>
          <p>Calculated from completed payments and non-void expenses for {finance.periodLabel.toLowerCase()}.</p>
          <div className="summary-cash-position__actions">
            {canCreateInvoice ? <Link href="/staff/billing"><Plus aria-hidden="true" />New invoice</Link> : null}
            {finance.canReadBilling ? <Link href="/staff/billing"><Wallet aria-hidden="true" />Billing</Link> : null}
            {canReadExpenses ? <Link href="/staff/expenses"><ArrowUpRight aria-hidden="true" />Expenses</Link> : null}
          </div>
        </section>
        <section className="summary-card summary-operations" id="clinic-operations">
          <header className="summary-card__header"><div><p className="summary-eyebrow">Today</p><h2>Clinic operations</h2></div></header>
          {canReadAppointments ? <Link href="/staff/appointments"><span className="summary-operations__icon"><CalendarDays aria-hidden="true" /></span><span><strong>Appointments</strong><small>Scheduled today</small></span><b>{operations.appointmentsToday}</b></Link> : null}
          {canReadQueue ? <Link href="/staff/queue"><span className="summary-operations__icon"><ClipboardList aria-hidden="true" /></span><span><strong>Active queue</strong><small>Patients in care flow</small></span><b>{operations.queueActive}</b></Link> : null}
          {canReadLab ? <Link href="/staff/lab"><span className="summary-operations__icon"><Activity aria-hidden="true" /></span><span><strong>Lab orders</strong><small>Awaiting completion</small></span><b>{operations.labPending}</b></Link> : null}
          {canReadRadiology ? <Link href="/staff/radiology"><span className="summary-operations__icon"><FileText aria-hidden="true" /></span><span><strong>Imaging orders</strong><small>In progress</small></span><b>{operations.imagingPending}</b></Link> : null}
          <footer><span>Registered patients</span><strong>{operations.patientsTotal.toLocaleString("en-UG")}</strong></footer>
        </section>
      </aside>
    </div>
  </div>;
}
