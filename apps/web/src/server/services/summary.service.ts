import "server-only";
import { Permissions } from "@clinic/permissions";
import { createClient } from "@/lib/supabase/server";
import { facilityLocalDateTimeToInstant } from "@/lib/facility-time";
import { localDateKey } from "@/features/appointments/utils/staff-appointments";
import { requirePermission } from "@/server/permissions/require-permission";
import { hasRolePermission } from "@/server/repositories/staff.repository";

type DbRow = Record<string, any>;

async function fetchAll(query: any, orderColumn: string): Promise<DbRow[]> {
  const rows: DbRow[] = [];
  for (let offset = 0; offset < 100000; offset += 1000) {
    const { data, error } = await query.order(orderColumn, { ascending: false }).range(offset, offset + 999);
    if (error) throw error;
    const page = (data ?? []) as DbRow[];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

function localMidnight(dateKey: string, timeZone: string) {
  return facilityLocalDateTimeToInstant(`${dateKey}T00:00`, timeZone)?.toISOString() ?? `${dateKey}T00:00:00.000Z`;
}

function shiftMonth(monthKey: string, amount: number) {
  const [year, month] = monthKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1 + amount, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function getStaffSummaryFinance(timeZone = "Africa/Kampala", period: "year" | "12m" = "year") {
  const staff = await requirePermission(Permissions.REPORTS_READ);
  const organizationId = staff.membership.organization_id;
  const [canReadBilling, canReadExpenses] = await Promise.all([
    hasRolePermission(staff.membership.role_id, Permissions.BILLING_READ),
    hasRolePermission(staff.membership.role_id, Permissions.EXPENSES_READ),
  ]);

  const supabase = (await createClient()) as unknown as import("@supabase/supabase-js").SupabaseClient;
  const currentDay = localDateKey(new Date().toISOString(), timeZone);
  const year = Number(currentDay.slice(0, 4));
  const currentMonth = currentDay.slice(0, 7);
  const firstMonth = period === "year" ? `${year}-01` : shiftMonth(currentMonth, -11);
  const endMonth = period === "year" ? `${year + 1}-01` : shiftMonth(currentMonth, 1);
  const startDate = `${firstMonth}-01`;
  const endDate = `${endMonth}-01`;
  const startAt = localMidnight(startDate, timeZone);
  const endAt = localMidnight(endDate, timeZone);
  const monthKeys = Array.from({ length: 12 }, (_, index) => shiftMonth(firstMonth, index));
  const monthLabels = monthKeys.map((key) => {
    const date = new Date(`${key}-01T12:00:00Z`);
    const monthLabel = new Intl.DateTimeFormat("en-UG", { month: "short", timeZone: "UTC" }).format(date);
    return period === "year" ? monthLabel : `${monthLabel} '${key.slice(2, 4)}`;
  });

  const [payments, expenses, invoices] = await Promise.all([
    canReadBilling ? fetchAll(
      supabase.from("payments")
        .select("id,invoice_id,patient_id,amount,currency_code,paid_at,payment_method,status,patients!payments_patient_id_fkey(first_name,last_name,patient_number),invoices!payments_invoice_id_fkey(invoice_number)")
        .eq("organization_id", organizationId).gte("paid_at", startAt).lt("paid_at", endAt),
      "paid_at",
    ) : Promise.resolve([]),
    canReadExpenses ? fetchAll(
      supabase.from("expenses").select("amount,currency_code,expense_date,status")
        .eq("organization_id", organizationId).gte("expense_date", startDate).lt("expense_date", endDate).neq("status", "void"),
      "expense_date",
    ) : Promise.resolve([]),
    canReadBilling ? fetchAll(
      supabase.from("invoices").select("balance,currency_code,status")
        .eq("organization_id", organizationId).in("status", ["issued", "partially_paid"]).gt("balance", 0),
      "updated_at",
    ) : Promise.resolve([]),
  ]);

  const currencyFrequency = new Map<string, number>();
  for (const payment of payments) {
    if (payment.status === "completed") {
      const code = String(payment.currency_code || "UGX");
      currencyFrequency.set(code, (currencyFrequency.get(code) ?? 0) + 1);
    }
  }
  const currencyCode = [...currencyFrequency.entries()].sort((a, b) => b[1] - a[1])[0]?.[0]
    ?? String(expenses[0]?.currency_code ?? "UGX");
  const monthly = Array.from({ length: 12 }, (_, index) => ({ month: index + 1, label: monthLabels[index], collected: 0 }));
  const monthIndexes = new Map(monthKeys.map((key, index) => [key, index]));
  let collected = 0;
  for (const payment of payments) {
    if (payment.status !== "completed" || payment.currency_code !== currencyCode) continue;
    const amount = Number(payment.amount ?? 0);
    collected += amount;
    const monthIndex = monthIndexes.get(localDateKey(String(payment.paid_at), timeZone).slice(0, 7));
    if (monthIndex != null) monthly[monthIndex].collected += amount;
  }
  const recordedExpenses = canReadExpenses
    ? expenses.reduce((sum, expense) => sum + (expense.currency_code === currencyCode ? Number(expense.amount ?? 0) : 0), 0)
    : null;
  const outstanding = canReadBilling
    ? invoices.reduce((sum, invoice) => sum + (invoice.currency_code === currencyCode ? Number(invoice.balance ?? 0) : 0), 0)
    : null;

  return {
    year,
    period,
    periodLabel: period === "year" ? `Calendar year ${year}` : "Last 12 months",
    currencyCode,
    canReadBilling,
    canReadExpenses,
    collected,
    recordedExpenses,
    outstanding,
    balanceAfterExpenses: !canReadBilling || recordedExpenses == null ? null : collected - recordedExpenses,
    monthly,
    recentPayments: payments.slice(0, 30).map((payment) => {
      const patient = payment.patients as { first_name?: string | null; last_name?: string | null; patient_number?: string | null } | null;
      const invoice = payment.invoices as { invoice_number?: string | null } | null;
      return {
        id: String(payment.id),
        invoiceId: String(payment.invoice_id),
        invoiceNumber: invoice?.invoice_number ?? String(payment.invoice_id),
        patientName: [patient?.first_name, patient?.last_name].filter(Boolean).join(" ") || "Patient",
        patientNumber: patient?.patient_number ?? "",
        amount: Number(payment.amount ?? 0),
        currencyCode: String(payment.currency_code || "UGX"),
        date: String(payment.paid_at),
        method: String(payment.payment_method ?? "other"),
        status: String(payment.status ?? "pending"),
      };
    }),
  };
}
