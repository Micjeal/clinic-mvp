import { PrintButton } from "@/features/billing/components/print-button";

export type ReceiptInvoice = {
  invoice_number: string;
  status: string;
  currency_code: string;
  subtotal: number;
  tax_total: number;
  total: number;
  balance: number;
  issued_at?: string | null;
  due_at?: string | null;
  patients?: { first_name?: string | null; last_name?: string | null; patient_number?: string | null } | null;
  facilities?: { name?: string | null } | null;
  invoice_items?: { id: string; description: string; quantity: number; unit_price: number; line_total: number }[] | null;
};

export type ReceiptPayment = {
  id: string;
  amount: number;
  currency_code: string;
  payment_method: string;
  status: string;
  provider?: string | null;
  external_reference?: string | null;
  paid_at: string;
};

export type ReceiptOrganization = {
  name?: string | null;
  legal_name?: string | null;
  phone?: string | null;
  email?: string | null;
  address_line?: string | null;
  city?: string | null;
  district?: string | null;
} | null;

const PAYMENT_STATUS_LABELS: Record<string, string> = { completed: "Completed", refunded: "Refunded", pending: "Pending", failed: "Failed", void: "Void" };
const INVOICE_STATUS_LABELS: Record<string, string> = { draft: "Draft", issued: "Issued", partially_paid: "Part paid", paid: "Paid", void: "Void", refunded: "Refunded" };

export function InvoiceReceiptPreview({ invoice, payments, organization, receiptFooter }: {
  invoice: ReceiptInvoice;
  payments: ReceiptPayment[];
  organization: ReceiptOrganization;
  receiptFooter: string | null;
}) {
  const patient = invoice.patients ?? null;
  const facility = invoice.facilities ?? null;
  const items = invoice.invoice_items ?? [];
  const paid = payments.filter((payment) => payment.status === "completed").reduce((sum, payment) => sum + Number(payment.amount), 0);
  const refunded = payments.filter((payment) => payment.status === "refunded").reduce((sum, payment) => sum + Number(payment.amount), 0);
  const address = [organization?.address_line, organization?.city, organization?.district].filter(Boolean).join(", ");

  return (
    <article className="print-area receipt-print-area workspace-receipt" data-print-area="receipt">
      <div className="workspace-receipt__actions receipt-print-button" data-print-hide="true">
        <PrintButton label="Print receipt" />
      </div>
      <header className="workspace-receipt__header">
        <div>
          <h2>{organization?.legal_name || organization?.name || "Clinic"}</h2>
          {organization?.name && organization?.legal_name && organization.name !== organization.legal_name ? <p>{organization.name}</p> : null}
          {address ? <p>{address}</p> : null}
          {organization?.phone || organization?.email ? <p>{[organization?.phone, organization?.email].filter(Boolean).join(" · ")}</p> : null}
          {facility?.name ? <p>Facility: {facility.name}</p> : null}
        </div>
        <div className="workspace-receipt__meta">
          <span>Receipt</span>
          <h3>{invoice.invoice_number}</h3>
          <p>Status: {INVOICE_STATUS_LABELS[invoice.status] ?? invoice.status.replace("_", " ")}</p>
          <p>Issued: {invoice.issued_at ? new Date(invoice.issued_at).toLocaleDateString() : "—"}</p>
          {invoice.due_at ? <p>Due: {new Date(invoice.due_at).toLocaleDateString()}</p> : null}
        </div>
      </header>

      <section className="workspace-receipt__patient">
        <span>Billed to</span>
        <strong>{patient ? `${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() || "Patient" : "Patient"}</strong>
        {patient?.patient_number ? <p>{patient.patient_number}</p> : null}
      </section>

      <div className="workspace-table-wrap">
        <table className="workspace-table">
          <thead><tr><th>Description</th><th className="is-amount">Qty</th><th className="is-amount">Unit</th><th className="is-amount">Total</th></tr></thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>{item.description}</td>
                <td className="is-amount">{Number(item.quantity)}</td>
                <td className="is-amount">{Number(item.unit_price).toLocaleString()}</td>
                <td className="is-amount">{Number(item.line_total).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <dl className="workspace-totals">
        <div><dt>Subtotal</dt><dd>{Number(invoice.subtotal).toLocaleString()} {invoice.currency_code}</dd></div>
        <div><dt>Tax</dt><dd>{Number(invoice.tax_total).toLocaleString()} {invoice.currency_code}</dd></div>
        <div><dt>Total</dt><dd>{Number(invoice.total).toLocaleString()} {invoice.currency_code}</dd></div>
        <div><dt>Paid (completed payments)</dt><dd>{paid.toLocaleString()} {invoice.currency_code}</dd></div>
        {refunded > 0 ? <div><dt>Refunded</dt><dd>{refunded.toLocaleString()} {invoice.currency_code}</dd></div> : null}
        <div className="is-total"><dt>Balance due</dt><dd>{Number(invoice.balance).toLocaleString()} {invoice.currency_code}</dd></div>
      </dl>

      <section className="workspace-receipt__payments">
        <h3>Payments</h3>
        {payments.length === 0 ? <p className="workspace-empty">No payments recorded.</p> : (
          <div className="workspace-table-wrap">
            <table className="workspace-table">
              <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Status</th><th className="is-amount">Amount</th></tr></thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{new Date(payment.paid_at).toLocaleDateString()}</td>
                    <td>{payment.payment_method.replace("_", " ")}{payment.provider ? ` · ${payment.provider}` : ""}</td>
                    <td>{payment.external_reference || "—"}</td>
                    <td>{PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}</td>
                    <td className="is-amount">{Number(payment.amount).toLocaleString()} {payment.currency_code}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {receiptFooter ? <p className="workspace-receipt__footer">{receiptFooter}</p> : null}
    </article>
  );
}
