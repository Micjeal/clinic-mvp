import { notFound } from "next/navigation";
import Link from "next/link";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { getInvoiceReceipt } from "@/server/services/billing.service";
import { PrintButton } from "@/features/billing/components/print-button";

export const metadata = { title: "Receipt" };

const PAYMENT_STATUS_LABELS: Record<string, string> = { completed: "Completed", refunded: "Refunded", pending: "Pending", failed: "Failed", void: "Void" };

export default async function InvoiceReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let data;
  try {
    data = await getInvoiceReceipt(id);
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const { invoice, payments, organization, receiptFooter } = data;
  const patient = invoice.patients as { first_name?: string; last_name?: string; patient_number?: string } | null;
  const facility = invoice.facilities as { name?: string } | null;
  const items = (invoice.invoice_items ?? []) as { id: string; description: string; quantity: number; unit_price: number; line_total: number }[];
  const paid = payments.filter((payment) => payment.status === "completed").reduce((sum, payment) => sum + Number(payment.amount), 0);
  const refunded = payments.filter((payment) => payment.status === "refunded").reduce((sum, payment) => sum + Number(payment.amount), 0);
  const address = [organization?.address_line, organization?.city, organization?.district].filter(Boolean).join(", ");

  return (
    <div className="staff-page">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap", marginBottom: "1.25rem" }}>
        <Link className="btn btn--secondary btn--compact" href={`/staff/billing/${invoice.id}`}>← Back to invoice</Link>
        <PrintButton />
      </div>
      <StaffPageHeader eyebrow="Finance" title="Payment receipt" description={`${invoice.invoice_number} • ${invoice.status.replace("_", " ")}`} />
      <article className="staff-panel" style={{ padding: "1.75rem", maxWidth: "820px" }}>
        <header style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", borderBottom: "1px solid #e5e7eb", paddingBottom: "1rem", marginBottom: "1rem" }}>
          <div>
            <h2 style={{ margin: 0 }}>{organization?.legal_name || organization?.name || "Clinic"}</h2>
            {organization?.name && organization?.legal_name && organization.name !== organization.legal_name ? <p style={{ margin: ".25rem 0 0" }}>{organization.name}</p> : null}
            {address ? <p style={{ margin: ".25rem 0 0" }}>{address}</p> : null}
            {organization?.phone || organization?.email ? <p style={{ margin: ".25rem 0 0" }}>{[organization?.phone, organization?.email].filter(Boolean).join(" · ")}</p> : null}
            {facility?.name ? <p style={{ margin: ".25rem 0 0" }}>Facility: {facility.name}</p> : null}
          </div>
          <div style={{ textAlign: "right" }}>
            <p style={{ margin: 0, textTransform: "uppercase", letterSpacing: ".08em", fontSize: ".75rem" }}>Receipt</p>
            <h3 style={{ margin: ".25rem 0" }}>{invoice.invoice_number}</h3>
            <p style={{ margin: 0 }}>Status: {invoice.status.replace("_", " ")}</p>
            <p style={{ margin: ".25rem 0 0" }}>Issued: {invoice.issued_at ? new Date(invoice.issued_at).toLocaleDateString() : "—"}</p>
            {invoice.due_at ? <p style={{ margin: ".25rem 0 0" }}>Due: {new Date(invoice.due_at).toLocaleDateString()}</p> : null}
          </div>
        </header>

        <section style={{ marginBottom: "1rem" }}>
          <p style={{ margin: 0, fontSize: ".75rem", textTransform: "uppercase", letterSpacing: ".08em" }}>Billed to</p>
          <strong>{patient ? `${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() : "Patient"}</strong>
          {patient?.patient_number ? <p style={{ margin: ".25rem 0 0" }}>{patient.patient_number}</p> : null}
        </section>

        <div className="staff-table-wrap" style={{ marginBottom: "1rem" }}>
          <table className="staff-table">
            <thead><tr><th>Description</th><th className="staff-col-amount">Qty</th><th className="staff-col-amount">Unit</th><th className="staff-col-amount">Total</th></tr></thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>{item.description}</td>
                  <td className="staff-col-amount">{Number(item.quantity)}</td>
                  <td className="staff-col-amount">{Number(item.unit_price).toLocaleString()}</td>
                  <td className="staff-col-amount">{Number(item.line_total).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="staff-detail-list" style={{ marginBottom: "1.25rem" }}>
          <div><dt>Subtotal</dt><dd>{Number(invoice.subtotal).toLocaleString()} {invoice.currency_code}</dd></div>
          <div><dt>Tax</dt><dd>{Number(invoice.tax_total).toLocaleString()} {invoice.currency_code}</dd></div>
          <div><dt>Total</dt><dd><strong>{Number(invoice.total).toLocaleString()} {invoice.currency_code}</strong></dd></div>
          <div><dt>Paid (completed payments)</dt><dd>{paid.toLocaleString()} {invoice.currency_code}</dd></div>
          {refunded > 0 ? <div><dt>Refunded</dt><dd>{refunded.toLocaleString()} {invoice.currency_code}</dd></div> : null}
          <div><dt>Balance due</dt><dd><strong>{Number(invoice.balance).toLocaleString()} {invoice.currency_code}</strong></dd></div>
        </dl>

        <section>
          <h3 style={{ marginTop: 0 }}>Payments</h3>
          {payments.length === 0 ? <p className="staff-table-empty">No payments recorded.</p> : (
            <div className="staff-table-wrap">
              <table className="staff-table">
                <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Status</th><th className="staff-col-amount">Amount</th></tr></thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{new Date(payment.paid_at).toLocaleDateString()}</td>
                      <td>{payment.payment_method.replace("_", " ")}{payment.provider ? ` · ${payment.provider}` : ""}</td>
                      <td>{payment.external_reference || "—"}</td>
                      <td>{PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}</td>
                      <td className="staff-col-amount">{Number(payment.amount).toLocaleString()} {payment.currency_code}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {receiptFooter ? <p style={{ marginTop: "1.5rem", paddingTop: "1rem", borderTop: "1px solid #e5e7eb" }}>{receiptFooter}</p> : null}
      </article>
    </div>
  );
}
