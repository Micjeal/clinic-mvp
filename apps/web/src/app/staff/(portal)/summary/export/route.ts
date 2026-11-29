import { AuthenticationError, AuthorizationError, PasswordChangeRequiredError } from "@/server/errors";
import { getStaffSummaryFinance } from "@/server/services/summary.service";
import { getStaffPortalContext } from "@/server/services/staff-portal.service";

function csvCell(value: unknown) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const period = url.searchParams.get("period") === "12m" ? "12m" : "year";
  try {
    const context = await getStaffPortalContext();
    const finance = await getStaffSummaryFinance(context.timezone, period);
    const rows: unknown[][] = [
      ["Clinic summary", context.organization],
      ["Period", finance.periodLabel],
      ["Currency shown", finance.currencyCode],
      ["Payments collected", finance.canReadBilling ? finance.collected : "Restricted"],
      ["Expenses recorded", finance.recordedExpenses ?? "Restricted"],
      ["Outstanding invoices", finance.outstanding ?? "Restricted"],
      [],
      ["Month", "Payments collected", "Currency"],
      ...finance.monthly.map((item) => [item.label, item.collected, finance.currencyCode]),
    ];
    const body = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="clinic-summary-${finance.year}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AuthenticationError) return new Response("Unauthorized", { status: 401 });
    if (error instanceof PasswordChangeRequiredError) return Response.redirect(new URL("/staff/change-password", url.origin), 303);
    if (error instanceof AuthorizationError) return new Response("Forbidden", { status: 403 });
    return new Response("Unable to export this summary", { status: 500 });
  }
}
