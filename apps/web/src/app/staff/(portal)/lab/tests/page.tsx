import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getLabTests, getLabOrderForm } from "@/server/services/lab.service";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError } from "@/server/errors";
import { LabTestForm } from "@/features/lab/components/lab-test-form";
import { LabTestCatalog } from "@/features/lab/components/lab-test-catalog";
import Link from "next/link";
import { FlaskConical } from "lucide-react";

export const metadata = { title: "Lab test catalog" };

export default async function LabTestsPage() {
  let tests;
  try {
    tests = await getLabTests();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const canManage = await requirePermission(Permissions.DEPARTMENT_MANAGE).then(() => true).catch(() => false);
  const departments = canManage ? (await getLabOrderForm().catch(() => ({ departments: [] }))).departments : [];
  return (
    <div className="staff-page">
      <div className="staff-page-heading staff-page-heading--doctor lab-order-heading">
        <div className="staff-doctor-avatar lab-order-heading__icon" aria-hidden="true"><FlaskConical size={26} /></div>
        <div className="doctor-identity-copy">
          <p className="eyebrow">Clinical · Laboratory</p>
          <h1>Test catalog</h1>
          <p>Tests available for ordering — edit details and prices here.</p>
        </div>
        <div className="staff-page-heading__actions"><Link className="btn btn--secondary" href="/staff/lab">← Back to laboratory</Link></div>
      </div>
      {canManage ? (
        <section className="staff-panel lab-add-panel">
          <div className="staff-panel__header">
            <div>
              <h2>Add a test</h2>
              <p className="lab-add-panel__sub">Create a catalog entry — it becomes orderable once saved.</p>
            </div>
          </div>
          <LabTestForm canManage={canManage} departments={departments as never} />
        </section>
      ) : null}
      <LabTestCatalog canManage={canManage} departments={departments as never} tests={tests as never} />
    </div>
  );
}
