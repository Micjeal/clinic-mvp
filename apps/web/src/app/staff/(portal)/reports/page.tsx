import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { ManagementReports } from "@/features/reports/components/management-reports";
import { getOperationalReports, type ReportRange } from "@/server/services/reports.service";
import { getStaffPortalContext } from "@/server/services/staff-portal.service";
import { AuthorizationError } from "@/server/errors";

export const metadata = { title: "Reports" };

const ranges: ReportRange[] = [7, 30, 90];

function parseRange(value?: string | string[]): ReportRange {
  const candidate = Number(Array.isArray(value) ? value[0] : value);
  return ranges.includes(candidate as ReportRange) ? candidate as ReportRange : 7;
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string | string[] }> }) {
  const params = await searchParams;
  const range = parseRange(params.range);
  let report;
  let context;
  try {
    context = await getStaffPortalContext();
    report = await getOperationalReports(context.timezone, range);
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }

  const generatedAt = new Intl.DateTimeFormat("en-UG", { timeZone: context.timezone, dateStyle: "medium", timeStyle: "short" }).format(new Date());

  return <ManagementReports
    organization={context.organization}
    timeZone={context.timezone}
    generatedAt={generatedAt}
    report={report}
    exportUrl={`/staff/reports/export?range=${range}`}
  />;
}
