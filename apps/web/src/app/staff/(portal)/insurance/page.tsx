import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { InsuranceWorkspace } from "@/features/insurance/components/insurance-workspace-client";
import { listInsuranceClaims } from "@/server/services/insurance.service";
import { hasRolePermission } from "@/server/repositories/staff.repository";
import { requirePermission } from "@/server/permissions/require-permission";
import { AuthorizationError } from "@/server/errors";
import { Permissions } from "@clinic/permissions";
import type { InsuranceClaimRow } from "@/features/insurance/components/insurance-workspace-client";

export const metadata = { title: "Insurance" };

export default async function InsurancePage() {
  let claims: InsuranceClaimRow[] = [];
  let canCreateClaim = false;
  try {
    const staff = await requirePermission(Permissions.INSURANCE_READ);
    const [loadedClaims, canCreate] = await Promise.all([
      listInsuranceClaims(),
      hasRolePermission(staff.membership.role_id, Permissions.INSURANCE_CLAIM_CREATE).catch(() => false),
    ]);
    claims = loadedClaims as InsuranceClaimRow[];
    canCreateClaim = canCreate;
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }

  return <InsuranceWorkspace canCreateClaim={canCreateClaim} claims={claims} />;
}
