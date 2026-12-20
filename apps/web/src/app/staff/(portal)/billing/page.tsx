import Link from "next/link";
import { ArrowRight, CircleDollarSign, Clock3, FileText, Plus, ReceiptText, Search, SlidersHorizontal, Wallet } from "lucide-react";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { listBillingInvoices, listUnbilledCharges } from "@/server/services/billing.service";
import { listOrgFacilities } from "@/server/repositories/billing.repository";
import { requirePermission } from "@/server/permissions/require-permission";
import { hasRolePermission } from "@/server/repositories/staff.repository";
import { Permissions } from "@clinic/permissions";
import { UnbilledCharges } from "@/features/billing/components/unbilled-charges";
import { InvoiceCreateDialog } from "@/features/billing/components/invoice-create-dialog";
import { InvoiceWorkspaceDialog } from "@/features/billing/components/invoice-workspace-dialog";
import { PatientQuickViewDialog } from "@/features/patients/components/patient-quick-view-dialog";
import { getBillingFormData } from "@/server/services/billing.service";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { AutoSubmitSearchInput, AutoSubmitSelect } from "@/components/forms/auto-submit-fields";
import { AuthorizationError } from "@/server/errors";

export const metadata = { title: "Billing" };

const STATUS_LABELS: Record<string, string> = { draft: "Draft", issued: "Issued", partially_paid: "Part paid", paid: "Paid", void: "Void", refunded: "Refunded" };
const FILTER_STATUSES = ["draft", "issued", "partially_paid", "paid", "void", "refunded"];

function getParam(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; status?: string | string[] }> }) {
  let invoices;
  let staff;
  try {
    staff = await requirePermission(Permissions.BILLING_READ);
    try {
      const { autoInvoicePendingCharges } = await import("@/server/services/auto-invoicing.service");
      await autoInvoicePendingCharges(staff.membership.organization_id);
    } catch { /* auto-invoicing sweep is best-effort */ }
    invoices = await listBillingInvoices();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }

  const params = await searchParams;
  const search = getParam(params.q);
  const requestedStatus = getParam(params.status);
  const statusFilter = FILTER_STATUSES.includes(requestedStatus) ? requestedStatus : "all";
  const canCreateInvoice = await hasRolePermission(staff.membership.role_id, Permissions.BILLING_INVOICE_CREATE);
  const canReadReports = await hasRolePermission(staff.membership.role_id, Permissions.REPORTS_READ);
  const invoiceFormData = canCreateInvoice ? await getBillingFormData() : null;
  let charges: Awaited<ReturnType<typeof listUnbilledCharges>> = [];
  let facilities: { id: string; name: string }[] = [];
  try {
    [charges, facilities] = await Promise.all([listUnbilledCharges(), listOrgFacilities(staff.membership.organization_id)]);
  } catch { /* unbilled charge capture stays optional when unavailable */ }

  const outstanding = invoices.filter((invoice) => invoice.balance > 0 && invoice.status !== "void").reduce((sum, invoice) => sum + Number(invoice.balance), 0);
  const collected = invoices.filter((invoice) => invoice.status === "paid").reduce((sum, invoice) => sum + Number(invoice.total), 0);
  const statusCounts = FILTER_STATUSES.reduce<Record<string, number>>((counts, status) => {
    counts[status] = invoices.filter((invoice) => invoice.status === status).length;
    return counts;
  }, {});
  const filteredInvoices = invoices.filter((invoice) => {
    const patient = invoice.patients as { first_name?: string; last_name?: string; patient_number?: string } | null;
    const searchable = `${invoice.invoice_number} ${patient?.first_name ?? ""} ${patient?.last_name ?? ""} ${patient?.patient_number ?? ""}`.toLowerCase();
    return searchable.includes(search.toLowerCase()) && (statusFilter === "all" || invoice.status === statusFilter);
  });

  return <div className="staff-page billing-page">
    <StaffPageHeader eyebrow="Finance" title="Billing" description="Turn care activity into clear invoices and keep track of payments due." actions={invoiceFormData ? <InvoiceCreateDialog facilities={invoiceFormData.facilities} patients={invoiceFormData.patients}><Plus aria-hidden="true" />New invoice</InvoiceCreateDialog> : null} />

    <section aria-label="Billing totals" className="billing-summary">
      <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--blue"><FileText aria-hidden="true" /></span><span className="billing-metric__label">Invoices</span><strong>{invoices.length}</strong><small>Latest records</small></article>
      <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--teal"><CircleDollarSign aria-hidden="true" /></span><span className="billing-metric__label">Collected</span><strong>{collected.toLocaleString("en-UG")} UGX</strong><small>Paid invoices</small></article>
      <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--amber"><Wallet aria-hidden="true" /></span><span className="billing-metric__label">Outstanding</span><strong>{outstanding.toLocaleString("en-UG")} UGX</strong><small>Open invoice balances</small></article>
    </section>

    <div className="billing-workspace">
      <main className="billing-main-column">
        <section className="staff-panel billing-panel billing-charges" id="unbilled-charges">
          <div className="billing-section-heading"><div><p className="billing-section-eyebrow">Needs attention</p><h2>Unbilled charges</h2><p>Charges captured from lab, imaging and pharmacy, ready to invoice.</p></div><span className="billing-count-badge">{charges.length} pending</span></div>
          <UnbilledCharges charges={charges as never} facilities={facilities} canCreateInvoices={canCreateInvoice} />
        </section>

        <section className="staff-panel billing-panel billing-invoices">
          <header className="billing-section-heading billing-invoices__heading"><div><p className="billing-section-eyebrow">Accounts receivable</p><h2>Recent invoices</h2><p>{filteredInvoices.length} shown of {invoices.length} latest records</p></div>{invoiceFormData ? <InvoiceCreateDialog facilities={invoiceFormData.facilities} patients={invoiceFormData.patients} triggerClassName="billing-inline-link">Create invoice <ArrowRight aria-hidden="true" /></InvoiceCreateDialog> : null}</header>
          <SoftGetForm className="billing-invoice-tools">
            <label className="billing-search"><Search aria-hidden="true" /><span className="sr-only">Search invoices and patients</span><AutoSubmitSearchInput defaultValue={search} name="q" placeholder="Search invoice or patient" /></label>
            <label className="billing-status-filter"><SlidersHorizontal aria-hidden="true" /><span className="sr-only">Filter invoices by status</span><AutoSubmitSelect defaultValue={statusFilter} name="status"><option value="all">All statuses</option>{FILTER_STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}</AutoSubmitSelect></label>
            <button className="btn btn--secondary btn--compact" type="submit">Apply</button>
            {search || statusFilter !== "all" ? <Link className="billing-clear-filter" href="/staff/billing">Clear</Link> : null}
          </SoftGetForm>
          <div className="staff-table-wrap billing-invoice-table-wrap"><table className="staff-table billing-invoice-table">
            <thead><tr><th>Invoice</th><th>Patient</th><th>Status</th><th className="staff-col-amount">Total</th><th className="staff-col-amount">Balance</th><th>Issued</th><th>Due</th></tr></thead>
            <tbody>
              {filteredInvoices.length === 0 ? <tr><td colSpan={7} className="staff-table-empty">{invoices.length ? "No invoices match those filters." : "No invoices yet. Create the first one to start billing."}</td></tr> :
                filteredInvoices.map((invoice) => {
                  const patient = invoice.patients as { id?: string; first_name?: string; last_name?: string; patient_number?: string } | null;
                  return <tr key={invoice.id}>
                    <td><InvoiceWorkspaceDialog invoiceId={invoice.id} triggerClassName="billing-invoice-number" triggerLabel={invoice.invoice_number} /></td>
                    <td>{patient?.id ? <PatientQuickViewDialog name={`${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() || "Patient"} patientId={patient.id} /> : patient ? `${patient.first_name} ${patient.last_name}` : "-"}{patient?.patient_number ? <span className="staff-table-sub billing-patient-number">{patient.patient_number}</span> : null}</td>
                    <td><span className={`staff-status staff-status--${invoice.status}`}>{STATUS_LABELS[invoice.status] ?? invoice.status}</span></td>
                    <td className="staff-col-amount">{Number(invoice.total).toLocaleString("en-UG")} {invoice.currency_code}</td>
                    <td className="staff-col-amount">{Number(invoice.balance) > 0 ? `${Number(invoice.balance).toLocaleString("en-UG")} ${invoice.currency_code}` : "—"}</td>
                    <td>{invoice.issued_at ? new Date(invoice.issued_at).toLocaleDateString("en-UG", { dateStyle: "medium" }) : "—"}</td>
                    <td>{invoice.due_at ? new Date(invoice.due_at).toLocaleDateString("en-UG", { dateStyle: "medium" }) : "—"}</td>
                  </tr>;
                })}
            </tbody>
          </table></div>
        </section>
      </main>

      <aside className="billing-side-column">
        <section className="staff-panel billing-panel billing-status-panel">
          <div className="billing-side-heading"><div><p className="billing-section-eyebrow">Invoice pipeline</p><h2>Status breakdown</h2></div><ReceiptText aria-hidden="true" /></div>
          {[["Draft", statusCounts.draft, "draft"], ["Issued", statusCounts.issued, "issued"], ["Part paid", statusCounts.partially_paid, "partially_paid"], ["Paid", statusCounts.paid, "paid"]].map(([label, count, status]) => <Link className="billing-status-row" href={`/staff/billing?status=${status}`} key={String(status)}><span><i className={`billing-status-dot billing-status-dot--${status}`} />{label}</span><strong>{count}</strong></Link>)}
          <Link className="billing-all-invoices" href="/staff/billing">View all invoices <ArrowRight aria-hidden="true" /></Link>
        </section>
        <section className="staff-panel billing-panel billing-actions-panel">
          <div className="billing-side-heading"><div><p className="billing-section-eyebrow">Shortcuts</p><h2>Billing actions</h2></div><Clock3 aria-hidden="true" /></div>
          {invoiceFormData ? <InvoiceCreateDialog facilities={invoiceFormData.facilities} patients={invoiceFormData.patients} triggerClassName="billing-action-link billing-action-link--primary"><Plus aria-hidden="true" /><span><strong>Create invoice</strong><small>Bill a patient or visit</small></span><ArrowRight aria-hidden="true" /></InvoiceCreateDialog> : null}
          <a className="billing-action-link" href="#unbilled-charges"><span className="billing-action-link__icon"><ReceiptText aria-hidden="true" /></span><span><strong>Review unbilled charges</strong><small>{charges.length} ready for billing</small></span><ArrowRight aria-hidden="true" /></a>
          {canReadReports ? <Link className="billing-action-link" href="/staff/reports"><span className="billing-action-link__icon"><FileText aria-hidden="true" /></span><span><strong>Financial reports</strong><small>View clinic performance</small></span><ArrowRight aria-hidden="true" /></Link> : null}
        </section>
      </aside>
    </div>
  </div>;
}
