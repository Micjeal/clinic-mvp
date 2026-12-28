import Link from "next/link";
import { Droplets, SearchX, TriangleAlert } from "lucide-react";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getBloodBankData } from "@/server/actions/bloodbank.actions";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError } from "@/server/errors";
import { BloodBankWorkspace } from "@/features/bloodbank/components/bloodbank-workspace";
import { BloodUnitRegisterDialog } from "@/features/bloodbank/components/blood-unit-register-dialog";
import { BLOOD_GROUPS, UNIT_STATUS_LABELS, daysUntil } from "@/features/bloodbank/bloodbank-shared";
import { listOrgFacilities } from "@/server/repositories/billing.repository";
import { createClient } from "@/lib/supabase/server";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { AutoSubmitSearchInput, AutoSubmitSelect } from "@/components/forms/auto-submit-fields";

export const metadata = { title: "Blood bank" };

type Unit = { id: string; unit_number: string; blood_group: string; component: string; status: string; expiry_date: string | null; donor_name: string | null; facility_id: string | null; facilities?: { id?: string; name?: string } | null };

function getParam(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export default async function BloodBankPage({ searchParams }: { searchParams: Promise<{ status?: string | string[]; group?: string | string[]; facility?: string | string[]; q?: string | string[] }> }) {
  const params = await searchParams;
  let data;
  try {
    data = await getBloodBankData();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const staff = await requirePermission(Permissions.BLOODBANK_READ);
  const supabase = (await createClient()) as unknown as import("@supabase/supabase-js").SupabaseClient;
  const [facilities, patientsRes] = await Promise.all([
    listOrgFacilities(staff.membership.organization_id),
    supabase.from("patients").select("id,first_name,last_name,patient_number").eq("organization_id", staff.membership.organization_id).eq("is_active", true).order("last_name").limit(500),
  ]);

  const statusFilter = getParam(params.status);
  const groupFilter = getParam(params.group);
  const facilityFilter = getParam(params.facility);
  const query = getParam(params.q).toLowerCase();
  const validStatuses = Object.keys(UNIT_STATUS_LABELS);

  const allUnits = data.units as Unit[];
  const availableUnits = allUnits.filter((u) => u.status === "available");
  const expiringUnits = allUnits.filter((u) => {
    const d = daysUntil(u.expiry_date);
    return d != null && d >= 0 && d <= 14 && (u.status === "available" || u.status === "reserved");
  });
  const lowStockGroups = BLOOD_GROUPS.filter((g) => availableUnits.filter((u) => u.blood_group === g).length < 3);
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const transfusionsThisMonth = (data.transfusions as { transfused_at: string }[]).filter((t) => new Date(t.transfused_at) >= monthStart).length;

  const filteredUnits = allUnits.filter((u) => {
    if (statusFilter && statusFilter !== "all" && validStatuses.includes(statusFilter) && u.status !== statusFilter) return false;
    if (groupFilter && u.blood_group !== groupFilter) return false;
    if (facilityFilter && u.facility_id !== facilityFilter) return false;
    if (query && !`${u.unit_number} ${u.donor_name ?? ""}`.toLowerCase().includes(query)) return false;
    return true;
  });
  const filteredTransfusions = (data.transfusions as { blood_unit_id?: string; patients?: { first_name?: string; last_name?: string; patient_number?: string } | null; blood_units?: { unit_number?: string } | null }[]).filter((t) => {
    if (!query) return true;
    const hay = `${t.blood_units?.unit_number ?? ""} ${t.patients?.first_name ?? ""} ${t.patients?.last_name ?? ""} ${t.patients?.patient_number ?? ""}`.toLowerCase();
    return hay.includes(query);
  });

  const hasFilters = Boolean(statusFilter || groupFilter || facilityFilter || query);

  return (
    <div className="staff-page">
      <StaffPageHeader eyebrow="Clinical" title="Blood bank" description="Blood unit inventory, crossmatch and transfusion records." />

      <section aria-label="Blood bank totals" className="billing-summary">
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--blue"><Droplets aria-hidden="true" /></span><span className="billing-metric__label">Available units</span><strong>{availableUnits.length}</strong><small>Ready to issue</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--amber"><TriangleAlert aria-hidden="true" /></span><span className="billing-metric__label">Expiring ≤14d</span><strong>{expiringUnits.length}</strong><small>Available or reserved</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--blue"><Droplets aria-hidden="true" /></span><span className="billing-metric__label">Low stock groups</span><strong>{lowStockGroups.length}</strong><small>Under 3 units each</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--teal"><Droplets aria-hidden="true" /></span><span className="billing-metric__label">Transfusions</span><strong>{transfusionsThisMonth}</strong><small>This month</small></article>
      </section>

      {lowStockGroups.length || expiringUnits.length ? (
        <p className="staff-table-empty" style={{ color: "#b45309" }}>
          {lowStockGroups.length ? `Low stock: ${lowStockGroups.join(", ")} — fewer than 3 available units. ` : ""}
          {expiringUnits.length ? `${expiringUnits.length} unit${expiringUnits.length === 1 ? "" : "s"} expire within 14 days.` : ""}
        </p>
      ) : null}

      <SoftGetForm className="billing-invoice-tools">
        <label className="billing-status-filter"><span className="sr-only">Search units and transfusions</span><AutoSubmitSearchInput defaultValue={query} name="q" placeholder="Search unit, donor, patient…" /></label>
        <label className="billing-status-filter"><span className="sr-only">Filter by status</span><AutoSubmitSelect defaultValue={statusFilter || "all"} name="status"><option value="all">All statuses</option>{validStatuses.map((s) => <option key={s} value={s}>{UNIT_STATUS_LABELS[s]}</option>)}</AutoSubmitSelect></label>
        <label className="billing-status-filter"><span className="sr-only">Filter by blood group</span><AutoSubmitSelect defaultValue={groupFilter} name="group"><option value="">All groups</option>{BLOOD_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}</AutoSubmitSelect></label>
        <label className="billing-status-filter"><span className="sr-only">Filter by facility</span><AutoSubmitSelect defaultValue={facilityFilter} name="facility"><option value="">All facilities</option>{facilities.map((f: { id: string; name: string }) => <option key={f.id} value={f.id}>{f.name}</option>)}</AutoSubmitSelect></label>
        {hasFilters ? <Link className="billing-clear-filter" href="/staff/bloodbank">Clear</Link> : null}
      </SoftGetForm>

      {data.canManage ? <div className="billing-invoice-tools"><BloodUnitRegisterDialog facilities={facilities as never} /></div> : null}

      <BloodBankWorkspace units={filteredUnits as never} transfusions={filteredTransfusions as never} facilities={facilities} patients={(patientsRes.data ?? []) as never} canManage={data.canManage} />
    </div>
  );
}
