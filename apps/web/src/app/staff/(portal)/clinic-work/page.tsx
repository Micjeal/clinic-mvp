import { AuthorizationError } from "@/server/errors";
import { getClinicWorkItems } from "@/server/services/clinic-work.service";
import { ClinicWorkDashboard } from "@/features/staff/components/clinic-work-dashboard";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";

export const metadata = { title: "Clinic work" };

export default async function ClinicWorkPage() {
  try {
    const items = await getClinicWorkItems();
    return <ClinicWorkDashboard items={items} />;
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
}
