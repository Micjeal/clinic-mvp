import Link from "next/link";
import { CircleDollarSign, FileText, Search, SlidersHorizontal, Wallet } from "lucide-react";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getExpensesData } from "@/server/actions/expenses.actions";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError } from "@/server/errors";
import { ExpensesWorkspace } from "@/features/expenses/components/expenses-workspace";
import { EXPENSE_CATEGORIES, EXPENSE_STATUS_LABELS } from "@/features/expenses/expenses-shared";
import { listOrgFacilities } from "@/server/repositories/billing.repository";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { AutoSubmitSearchInput, AutoSubmitSelect } from "@/components/forms/auto-submit-fields";

export const metadata = { title: "Expenses" };

const FILTER_STATUSES = ["recorded", "approved", "paid", "void"];

function getParam(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; status?: string | string[]; category?: string | string[]; facility?: string | string[] }> }) {
  let data;
  try {
    data = await getExpensesData();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const staff = await requirePermission(Permissions.EXPENSES_READ);
  const facilities = await listOrgFacilities(staff.membership.organization_id);

  const params = await searchParams;
  const search = getParam(params.q).toLowerCase();
  const requestedStatus = getParam(params.status);
  const statusFilter = FILTER_STATUSES.includes(requestedStatus) ? requestedStatus : "all";
  const categoryFilter = getParam(params.category);
  const facilityFilter = getParam(params.facility);

  const items = data.items as { id: string; description: string; reference: string | null; category: string; status: string; amount: number; facility_id?: string | null }[];
  const filtered = items.filter((i) => {
    const haystack = `${i.description} ${i.reference ?? ""} ${i.category}`.toLowerCase();
    return haystack.includes(search)
      && (statusFilter === "all" || i.status === statusFilter)
      && (!categoryFilter || i.category === categoryFilter)
      && (!facilityFilter || i.facility_id === facilityFilter);
  });

  const active = items.filter((i) => i.status !== "void");
  const pendingApproval = active.filter((i) => i.status === "recorded");
  const paidTotal = active.filter((i) => i.status === "paid").reduce((s, i) => s + Number(i.amount), 0);
  const committed = active.filter((i) => i.status === "approved").reduce((s, i) => s + Number(i.amount), 0);

  return (
    <div className="staff-page">
      <StaffPageHeader eyebrow="Finance" title="Expenses" description="Facility spending — record, approve and track." />

      <section aria-label="Expense totals" className="billing-summary">
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--amber"><Wallet aria-hidden="true" /></span><span className="billing-metric__label">Awaiting approval</span><strong>{pendingApproval.length}</strong><small>{pendingApproval.reduce((s, i) => s + Number(i.amount), 0).toLocaleString("en-UG")} UGX</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--blue"><FileText aria-hidden="true" /></span><span className="billing-metric__label">Approved</span><strong>{committed.toLocaleString("en-UG")} UGX</strong><small>Committed spend</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--teal"><CircleDollarSign aria-hidden="true" /></span><span className="billing-metric__label">Paid out</span><strong>{paidTotal.toLocaleString("en-UG")} UGX</strong><small>Settled expenses</small></article>
      </section>

      <SoftGetForm className="billing-invoice-tools">
        <label className="billing-search"><Search aria-hidden="true" /><span className="sr-only">Search expenses</span><AutoSubmitSearchInput defaultValue={search} name="q" placeholder="Search description or reference" /></label>
        <label className="billing-status-filter"><SlidersHorizontal aria-hidden="true" /><span className="sr-only">Filter by status</span><AutoSubmitSelect defaultValue={statusFilter} name="status"><option value="all">All statuses</option>{FILTER_STATUSES.map((s) => <option key={s} value={s}>{EXPENSE_STATUS_LABELS[s]}</option>)}</AutoSubmitSelect></label>
        <label className="billing-status-filter"><span className="sr-only">Filter by category</span><AutoSubmitSelect defaultValue={categoryFilter} name="category"><option value="">All categories</option>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</AutoSubmitSelect></label>
        <label className="billing-status-filter"><span className="sr-only">Filter by facility</span><AutoSubmitSelect defaultValue={facilityFilter} name="facility"><option value="">All facilities</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</AutoSubmitSelect></label>
        {search || statusFilter !== "all" || categoryFilter || facilityFilter ? <Link className="billing-clear-filter" href="/staff/expenses">Clear</Link> : null}
      </SoftGetForm>

      <ExpensesWorkspace items={filtered as never} facilities={facilities} canManage={data.canManage} />
    </div>
  );
}
