import { AuthenticationError, AuthorizationError, PasswordChangeRequiredError } from "@/server/errors";
import { getOperationalReports, type ReportRange } from "@/server/services/reports.service";
import { getStaffPortalContext } from "@/server/services/staff-portal.service";

const validRanges: ReportRange[] = [7, 30, 90];

function csvCell(value: unknown) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const requestedRange = Number(url.searchParams.get("range"));
  const range = validRanges.includes(requestedRange as ReportRange) ? requestedRange as ReportRange : 7;
  try {
    const context = await getStaffPortalContext();
    const report = await getOperationalReports(context.timezone, range);
    const rows: unknown[][] = [
      ["Clinic operational report", context.organization],
      ["Period", `${report.firstDay} to ${report.today}`],
      ["Appointments today", report.appointmentsToday],
      [`Appointments (${range} days)`, report.appointmentsInRange],
      ["Encounters today", report.encountersToday],
      ["Encounters overall", report.encountersTotal],
      ["Revenue collected to date (UGX)", report.revenueCollected],
      ["Outstanding balance (UGX)", report.revenueOutstanding],
      ["Open insurance claims", report.openClaims],
      ["Lab orders pending", report.labPending],
      ["Imaging pending", report.imagingPending],
      ["Active admissions", report.admissionsActive],
      ["Registered patients", report.patientsTotal],
      ["Active queue", report.queueActive],
      [],
      ["Period start", "Period end", "Appointments", "Encounters"],
      ...report.activity.map((item) => [item.date, item.endDate, item.appointments, item.encounters]),
      [],
      ["Appointment status", "Count"],
      ...report.appointmentStatuses.map((item) => [item.status, item.count]),
      [],
      ["Queue stage", "Count"],
      ...report.queueStages.map((item) => [item.status, item.count]),
      [],
      ["Outstanding balance age", "Amount (UGX)"],
      ["0-30 days", report.debtorAging.current],
      ["31-60 days", report.debtorAging.days30],
      ["61-90 days", report.debtorAging.days60],
      ["Over 90 days", report.debtorAging.days90],
    ];
    const body = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="clinic-report-${range}-days.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AuthenticationError) return new Response("Unauthorized", { status: 401 });
    if (error instanceof PasswordChangeRequiredError) return Response.redirect(new URL("/staff/change-password", url.origin), 303);
    if (error instanceof AuthorizationError) return new Response("Forbidden", { status: 403 });
    return new Response("Unable to export this report", { status: 500 });
  }
}
