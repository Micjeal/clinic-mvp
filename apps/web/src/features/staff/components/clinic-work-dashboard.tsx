"use client";

import { AlertCircle, ArrowRight, CheckCircle2, CircleHelp, Clock3, ListTodo, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { ClinicWorkItem } from "@/server/services/clinic-work.service";
import { StaffPageHeader } from "@/features/staff/components/staff-content";

const toneLabel = { critical: "Urgent", warning: "Needs attention", info: "Next step" } as const;
const toneIcon = { critical: AlertCircle, warning: Clock3, info: CircleHelp } as const;

export function ClinicWorkDashboard({ items }: { items: ClinicWorkItem[] }) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const visible = term ? items.filter((item) => `${item.title} ${item.patient} ${item.detail}`.toLowerCase().includes(term)) : items;
  const urgent = visible.filter((item) => item.tone === "critical").length;
  const attention = visible.filter((item) => item.tone === "warning").length;
  const groups = [
    { id: "critical", title: "Urgent", description: "Handle these first", rows: visible.filter((item) => item.tone === "critical") },
    { id: "warning", title: "Needs attention", description: "Review or complete soon", rows: visible.filter((item) => item.tone === "warning") },
    { id: "info", title: "Next steps", description: "Pending work across clinic teams", rows: visible.filter((item) => item.tone === "info") },
  ];
  return <main className="staff-page clinic-work-page">
    <StaffPageHeader eyebrow="Clinic operations" title="Clinic work" description="A shared view of pending care and operational tasks, with a clear next step for each one." />
    <label className="patient-directory__search clinic-work-search">
      <Search aria-hidden="true" size={17} />
      <input onChange={(event) => setQuery(event.target.value)} placeholder="Search patient, task or detail…" type="search" value={query} />
      {term ? <button className="btn btn--compact btn--secondary" onClick={() => setQuery("")} type="button">Clear</button> : null}
    </label>
    {term ? <p className="patient-directory__count" role="status">{visible.length} task{visible.length === 1 ? "" : "s"} matching “{query.trim()}”</p> : null}
    <section className="clinic-work-overview" aria-label="Pending work overview">
      <article><span className="clinic-work-overview__icon clinic-work-overview__icon--critical"><AlertCircle aria-hidden="true" /></span><div><small>Urgent</small><strong>{urgent}</strong></div><span>Review first</span></article>
      <article><span className="clinic-work-overview__icon clinic-work-overview__icon--warning"><Clock3 aria-hidden="true" /></span><div><small>Needs attention</small><strong>{attention}</strong></div><span>Action required</span></article>
      <article><span className="clinic-work-overview__icon clinic-work-overview__icon--info"><ListTodo aria-hidden="true" /></span><div><small>All pending tasks</small><strong>{items.length}</strong></div><span>Across available teams</span></article>
    </section>
    <div className="clinic-work-groups">
      {groups.map((group) => <section className={`clinic-work-group clinic-work-group--${group.id}`} key={group.id}>
        <header><div><h2>{group.title}</h2><p>{group.description}</p></div><span>{group.rows.length}</span></header>
        {group.rows.length ? <div className="clinic-work-list">{group.rows.map((item) => {
          const Icon = toneIcon[item.tone];
          return <article className="clinic-work-item" key={`${item.href}-${item.id}`}>
            <span className={`clinic-work-item__marker clinic-work-item__marker--${item.tone}`}><Icon aria-hidden="true" /></span>
            <div className="clinic-work-item__main"><span className={`clinic-work-item__tag clinic-work-item__tag--${item.tone}`}>{toneLabel[item.tone]}</span><h3>{item.title}</h3><strong>{item.patient}</strong><p>{item.detail}</p></div>
            {item.time ? <time dateTime={item.time}>{new Intl.DateTimeFormat("en-UG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Kampala" }).format(new Date(item.time))}</time> : null}
            <Link href={item.href} aria-label={`${item.action}: ${item.title}`}><span>{item.action}</span><ArrowRight aria-hidden="true" /></Link>
          </article>;
        })}</div> : <div className="clinic-work-empty"><CheckCircle2 aria-hidden="true" /><span>Nothing pending in this group.</span></div>}
      </section>)}
      {!items.length ? <p className="clinic-work-note">This view includes the teams available to your account. If you expected to see a work area, ask an administrator to review your staff permissions.</p> : null}
    </div>
  </main>;
}
