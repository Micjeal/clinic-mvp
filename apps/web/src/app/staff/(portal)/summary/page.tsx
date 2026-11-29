import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { StaffSummaryDashboard } from "@/features/staff/components/staff-summary-dashboard";
import { getOperationalReports } from "@/server/services/reports.service";
import { getStaffSummaryFinance } from "@/server/services/summary.service";
import { getStaffPortalContext } from "@/server/services/staff-portal.service";
import { AuthorizationError } from "@/server/errors";

export const metadata = { title: "Summary" };

export default async function SummaryPage({ searchParams }: { searchParams: Promise<{ period?: string | string[] }> }) {
  try {
    const context = await getStaffPortalContext();
    const params = await searchParams;
    const periodValue = Array.isArray(params.period) ? params.period[0] : params.period;
    const period = periodValue === "12m" ? "12m" : "year";
    const [operations, finance] = await Promise.all([
      getOperationalReports(context.timezone, 30),
      getStaffSummaryFinance(context.timezone, period),
    ]);
    const permissions = new Set(context.permissions ?? []);

    return <StaffSummaryDashboard
      name={context.name}
      finance={finance}
      operations={{
        appointmentsToday: operations.appointmentsToday,
        queueActive: operations.queueActive,
        labPending: operations.labPending,
        imagingPending: operations.imagingPending,
        patientsTotal: operations.patientsTotal,
      }}
      timeZone={context.timezone}
      canCreateInvoice={permissions.has("billing.invoice.create")}
      canReadExpenses={permissions.has("expenses.read")}
      canReadAppointments={permissions.has("appointment.read")}
      canReadQueue={permissions.has("queue.read")}
      canReadLab={permissions.has("lab.read")}
      canReadRadiology={permissions.has("radiology.read")}
    />;
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
}
