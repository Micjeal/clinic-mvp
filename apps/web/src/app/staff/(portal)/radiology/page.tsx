import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { listImagingOrders } from "@/server/services/radiology.service";
import { AuthorizationError } from "@/server/errors";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { patientMeta } from "@/lib/patient-meta";
import { getStaffPortalContext } from "@/server/services/staff-portal.service";
import { Permissions } from "@clinic/permissions";
import Link from "next/link";
import { Search } from "lucide-react";
import { PatientQuickViewDialog } from "@/features/patients/components/patient-quick-view-dialog";

export const metadata = { title: "Radiology" };

const STATUS_LABELS: Record<string, string> = { ordered: "Ordered", scheduled: "Scheduled", in_progress: "In progress", completed: "Report approved", cancelled: "Cancelled" };

type PatientShape = { id?: string; first_name?: string; last_name?: string; patient_number?: string; date_of_birth?: string | null; sex?: string | null } | null;

function matchesTerm(order: { id: string; patients?: PatientShape }, term: string) {
  if (!term) return true;
  const patient = order.patients;
  return `${patient?.first_name ?? ""} ${patient?.last_name ?? ""} ${patient?.patient_number ?? ""} ${order.id}`.toLowerCase().includes(term);
}

export default async function RadiologyPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const term = (q ?? "").trim().toLowerCase();
  let orders;
  try {
    orders = (await listImagingOrders()).filter((order) => matchesTerm(order as { id: string; patients?: PatientShape }, term));
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const active = orders.filter((o) => !["completed", "cancelled"].includes(o.status));
  const stat = orders.filter((o) => o.priority === "stat" && !["completed", "cancelled"].includes(o.status));
  const portal = await getStaffPortalContext();
  const canOrder = portal.permissions.includes(Permissions.RADIOLOGY_ORDER);

  return (
    <div className="staff-page">
      <StaffPageHeader eyebrow="Clinical" title="Radiology" description="Imaging orders and reports." actions={<div style={{ display: "flex", gap: ".5rem" }}><Link className="btn btn--secondary" href="/staff/radiology/tests">Exams</Link>{canOrder ? <Link className="btn" href="/staff/radiology/orders/new">New order</Link> : null}</div>} />
      <div className="staff-kpi-grid">
        <div className="staff-kpi"><span>Active orders</span><strong>{active.length}</strong></div>
        <div className="staff-kpi"><span>STAT pending</span><strong>{stat.length}</strong></div>
        <div className="staff-kpi"><span>Total orders</span><strong>{orders.length}</strong></div>
      </div>
      <SoftGetForm className="patient-directory__search lab-order-search">
        <Search aria-hidden="true" size={17} />
        <input defaultValue={q ?? ""} name="q" placeholder="Search patient name, number or order ID…" />
        <button className="btn btn--compact" type="submit">Search</button>
      </SoftGetForm>
      {term ? <p className="patient-directory__count" role="status">{orders.length} order{orders.length === 1 ? "" : "s"} matching “{q?.trim()}” · <Link href="/staff/radiology">Clear</Link></p> : null}
      <section className="staff-panel">
        <div className="staff-table-wrap">
          <table className="staff-table">
            <thead><tr><th>Exam</th><th>Patient</th><th>Priority</th><th>Status</th><th>Ordered</th></tr></thead>
            <tbody>
              {orders.length === 0 ? <tr><td colSpan={5} className="staff-table-empty">No imaging orders yet.</td></tr> :
                orders.map((order) => {
                  const patient = order.patients as PatientShape;
                  const test = order.imaging_tests as { name?: string; modality?: string } | null;
                  return (
                    <tr key={order.id}>
                      <td><Link className="staff-table-link" href={`/staff/radiology/orders/${order.id}`}>{test?.name ?? "Imaging"}</Link><span className="staff-table-sub"> {test?.modality?.toUpperCase()}</span></td>
                      <td>{patient?.id ? <PatientQuickViewDialog name={`${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() || "Patient"} patientId={patient.id} /> : patient ? `${patient.first_name} ${patient.last_name}` : "—"}{patientMeta(patient) ? <span className="staff-table-sub"> · {patientMeta(patient)}</span> : null}</td>
                      <td>{order.priority.toUpperCase()}</td>
                      <td><span className="staff-status staff-status--issued">{STATUS_LABELS[order.status] ?? order.status}</span></td>
                      <td>{new Date(order.created_at).toLocaleString()}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        <div className="lab-order-cards">
          {orders.length === 0 ? <p className="staff-table-empty">No imaging orders yet.</p> :
            orders.map((order) => {
              const patient = order.patients as PatientShape;
              const test = order.imaging_tests as { name?: string; modality?: string } | null;
              return (
                <article className={`lab-order-card${order.status === "completed" ? " lab-order-card--released" : " lab-order-card--active"}`} key={order.id}>
                  <header className="lab-order-card__head">
                    <div>
                      <strong>{test?.name ?? "Imaging"}</strong>
                      <span className={`lab-order-status-chip lab-order-status-chip--${order.status === "completed" ? "released" : "active"}`}>{STATUS_LABELS[order.status] ?? order.status}</span>
                    </div>
                    <span className={`lab-order-meta__chip lab-order-meta__chip--${order.priority}`}>{order.priority.toUpperCase()}</span>
                  </header>
                  <h2>{patient?.id ? <PatientQuickViewDialog name={`${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() || "Patient"} patientId={patient.id} /> : patient ? `${patient.first_name} ${patient.last_name}` : "Patient"}</h2>
                  <p className="lab-order-card__meta">{[patient?.patient_number, patientMeta(patient)].filter(Boolean).join(" · ") || "Patient number unavailable"} · {test?.modality?.toUpperCase() ?? "Imaging"}</p>
                  <footer className="lab-order-card__footer">
                    <span>{new Date(order.created_at).toLocaleDateString("en-UG", { dateStyle: "medium" })}</span>
                    <Link className="btn btn--secondary btn--compact" href={`/staff/radiology/orders/${order.id}`}>Open order</Link>
                  </footer>
                </article>
              );
            })}
        </div>
      </section>
    </div>
  );
}
