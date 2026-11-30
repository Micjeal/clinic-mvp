import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { listLabOrders } from "@/server/services/lab.service";
import { AuthorizationError } from "@/server/errors";
import Link from "next/link";
import { FlaskConical } from "lucide-react";

export const metadata = { title: "Laboratory" };

const STATUS_LABELS: Record<string, string> = { ordered: "Ordered", sample_collected: "Sample collected", processing: "Processing", completed: "Completed", cancelled: "Cancelled" };
const PRIORITY_LABELS: Record<string, string> = { routine: "Routine", urgent: "Urgent", stat: "STAT" };
const PRIORITY_RANK: Record<string, number> = { stat: 0, urgent: 1, routine: 2 };

type ResultRow = { approved_at?: string | null; patient_visible?: boolean } | null;
type OrderItem = { id: string; status?: string | null; lab_results?: ResultRow[] | ResultRow };
type LabOrder = {
  id: string; status: string; priority: string; ordered_at: string;
  patients?: { id?: string; first_name?: string; last_name?: string; patient_number?: string } | null;
  lab_order_items?: OrderItem[] | null;
};

function asArray<T>(value: T[] | T | null | undefined): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function firstResult(item: OrderItem): ResultRow {
  const rows = asArray(item.lab_results);
  return rows[0] ?? null;
}

function isActiveOrder(order: LabOrder) {
  return order.status !== "completed" && order.status !== "cancelled";
}

function nextStepHint(items: OrderItem[]): string {
  const live = items.filter((item) => item.status !== "cancelled");
  if (!live.length) return "Done";
  if (live.some((item) => item.status === "ordered")) return "Collect samples";
  if (live.some((item) => item.status === "sample_collected")) return "Process samples";
  if (live.some((item) => item.status === "processing")) return "Enter results";
  const needsApproval = live.some((item) => {
    const result = firstResult(item);
    return item.status === "completed" && result && !result.approved_at;
  });
  if (needsApproval) return "Approve results";
  const needsRelease = live.some((item) => {
    const result = firstResult(item);
    return result?.approved_at && !result.patient_visible;
  });
  if (needsRelease) return "Release to patient";
  return "Done";
}

const FILTERS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "stat", label: "STAT" },
  { key: "completed", label: "Completed" },
] as const;

export default async function LabPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter = "all" } = await searchParams;
  let orders;
  try {
    orders = (await listLabOrders()) as unknown as LabOrder[];
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }

  const enriched = orders.map((order) => {
    const items = asArray(order.lab_order_items);
    const total = items.filter((item) => item.status !== "cancelled").length || items.length;
    const done = items.filter((item) => item.status === "completed" || item.status === "cancelled").length;
    const released = items.filter((item) => {
      const result = firstResult(item);
      return Boolean(result?.approved_at && result.patient_visible);
    }).length;
    return { order, items, total, done, released, hint: nextStepHint(items) };
  });

  const counts = {
    all: enriched.length,
    active: enriched.filter((e) => isActiveOrder(e.order)).length,
    stat: enriched.filter((e) => e.order.priority === "stat" && isActiveOrder(e.order)).length,
    completed: enriched.filter((e) => !isActiveOrder(e.order)).length,
  };

  const filtered = enriched.filter(({ order }) => {
    if (filter === "active") return isActiveOrder(order);
    if (filter === "stat") return order.priority === "stat" && isActiveOrder(order);
    if (filter === "completed") return !isActiveOrder(order);
    return true;
  });

  filtered.sort((a, b) => {
    const aActive = isActiveOrder(a.order) ? 0 : 1;
    const bActive = isActiveOrder(b.order) ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    if (aActive === 0) {
      const rank = (PRIORITY_RANK[a.order.priority] ?? 3) - (PRIORITY_RANK[b.order.priority] ?? 3);
      if (rank !== 0) return rank;
      return new Date(a.order.ordered_at).getTime() - new Date(b.order.ordered_at).getTime();
    }
    return new Date(b.order.ordered_at).getTime() - new Date(a.order.ordered_at).getTime();
  });

  const activeCount = counts.active;
  const statCount = counts.stat;

  return (
    <div className="staff-page">
      <div className="staff-page-heading staff-page-heading--doctor lab-order-heading">
        <div className="staff-doctor-avatar lab-order-heading__icon" aria-hidden="true"><FlaskConical size={26} /></div>
        <div className="doctor-identity-copy">
          <p className="eyebrow">Clinical · Laboratory</p>
          <h1>Laboratory</h1>
          <p>Lab orders, samples and results.</p>
        </div>
        <div className="staff-page-heading__actions" style={{ display: "flex", gap: ".5rem" }}><Link className="btn btn--secondary" href="/staff/lab/tests">Test catalog</Link><Link className="btn" href="/staff/lab/orders/new">New order</Link></div>
      </div>
      <div className="staff-kpi-grid">
        <Link className="staff-kpi staff-kpi--link" href="/staff/lab?filter=active"><span>Active orders</span><strong>{activeCount}</strong></Link>
        <Link className="staff-kpi staff-kpi--link" href="/staff/lab?filter=stat"><span>STAT pending</span><strong>{statCount}</strong></Link>
        <Link className="staff-kpi staff-kpi--link" href="/staff/lab?filter=all"><span>Total orders</span><strong>{counts.all}</strong></Link>
      </div>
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
            <thead><tr><th>Order</th><th>Patient</th><th>Priority</th><th>Progress</th><th>Status</th><th>Ordered</th></tr></thead>
            <tbody>
              {filtered.length === 0 ? <tr><td colSpan={6} className="staff-table-empty">{filter === "all" ? "No lab orders yet." : "No orders match this filter."}</td></tr> :
                filtered.map(({ order, total, done, released, hint }) => {
                  const patient = order.patients;
                  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                  return (
                    <tr key={order.id}>
                      <td>
                        <Link className="staff-table-link lab-order-link" href={`/staff/lab/orders/${order.id}`}>
                          <strong>{new Date(order.ordered_at).toLocaleDateString("en-UG")}</strong>
                          <small>{hint}</small>
                        </Link>
                      </td>
                      <td>{patient?.id ? <Link className="staff-table-link" href={`/staff/patients/${patient.id}`}>{patient.first_name} {patient.last_name}</Link> : patient ? `${patient.first_name} ${patient.last_name}` : "—"}</td>
                      <td><span className={`lab-order-meta__chip lab-order-meta__chip--${order.priority}`}>{PRIORITY_LABELS[order.priority] ?? order.priority}</span></td>
                      <td>
                        <div className="lab-order-progress">
                          <span className="lab-order-progress__bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                          <em>{done}/{total} done{released > 0 ? ` · ${released} released` : ""}</em>
                        </div>
                      </td>
                      <td><span className={`lab-test-status lab-test-status--${order.status}`}>{STATUS_LABELS[order.status] ?? order.status}</span></td>
                      <td>{new Date(order.ordered_at).toLocaleString("en-UG", { dateStyle: "medium", timeStyle: "short" })}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
