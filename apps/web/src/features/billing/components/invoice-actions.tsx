"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { issueInvoiceAction, recordPaymentAction, refundPaymentAction, voidInvoiceAction } from "@/server/actions/billing.actions";

export function InvoiceActions({ invoiceId, status, canVoid }: { invoiceId: string; status: string; canVoid: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const run = (fn: () => Promise<{ error?: string; success?: boolean }>) => startTransition(async () => {
    const result = await fn();
    setMessage(result.error ?? "Done.");
    if (!result.error) router.refresh();
  });
  return (
    <section className="staff-panel">
      <div className="staff-panel__header"><h2>Invoice actions</h2></div>
      <div className="staff-form-actions" style={{ flexWrap: "wrap" }}>
        {status === "draft" ? <button className="btn btn--compact" disabled={pending} onClick={() => run(() => issueInvoiceAction(invoiceId))} type="button">Issue invoice</button> : null}
        {canVoid && status !== "void" ? <button className="btn btn--secondary btn--compact" disabled={pending} onClick={() => { if (window.confirm("Void this invoice?")) run(() => voidInvoiceAction(invoiceId)); }} type="button">Void</button> : null}
      </div>
      {message ? <p className="staff-table-empty">{message}</p> : null}
    </section>
  );
}

export function RefundPaymentButton({ paymentId, amount, currency }: { paymentId: string; amount: number; currency: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <span>
      <button
        className="btn btn--secondary btn--compact"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(`Refund ${amount.toLocaleString()} ${currency}? The invoice balance will be restored.`)) return;
          startTransition(async () => {
            const result = await refundPaymentAction(paymentId);
            setMessage(result.error ?? "Refunded.");
            if (!result.error) router.refresh();
          });
        }}
        type="button"
      >
        {pending ? "Refunding…" : "Refund"}
      </button>
      {message ? <span className="staff-table-sub"> {message}</span> : null}
    </span>
  );
}

export function PaymentForm({ invoiceId, balance, currency, methods }: { invoiceId: string; balance: number; currency: string; methods?: { value: string; label: string }[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <section className="staff-panel">
      <div className="staff-panel__header"><h2>Record payment</h2><span className="staff-table-sub">Balance {balance.toLocaleString()} {currency}</span></div>
      <form
        action={(formData) => startTransition(async () => {
          const result = await recordPaymentAction(null, formData);
          setMessage(result.error ?? "Payment recorded.");
          if (!result.error) {
            (document.getElementById("payment-form") as HTMLFormElement | null)?.reset();
            router.refresh();
          }
        })}
        className="staff-form-grid"
        id="payment-form"
      >
        <input name="invoice_id" type="hidden" value={invoiceId} />
        <label>Amount<input defaultValue={balance} min="0.01" name="amount" step="0.01" max={balance} type="number" required /></label>
        <label>Method<select name="payment_method" required>
          {(methods ?? [
            { value: "cash", label: "Cash" }, { value: "card", label: "Card" }, { value: "mobile_money", label: "Mobile money" },
            { value: "bank_transfer", label: "Bank transfer" }, { value: "insurance", label: "Insurance" }, { value: "other", label: "Other" },
          ]).map((method) => <option key={method.value} value={method.value}>{method.label}</option>)}</select></label>
        <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Recording…" : "Record payment"}</button></div>
      </form>
      {message ? <p className="staff-table-empty">{message}</p> : null}
    </section>
  );
}
