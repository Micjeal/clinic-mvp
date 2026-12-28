"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { getExpenseAction, updateExpenseAction, updateExpenseStatusAction } from "@/server/actions/expenses.actions";
import { EXPENSE_CATEGORIES, EXPENSE_STATUS_LABELS } from "@/features/expenses/expenses-shared";

type Expense = {
  id: string; category: string; description: string; amount: number; currency_code: string;
  expense_date: string; status: string; payment_method: string | null; reference: string | null;
  created_at: string;
  facilities?: { id?: string; name?: string } | null;
  created_by_profile?: { full_name?: string | null } | null;
};

type Facility = { id: string; name: string };

const STATUS_TONE: Record<string, string> = { recorded: "staff-status--issued", approved: "staff-status--info", paid: "staff-status--success", void: "staff-status--danger" };

function fmtMoney(amount: number, currency: string) {
  return `${Number(amount).toLocaleString("en-UG")} ${currency}`;
}

export function ExpenseDetailDialog({ expenseId, description, facilities, canManage }: { expenseId: string; description: string; facilities: Facility[]; canManage: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expense, setExpense] = useState<Expense | null>(null);
  const [mode, setMode] = useState<"view" | "edit" | "pay" | "approve" | "void">("view");
  const [pending, startTransition] = useTransition();

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await getExpenseAction(expenseId);
      if ("error" in result) { setError(result.error ?? "We couldn't load this expense."); setExpense(null); }
      else setExpense(result.expense as Expense);
    } catch {
      setError("We couldn't load this expense.");
    } finally {
      setLoading(false);
    }
  };

  const openDialog = () => { setOpen(true); setMode("view"); setError(""); void load(); };

  const run = (fn: () => Promise<{ error?: string; success?: boolean } | undefined>) => startTransition(async () => {
    const result = await fn();
    if (result?.error) setError(result.error);
    else { setError(""); setMode("view"); await load(); router.refresh(); }
  });

  const setStatus = (status: string) => {
    const fd = new FormData();
    fd.set("expense_id", expenseId);
    fd.set("status", status);
    run(() => updateExpenseStatusAction(null, fd));
  };

  return (
    <>
      <button className="workspace-link-trigger workspace-link-trigger--strong" onClick={openDialog} type="button">{description}</button>
      <WorkspaceDialog description={expense ? `${expense.category} · ${EXPENSE_STATUS_LABELS[expense.status] ?? expense.status}` : "Expense details"} eyebrow="Finance · Expenses" onClose={() => setOpen(false)} open={open} size="lg" title={expense?.description ?? description}>
        {loading ? <p className="workspace-dialog__state" role="status">Loading expense…</p> : null}
        {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
        {expense && mode === "view" ? (
          <div className="workspace-stack">
            <div className="workspace-figures">
              <div><span>Amount</span><strong>{fmtMoney(expense.amount, expense.currency_code)}</strong></div>
              <div><span>Status</span><strong>{EXPENSE_STATUS_LABELS[expense.status] ?? expense.status}</strong></div>
              <div><span>Date</span><strong>{expense.expense_date}</strong></div>
            </div>
            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Details</h3>{canManage ? <div style={{ display: "flex", gap: ".5rem", flexWrap: "wrap" }}>
                {expense.status === "recorded" ? <button className="btn btn--secondary btn--compact" onClick={() => setMode("edit")} type="button">Edit</button> : null}
                {expense.status === "recorded" ? <button className="btn btn--compact" onClick={() => setMode("approve")} type="button">Approve</button> : null}
                {expense.status === "approved" ? <button className="btn btn--compact" onClick={() => setMode("pay")} type="button">Mark paid</button> : null}
                {expense.status === "recorded" || expense.status === "approved" ? <button className="btn btn--secondary btn--compact" onClick={() => setMode("void")} type="button">Void</button> : null}
              </div> : null}</div>
              <dl className="workspace-detail-grid">
                <div><dt>Category</dt><dd>{expense.category}</dd></div>
                <div><dt>Facility</dt><dd>{expense.facilities?.name ?? "—"}</dd></div>
                <div><dt>Payment method</dt><dd>{expense.payment_method ?? "—"}</dd></div>
                <div><dt>Reference</dt><dd>{expense.reference ?? "—"}</dd></div>
                <div><dt>Recorded</dt><dd>{new Date(expense.created_at).toLocaleString()}{expense.created_by_profile?.full_name ? ` · ${expense.created_by_profile.full_name}` : ""}</dd></div>
              </dl>
            </section>
          </div>
        ) : null}

        {expense && mode === "edit" ? (
          <form action={(fd) => { fd.set("expense_id", expense.id); run(() => updateExpenseAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Edit expense</p>
            <select name="category" defaultValue={expense.category} required><option value="">Category…</option>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
            <input name="description" defaultValue={expense.description} placeholder="Description" required />
            <input name="amount" type="number" step="0.01" min="0" defaultValue={expense.amount} placeholder="Amount" required />
            <input name="expense_date" type="date" defaultValue={expense.expense_date?.slice(0, 10)} />
            <select name="facility_id" defaultValue={expense.facilities?.id ?? ""}><option value="">Facility (optional)…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
            <input name="payment_method" defaultValue={expense.payment_method ?? ""} placeholder="Payment method (cash/bank/mobile)" />
            <input name="reference" defaultValue={expense.reference ?? ""} placeholder="Reference / receipt no." />
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Save changes"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}

        {expense && mode === "approve" ? (
          <div className="workspace-stack">
            <p>Approve <strong>{expense.description}</strong> for <strong>{fmtMoney(expense.amount, expense.currency_code)}</strong>?</p>
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} onClick={() => setStatus("approved")} type="button">{pending ? "Approving…" : "Approve expense"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </div>
        ) : null}

        {expense && mode === "pay" ? (
          <form action={(fd) => { fd.set("expense_id", expense.id); fd.set("status", "paid"); run(() => updateExpenseStatusAction(null, fd)); }} className="staff-form-grid">
            <p className="billing-section-eyebrow">Record payment</p>
            <input name="payment_method" defaultValue={expense.payment_method ?? ""} placeholder="Payment method (cash/bank/mobile)" />
            <input name="reference" defaultValue={expense.reference ?? ""} placeholder="Payment reference / receipt no." />
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : `Mark paid — ${fmtMoney(expense.amount, expense.currency_code)}`}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </form>
        ) : null}

        {expense && mode === "void" ? (
          <div className="workspace-stack">
            <p>Void <strong>{expense.description}</strong>? This removes it from totals but keeps the record.</p>
            <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} onClick={() => setStatus("void")} type="button">{pending ? "Voiding…" : "Void expense"}</button><button className="btn btn--secondary btn--compact" onClick={() => setMode("view")} type="button">Cancel</button></div>
          </div>
        ) : null}
      </WorkspaceDialog>
    </>
  );
}
