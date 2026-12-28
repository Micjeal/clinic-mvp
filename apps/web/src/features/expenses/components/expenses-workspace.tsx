"use client";

import { ExpenseDetailDialog } from "@/features/expenses/components/expense-detail-dialog";
import { ExpenseRegisterDialog } from "@/features/expenses/components/expense-register-dialog";
import { EXPENSE_STATUS_LABELS } from "@/features/expenses/expenses-shared";

type Expense = { id: string; category: string; description: string; amount: number; currency_code: string; expense_date: string; status: string; reference: string | null; facilities?: { name?: string } | null };

const STATUS_TONE: Record<string, string> = { recorded: "staff-status--issued", approved: "staff-status--info", paid: "staff-status--success", void: "staff-status--danger" };

export function ExpensesWorkspace({ items, facilities, canManage }: { items: Expense[]; facilities: { id: string; name: string }[]; canManage: boolean }) {
  return (
    <section className="staff-panel">
      <div className="staff-panel__header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: ".75rem", flexWrap: "wrap" }}>
        <div><h2>Expenses</h2><p className="staff-table-sub">{items.length} {items.length === 1 ? "record" : "records"}</p></div>
        {canManage ? <ExpenseRegisterDialog facilities={facilities} /> : null}
      </div>
      <div className="staff-table-wrap"><table className="staff-table">
        <thead><tr><th>Date</th><th>Expense</th><th>Category</th><th>Facility</th><th className="staff-col-amount">Amount</th><th>Status</th></tr></thead>
        <tbody>
          {items.length === 0 ? <tr><td colSpan={6} className="staff-table-empty">No expenses recorded yet.</td></tr> : items.map((i) => (
            <tr key={i.id}>
              <td>{i.expense_date}</td>
              <td><ExpenseDetailDialog expenseId={i.id} description={i.description} facilities={facilities} canManage={canManage} />{i.reference ? <span className="staff-table-sub"> ref {i.reference}</span> : null}</td>
              <td>{i.category}</td>
              <td>{i.facilities?.name ?? "—"}</td>
              <td className="staff-col-amount"><strong>{Number(i.amount).toLocaleString("en-UG")}</strong> {i.currency_code}</td>
              <td><span className={`staff-status ${STATUS_TONE[i.status] ?? ""}`}>{EXPENSE_STATUS_LABELS[i.status] ?? i.status}</span></td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}
