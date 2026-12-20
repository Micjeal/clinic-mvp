"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock3 } from "lucide-react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { InvoiceReceiptPreview } from "@/features/billing/components/invoice-receipt";
import {
  getInvoiceWorkspaceAction,
  issueInvoiceAction,
  recordPaymentAction,
  refundPaymentAction,
  voidInvoiceAction,
} from "@/server/actions/billing.actions";
import type { InvoiceWorkspaceData } from "@/server/services/billing.service";

const STATUS_LABELS: Record<string, string> = { draft: "Draft", issued: "Issued", partially_paid: "Part paid", paid: "Paid", void: "Void", refunded: "Refunded" };
const PAYMENT_STATUS_LABELS: Record<string, string> = { completed: "Completed", refunded: "Refunded", pending: "Pending", failed: "Failed", void: "Void" };

function money(value: number) {
  return Number(value || 0).toLocaleString();
}

export function InvoiceWorkspaceDialog({
  invoiceId,
  triggerLabel,
  triggerClassName = "btn btn--secondary btn--compact",
  open,
  onClose,
  initialView = "invoice",
}: {
  invoiceId: string;
  triggerLabel?: ReactNode;
  triggerClassName?: string;
  open?: boolean;
  onClose?: () => void;
  initialView?: "invoice" | "receipt";
}) {
  const router = useRouter();
  const controlled = open !== undefined;
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlled ? Boolean(open) : internalOpen;
  const [data, setData] = useState<InvoiceWorkspaceData | null>(null);
  const [loading, setLoading] = useState(controlled && Boolean(open) && Boolean(invoiceId));
  const [loadError, setLoadError] = useState("");
  const [view, setView] = useState<"invoice" | "receipt">(initialView);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");
  const [pending, startTransition] = useTransition();
  const requestRef = useRef(0);

  const close = () => {
    if (controlled) onClose?.();
    else setInternalOpen(false);
  };

  const load = (targetInvoiceId = invoiceId) => {
    if (!targetInvoiceId) return;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    void getInvoiceWorkspaceAction(targetInvoiceId)
      .then((result) => {
        if (requestRef.current !== requestId) return;
        if ("error" in result) {
          setLoadError(result.error);
          setData(null);
          setLoading(false);
          return;
        }
        setData(result);
        setAmount(Number(result.invoice.balance) > 0 ? String(Number(result.invoice.balance)) : "");
        setMethod((previous) => previous || result.paymentMethods[0]?.value || "");
        setLoadError("");
        setLoading(false);
      })
      .catch(() => {
        if (requestRef.current !== requestId) return;
        setLoadError("We couldn't load this invoice.");
        setLoading(false);
      });
  };

  const openDialog = () => {
    setView(initialView);
    setMessage(null);
    setData(null);
    setLoadError("");
    setLoading(true);
    setInternalOpen(true);
    load(invoiceId);
  };

  useEffect(() => {
    // Controlled mode: parent remounts this dialog with a key when opened.
    if (!controlled || !isOpen || !invoiceId) return;
    let cancelled = false;
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    getInvoiceWorkspaceAction(invoiceId)
      .then((result) => {
        if (cancelled || requestRef.current !== requestId) return;
        if ("error" in result) {
          setLoadError(result.error);
          setData(null);
          setLoading(false);
          return;
        }
        setData(result);
        setAmount(Number(result.invoice.balance) > 0 ? String(Number(result.invoice.balance)) : "");
        setMethod((previous) => previous || result.paymentMethods[0]?.value || "");
        setLoading(false);
      })
      .catch(() => {
        if (cancelled || requestRef.current !== requestId) return;
        setLoadError("We couldn't load this invoice.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [controlled, isOpen, invoiceId]);

  const runAction = (action: () => Promise<{ error?: string }>, successText: string) => {
    startTransition(async () => {
      setMessage(null);
      const result = await action();
      if (result.error) {
        setMessage({ kind: "error", text: result.error });
        return;
      }
      setMessage({ kind: "success", text: successText });
      await load();
      router.refresh();
    });
  };

  const submitPayment = (mode: "pay" | "issue-pay") => {
    if (!data) return;
    const balance = Number(data.invoice.balance);
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      setMessage({ kind: "error", text: "Enter a payment amount greater than zero." });
      return;
    }
    if (value > balance + 0.005) {
      setMessage({ kind: "error", text: "Payment exceeds the outstanding balance." });
      return;
    }
    if (!method) {
      setMessage({ kind: "error", text: "Choose a payment method." });
      return;
    }
    startTransition(async () => {
      setMessage(null);
      if (mode === "issue-pay") {
        const issued = await issueInvoiceAction(invoiceId);
        if (issued.error) {
          setMessage({ kind: "error", text: issued.error });
          return;
        }
      }
      const formData = new FormData();
      formData.set("invoice_id", invoiceId);
      formData.set("amount", String(value));
      formData.set("payment_method", method);
      const paid = await recordPaymentAction(null, formData);
      if (paid.error) {
        setMessage({ kind: "error", text: paid.error });
        await load();
        router.refresh();
        return;
      }
      setMessage({
        kind: "success",
        text: mode === "issue-pay" ? "Invoice issued and payment recorded. The receipt is ready." : "Payment recorded. The receipt is ready.",
      });
      await load();
      router.refresh();
    });
  };

  const invoice = data?.invoice;
  const payments = data?.payments ?? [];
  const items = invoice?.invoice_items ?? [];
  const balance = invoice ? Number(invoice.balance) : 0;
  const total = invoice ? Number(invoice.total) : 0;
  const paid = payments.filter((payment) => payment.status === "completed").reduce((sum, payment) => sum + Number(payment.amount), 0);
  const refunded = payments.filter((payment) => payment.status === "refunded").reduce((sum, payment) => sum + Number(payment.amount), 0);
  const payable = Boolean(invoice && ["issued", "partially_paid"].includes(invoice.status) && balance > 0.005);
  const isDraft = invoice?.status === "draft";
  const hasCompletedPayments = payments.some((payment) => payment.status === "completed");
  const patientName = invoice?.patients ? [invoice.patients.first_name, invoice.patients.last_name].filter(Boolean).join(" ") || "Patient" : "Patient";
  const facilityName = invoice?.facilities?.name ?? "";
  const canVoid = Boolean(data?.canCreateInvoice && invoice && ["draft", "issued", "partially_paid"].includes(invoice.status));
  const busy = pending || loading;

  const paymentForm = (mode: "pay" | "issue-pay") => (
    <form
      className="workspace-pay-form"
      onSubmit={(event) => {
        event.preventDefault();
        submitPayment(mode);
      }}
    >
      <label>
        Amount
        <input
          data-dialog-autofocus={mode === "pay" ? "" : undefined}
          inputMode="decimal"
          max={balance}
          min="0.01"
          name="amount"
          onChange={(event) => setAmount(event.target.value)}
          required
          step="0.01"
          type="number"
          value={amount}
        />
      </label>
      <label>
        Method
        <select name="payment_method" onChange={(event) => setMethod(event.target.value)} required value={method}>
          {data?.paymentMethods.map((paymentMethod) => (
            <option key={paymentMethod.value} value={paymentMethod.value}>{paymentMethod.label}</option>
          ))}
        </select>
      </label>
      <button className="btn btn--compact" disabled={busy} type="submit">
        {pending ? "Working…" : mode === "issue-pay" ? "Issue & record payment" : "Record payment"}
      </button>
    </form>
  );

  return (
    <>
      {triggerLabel !== undefined && !controlled ? (
        <button className={triggerClassName} onClick={() => setInternalOpen(true)} type="button">{triggerLabel}</button>
      ) : null}
      <WorkspaceDialog
        description={invoice ? `${patientName}${facilityName ? ` • ${facilityName}` : ""}` : "Loading invoice…"}
        eyebrow="Finance · Invoice"
        headerActions={invoice ? <span className={`workspace-status workspace-status--${invoice.status}`}>{STATUS_LABELS[invoice.status] ?? invoice.status.replace("_", " ")}</span> : null}
        onClose={close}
        open={isOpen}
        size="lg"
        title={invoice?.invoice_number ?? "Invoice"}
      >
        {loading && !data ? <p className="workspace-dialog__state" role="status">Loading invoice…</p> : null}
        {loadError ? (
          <div className="workspace-dialog__state" role="alert">
            <p>{loadError}</p>
            <button className="btn btn--secondary btn--compact" onClick={() => { void load(); }} type="button">Try again</button>
          </div>
        ) : null}
        {invoice && data ? (
          <>
            {message ? (
              <p className={`workspace-message workspace-message--${message.kind}`} role={message.kind === "error" ? "alert" : "status"}>{message.text}</p>
            ) : null}

            <div className="workspace-view-bar">
              <div aria-label="Invoice views" className="workspace-tabs" role="tablist">
                <button aria-selected={view === "invoice"} className={view === "invoice" ? "is-active" : ""} onClick={() => setView("invoice")} role="tab" type="button">Invoice details</button>
                <button aria-selected={view === "receipt"} className={view === "receipt" ? "is-active" : ""} onClick={() => setView("receipt")} role="tab" type="button">Receipt &amp; print</button>
              </div>
              {view === "receipt" ? <button className="btn btn--secondary btn--compact" onClick={() => setView("invoice")} type="button">← Back to invoice</button> : null}
            </div>

            {view === "receipt" ? (
              <InvoiceReceiptPreview invoice={invoice} organization={data.organization} payments={payments} receiptFooter={data.receiptFooter} />
            ) : (
              <div className="workspace-stack">
                <div className="workspace-figures">
                  <div><span>Total</span><strong>{money(total)} {invoice.currency_code}</strong></div>
                  <div><span>Paid</span><strong>{money(paid)} {invoice.currency_code}</strong></div>
                  <div className={balance > 0.005 ? "is-due" : "is-settled"}><span>Balance due</span><strong>{money(balance)} {invoice.currency_code}</strong></div>
                </div>

                {isDraft && data.canCreateInvoice ? (
                  <section className="workspace-pay-panel">
                    <div className="workspace-pay-panel__head">
                      <div>
                        <p className="billing-section-eyebrow">Next step</p>
                        <h3>Issue &amp; take payment</h3>
                        <p>Issue this draft invoice and record the payment in one go. Change the amount for a part payment, or issue it without payment.</p>
                      </div>
                      <span className="workspace-pay-panel__amount">{money(balance)} {invoice.currency_code}</span>
                    </div>
                    {data.paymentMethods.length > 0 ? paymentForm("issue-pay") : (
                      <p className="workspace-hint">Payment methods are turned off in Settings → Billing. You can still issue the invoice without a payment.</p>
                    )}
                    <div className="workspace-pay-panel__footer">
                      <button
                        className="btn btn--secondary btn--compact"
                        disabled={busy}
                        onClick={() => runAction(() => issueInvoiceAction(invoiceId), "Invoice issued. You can now take payment.")}
                        type="button"
                      >
                        {pending ? "Working…" : "Issue without payment"}
                      </button>
                    </div>
                  </section>
                ) : null}

                {payable && data.canRecordPayment ? (
                  data.paymentMethods.length > 0 ? (
                    <section className="workspace-pay-panel">
                      <div className="workspace-pay-panel__head">
                        <div>
                          <p className="billing-section-eyebrow">Take payment</p>
                          <h3>Record a payment</h3>
                          <p>The amount is pre-filled with the full balance. Change it for a part payment.</p>
                        </div>
                        <span className="workspace-pay-panel__amount">{money(balance)} {invoice.currency_code}</span>
                      </div>
                      {paymentForm("pay")}
                    </section>
                  ) : (
                    <p className="workspace-hint">All payment methods are turned off in Settings → Billing. Turn one on to record payments.</p>
                  )
                ) : null}

                {invoice.status === "paid" ? (
                  <div className="workspace-paid-banner">
                    <CheckCircle2 aria-hidden="true" />
                    <div>
                      <strong>Paid in full</strong>
                      <span>No balance is due on this invoice.</span>
                    </div>
                    <button className="btn btn--secondary btn--compact" onClick={() => setView("receipt")} type="button">View receipt</button>
                  </div>
                ) : null}

                {invoice.status === "void" ? <p className="workspace-hint">This invoice was voided and no longer accepts payments.</p> : null}
                {invoice.status === "refunded" ? <p className="workspace-hint">This invoice was refunded.</p> : null}
                {invoice.status === "issued" && !data.canRecordPayment ? <p className="workspace-hint">You can view this invoice, but recording payments requires the billing payment permission.</p> : null}

                {canVoid ? (
                  <div className="workspace-actions-row">
                    <button
                      className="btn btn--secondary btn--compact"
                      disabled={busy || hasCompletedPayments}
                      onClick={() => {
                        if (!window.confirm("Void this invoice? It will no longer accept payments.")) return;
                        runAction(() => voidInvoiceAction(invoiceId), "Invoice voided.");
                      }}
                      title={hasCompletedPayments ? "Refund completed payments before voiding this invoice." : undefined}
                      type="button"
                    >
                      Void invoice
                    </button>
                    {hasCompletedPayments ? <span className="workspace-hint">Refund completed payments before voiding this invoice.</span> : null}
                  </div>
                ) : null}

                <section className="workspace-section">
                  <div className="workspace-section__head">
                    <h3>Payments</h3>
                    <span>{payments.length ? `${payments.length} recorded` : "None yet"}</span>
                  </div>
                  {payments.length === 0 ? <p className="workspace-empty">No payments recorded yet.</p> : (
                    <ul className="workspace-payment-list">
                      {payments.map((payment) => (
                        <li key={payment.id}>
                          <div className="workspace-payment-list__main">
                            <strong>{money(Number(payment.amount))} {payment.currency_code}</strong>
                            <span>{payment.payment_method.replace("_", " ")} • {new Date(payment.paid_at).toLocaleDateString()}{payment.provider ? ` • ${payment.provider}` : ""}</span>
                            {payment.external_reference ? <small>Ref {payment.external_reference}</small> : null}
                          </div>
                          <div className="workspace-payment-list__side">
                            <span className={`workspace-status workspace-status--${payment.status}`}>{PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}</span>
                            {data.canRecordPayment && payment.status === "completed" ? (
                              <button
                                className="btn btn--secondary btn--compact"
                                disabled={busy}
                                onClick={() => {
                                  if (!window.confirm(`Refund ${money(Number(payment.amount))} ${payment.currency_code}? The invoice balance will be restored.`)) return;
                                  runAction(() => refundPaymentAction(payment.id), "Payment refunded. The invoice balance was restored.");
                                }}
                                type="button"
                              >
                                Refund
                              </button>
                            ) : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="workspace-section">
                  <div className="workspace-section__head">
                    <h3>Line items</h3>
                    <span>
                      {invoice.issued_at ? `Issued ${new Date(invoice.issued_at).toLocaleDateString()}` : "Not issued yet"}
                      {invoice.due_at ? ` • Due ${new Date(invoice.due_at).toLocaleDateString()}` : ""}
                    </span>
                  </div>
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
                    <div><dt>Subtotal</dt><dd>{money(Number(invoice.subtotal))} {invoice.currency_code}</dd></div>
                    <div><dt>Tax</dt><dd>{money(Number(invoice.tax_total))} {invoice.currency_code}</dd></div>
                    <div><dt>Total</dt><dd>{money(total)} {invoice.currency_code}</dd></div>
                    {refunded > 0 ? <div><dt>Refunded</dt><dd>{money(refunded)} {invoice.currency_code}</dd></div> : null}
                    <div className="is-total"><dt>Balance due</dt><dd>{money(balance)} {invoice.currency_code}</dd></div>
                  </dl>
                </section>

                <section className="workspace-patient-strip">
                  <div><span>Patient</span><strong>{patientName}</strong>{invoice.patients?.patient_number ? <small>{invoice.patients.patient_number}</small> : null}</div>
                  {invoice.patients?.phone ? <div><span>Phone</span><strong>{invoice.patients.phone}</strong></div> : null}
                  <div><span>Facility</span><strong>{facilityName || "—"}</strong></div>
                  {invoice.due_at ? <div><span>Due date</span><strong><Clock3 aria-hidden="true" /> {new Date(invoice.due_at).toLocaleDateString()}</strong></div> : null}
                </section>
              </div>
            )}
          </>
        ) : null}
      </WorkspaceDialog>
    </>
  );
}
