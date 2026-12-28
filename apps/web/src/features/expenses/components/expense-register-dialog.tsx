"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { createExpenseAction } from "@/server/actions/expenses.actions";
import { EXPENSE_CATEGORIES } from "@/features/expenses/expenses-shared";

type Facility = { id: string; name: string };

export function ExpenseRegisterDialog({ facilities, triggerClassName }: { facilities: Facility[]; triggerClassName?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  const submit = (formData: FormData) => startTransition(async () => {
    const result = await createExpenseAction(null, formData);
    if (result?.error) setError(result.error);
    else { setError(""); setOpen(false); router.refresh(); }
  });

  return (
    <>
      <button className={triggerClassName ?? "btn btn--primary"} onClick={() => { setError(""); setOpen(true); }} type="button"><Plus aria-hidden="true" />Record expense</button>
      <WorkspaceDialog eyebrow="Finance · Expenses" onClose={() => setOpen(false)} open={open} size="lg" title="Record expense">
        <form action={submit} className="staff-form-grid">
          <select name="category" required><option value="">Category…</option>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          <input name="description" placeholder="Description" required />
          <input name="amount" type="number" step="0.01" min="0" placeholder="Amount" required />
          <input name="expense_date" type="date" />
          <select name="facility_id"><option value="">Facility (optional)…</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <input name="payment_method" placeholder="Payment method (cash/bank/mobile)" />
          <input name="reference" placeholder="Reference / receipt no." />
          {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
          <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Record"}</button><button className="btn btn--secondary btn--compact" onClick={() => setOpen(false)} type="button">Cancel</button></div>
        </form>
      </WorkspaceDialog>
    </>
  );
}
