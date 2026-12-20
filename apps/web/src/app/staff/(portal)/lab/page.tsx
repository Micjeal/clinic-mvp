import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { listLabOrders } from "@/server/services/lab.service";
import { AuthorizationError } from "@/server/errors";
import {
  ITEM_STAGE_ACTION,
  LAB_PRIORITY_LABEL,
  LAB_PRIORITY_RANK,
  isLabOrderActive,
  isLabOrderAwaitingRelease,
  isLabOrderComplete,
  orderProgress,
  orderStatusLabel,
  type LabItemLike,
} from "@/lib/lab-workflow";
import Link from "next/link";
import { FlaskConical, Search } from "lucide-react";
import { PatientQuickViewDialog } from "@/features/patients/components/patient-quick-view-dialog";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { patientMeta } from "@/lib/patient-meta";
import { getStaffPortalContext } from "@/server/services/staff-portal.service";
import { Permissions } from "@clinic/permissions";

export const metadata = { title: "Laboratory" };

type LabOrder = {
  id: string;
  status: string;
  priority: string;
  ordered_at: string;
  clinician_notified_at?: string | null;
  patients?: { id?: string; first_name?: string; last_name?: string; patient_number?: string; date_of_birth?: string | null; sex?: string | null } | null;
  lab_order_items?: LabItemLike[] | null;
};

const FILTERS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "stat", label: "STAT" },
  { key: "release", label: "To release" },
  { key: "completed", label: "Completed" },
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

function statusTone(order: LabOrder, progress: ReturnType<typeof orderProgress>) {
  if (order.status === "cancelled") return "cancelled";
  if (progress.fullyReleased) return "released";
  if (progress.complete) return "approved";
  return "active";
}

function sortOrders(a: { order: LabOrder; progress: ReturnType<typeof orderProgress> }, b: { order: LabOrder; progress: ReturnType<typeof orderProgress> }) {
  const rank = (entry: typeof a) => {
    if (isLabOrderActive(entry.order)) return 0;
    if (isLabOrderAwaitingRelease(entry.order)) return 1;
    return 2;
  };
  const aRank = rank(a);
  const bRank = rank(b);
  if (aRank !== bRank) return aRank - bRank;
  if (aRank === 2) return new Date(b.order.ordered_at).getTime() - new Date(a.order.ordered_at).getTime();
  const priority = (LAB_PRIORITY_RANK[a.order.priority] ?? 3) - (LAB_PRIORITY_RANK[b.order.priority] ?? 3);
  if (priority !== 0) return priority;
  return new Date(a.order.ordered_at).getTime() - new Date(b.order.ordered_at).getTime();
}

export default async function LabPage({ searchParams }: { searchParams: Promise<{ filter?: string; q?: string }> }) {
  const { filter: rawFilter = "all", q } = await searchParams;
  const term = (q ?? "").trim().toLowerCase();
  const filter: FilterKey = FILTERS.some((tab) => tab.key === rawFilter) ? (rawFilter as FilterKey) : "all";
  let orders;
  try {
    orders = (await listLabOrders()) as unknown as LabOrder[];
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }

  const enriched = orders.map((order) => {
    const progress = orderProgress(order);
    return { order, progress, statusLabel: orderStatusLabel(order) };
  });

  const counts: Record<FilterKey, number> = {
    all: enriched.length,
    active: enriched.filter(({ order }) => isLabOrderActive(order)).length,
    stat: enriched.filter(({ order }) => order.priority === "stat" && isLabOrderActive(order)).length,
    release: enriched.filter(({ order }) => isLabOrderAwaitingRelease(order)).length,
    completed: enriched.filter(({ order }) => isLabOrderComplete(order)).length,
  };

  const filtered = enriched
    .filter(({ order }) => {
      if (filter === "active") return isLabOrderActive(order);
      if (filter === "stat") return order.priority === "stat" && isLabOrderActive(order);
      if (filter === "release") return isLabOrderAwaitingRelease(order);
      if (filter === "completed") return isLabOrderComplete(order);
      return true;
    })
    .filter(({ order }) => {
      if (!term) return true;
      const patient = order.patients;
      const haystack = `${patient?.first_name ?? ""} ${patient?.last_name ?? ""} ${patient?.patient_number ?? ""} ${order.id}`.toLowerCase();
      return haystack.includes(term);
    })
    .sort(sortOrders);

  const activeCount = counts.active;
  const statCount = counts.stat;
  const releaseCount = counts.release;
  const portal = await getStaffPortalContext();
  const canOrder = portal.permissions.includes(Permissions.LAB_ORDER);

  return (
    <div className="staff-page lab-worklist-page">
      <div className="staff-page-heading staff-page-heading--doctor lab-order-heading">
        <div className="staff-doctor-avatar lab-order-heading__icon" aria-hidden="true"><FlaskConical size={26} /></div>
        <div className="doctor-identity-copy">
          <p className="eyebrow">Clinical · Laboratory</p>
          <h1>Laboratory</h1>
          <p>Collect samples, enter results, approve them and release to the patient.</p>
        </div>
        <div className="staff-page-heading__actions lab-order-heading__buttons">
          <Link className="btn btn--secondary" href="/staff/lab/tests">Test catalog</Link>
          {canOrder ? <Link className="btn" href="/staff/lab/orders/new">New order</Link> : null}
        </div>
      </div>

      <div className="staff-kpi-grid">
        <Link className="staff-kpi staff-kpi--link" href="/staff/lab?filter=active"><span>Awaiting lab work</span><strong>{activeCount}</strong></Link>
        <Link className="staff-kpi staff-kpi--link" href="/staff/lab?filter=stat"><span>STAT pending</span><strong>{statCount}</strong></Link>
        <Link className="staff-kpi staff-kpi--link" href="/staff/lab?filter=release"><span>Ready to release</span><strong>{releaseCount}</strong></Link>
        <Link className="staff-kpi staff-kpi--link" href="/staff/lab?filter=all"><span>Total orders</span><strong>{counts.all}</strong></Link>
      </div>

      <SoftGetForm className="patient-directory__search lab-order-search">
        <input name="filter" type="hidden" value={filter === "all" ? "" : filter} />
        <Search aria-hidden="true" size={17} />
        <input defaultValue={q ?? ""} name="q" placeholder="Search patient name, number or order ID…" />
        <button className="btn btn--compact" type="submit">Search</button>
      </SoftGetForm>
      {term ? <p className="patient-directory__count" role="status">{filtered.length} order{filtered.length === 1 ? "" : "s"} matching “{q?.trim()}” · <Link href={filter === "all" ? "/staff/lab" : `/staff/lab?filter=${filter}`}>Clear</Link></p> : null}

      <nav className="lab-filter-tabs" aria-label="Filter lab orders">
        {FILTERS.map((tab) => (
          <Link aria-current={filter === tab.key ? "page" : undefined} className={filter === tab.key ? "is-active" : ""} href={tab.key === "all" ? "/staff/lab" : `/staff/lab?filter=${tab.key}`} key={tab.key}>
            {tab.label}<span>{counts[tab.key]}</span>
          </Link>
        ))}
      </nav>

      <section className="staff-panel lab-list-panel">
        <div className="staff-table-wrap">
          <table className="staff-table">
            <thead><tr><th>Order</th><th>Patient</th><th>Priority</th><th>Approved</th><th>Next step</th><th>Ordered</th></tr></thead>
            <tbody>
              {filtered.length === 0 ? <tr><td colSpan={6} className="staff-table-empty">{filter === "all" ? "No lab orders yet." : "No orders match this filter."}</td></tr> :
                filtered.map(({ order, progress, statusLabel }) => {
                  const patient = order.patients;
                  return (
                    <tr key={order.id}>
                      <td>
                        <Link className="staff-table-link lab-order-link" href={`/staff/lab/orders/${order.id}`}>
                          <strong>{new Date(order.ordered_at).toLocaleDateString("en-UG")}</strong>
                          <small>Open order →</small>
                        </Link>
                      </td>
                      <td>{patient?.id ? <div className="lab-patient-link"><PatientQuickViewDialog name={`${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() || "Patient"} patientId={patient.id} /><small>{[patient.patient_number, patientMeta(patient)].filter(Boolean).join(" · ")}</small></div> : patient ? `${patient.first_name} ${patient.last_name}` : "—"}</td>
                      <td><span className={`lab-order-meta__chip lab-order-meta__chip--${order.priority}`}>{LAB_PRIORITY_LABEL[order.priority] ?? order.priority}</span></td>
                      <td>
                        <div className="lab-order-progress">
                          <span className="lab-order-progress__bar" aria-hidden="true"><i style={{ width: `${progress.percent}%` }} /></span>
                          <em>{progress.approved}/{progress.total} approved{progress.total - progress.approved > 0 ? <> · <strong className="lab-order-missing">{progress.total - progress.approved} missing</strong></> : null}</em>
                        </div>
                      </td>
                      <td><span className={`lab-order-status-chip lab-order-status-chip--${statusTone(order, progress)}`}>{statusLabel}</span><small className="lab-order-next-label">{progress.stage === "done" || progress.stage === "cancelled" ? "—" : ITEM_STAGE_ACTION[progress.stage]}</small></td>
                      <td>{new Date(order.ordered_at).toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" })}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        <div className="lab-order-cards">
          {filtered.length === 0 ? <p className="staff-table-empty">{filter === "all" ? "No lab orders yet." : "No orders match this filter."}</p> :
            filtered.map(({ order, progress, statusLabel }) => {
              const patient = order.patients;
              return (
                <article className={`lab-order-card lab-order-card--${statusTone(order, progress)}`} key={order.id}>
                  <header className="lab-order-card__head">
                    <div>
                      <strong>{new Date(order.ordered_at).toLocaleDateString("en-UG", { dateStyle: "medium" })}</strong>
                      <span className={`lab-order-status-chip lab-order-status-chip--${statusTone(order, progress)}`}>{statusLabel}</span>
                    </div>
                    <span className={`lab-order-meta__chip lab-order-meta__chip--${order.priority}`}>{LAB_PRIORITY_LABEL[order.priority] ?? order.priority}</span>
                  </header>
                  <h2>{patient?.id ? <PatientQuickViewDialog name={`${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() || "Patient"} patientId={patient.id} /> : patient ? `${patient.first_name} ${patient.last_name}` : "Patient"}</h2>
                  <p className="lab-order-card__meta">{[patient?.patient_number, patientMeta(patient)].filter(Boolean).join(" · ") || "Patient number unavailable"}</p>
                  <div className="lab-order-progress">
                    <span className="lab-order-progress__bar" aria-hidden="true"><i style={{ width: `${progress.percent}%` }} /></span>
                    <em>{progress.approved}/{progress.total} approved · {progress.released} released{progress.total - progress.approved > 0 ? <> · <strong className="lab-order-missing">{progress.total - progress.approved} missing results</strong></> : null}</em>
                  </div>
                  <footer className="lab-order-card__footer">
                    <span>{progress.stage === "done" || progress.stage === "cancelled" ? "No action needed" : ITEM_STAGE_ACTION[progress.stage]}</span>
                    <Link className="btn btn--secondary btn--compact" href={`/staff/lab/orders/${order.id}`}>Open order</Link>
                  </footer>
                </article>
              );
            })}
        </div>
      </section>
    </div>
  );
}
