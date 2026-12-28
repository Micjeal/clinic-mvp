import Link from "next/link";
import { CircleCheck, Search, SlidersHorizontal, Wrench, AlertTriangle } from "lucide-react";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getEquipmentData } from "@/server/actions/equipment.actions";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError } from "@/server/errors";
import { EquipmentWorkspace } from "@/features/equipment/components/equipment-workspace";
import { EQUIPMENT_STATUS_LABELS } from "@/features/equipment/equipment-shared";
import { listOrgFacilities } from "@/server/repositories/billing.repository";
import { createClient } from "@/lib/supabase/server";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { AutoSubmitSearchInput, AutoSubmitSelect } from "@/components/forms/auto-submit-fields";

export const metadata = { title: "Equipment" };

const FILTER_STATUSES = ["in_service", "under_maintenance", "out_of_service", "retired"];

function getParam(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export default async function EquipmentPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; status?: string | string[]; facility?: string | string[] }> }) {
  let data;
  try {
    data = await getEquipmentData();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const staff = await requirePermission(Permissions.EQUIPMENT_READ);
  const supabase = (await createClient()) as unknown as import("@supabase/supabase-js").SupabaseClient;
  const [facilities, departmentsRes] = await Promise.all([
    listOrgFacilities(staff.membership.organization_id),
    supabase.from("departments").select("id,name").eq("organization_id", staff.membership.organization_id).eq("is_active", true).order("name"),
  ]);

  const params = await searchParams;
  const search = getParam(params.q).toLowerCase();
  const requestedStatus = getParam(params.status);
  const statusFilter = FILTER_STATUSES.includes(requestedStatus) ? requestedStatus : "all";
  const facilityFilter = getParam(params.facility);

  const items = data.items as { id: string; name: string; asset_tag: string | null; serial_number: string | null; category: string | null; status: string; facility_id?: string | null; warranty_expiry?: string | null; equipment_maintenance?: { next_due_date: string | null }[] }[];
  const filtered = items.filter((e) => {
    const haystack = `${e.name} ${e.asset_tag ?? ""} ${e.serial_number ?? ""} ${e.category ?? ""}`.toLowerCase();
    return haystack.includes(search) && (statusFilter === "all" || e.status === statusFilter) && (!facilityFilter || e.facility_id === facilityFilter);
  });

  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const serviceDue = items.filter((e) => (e.equipment_maintenance ?? []).some((m) => m.next_due_date && m.next_due_date <= soon));
  const warrantyExpired = items.filter((e) => e.warranty_expiry && e.warranty_expiry < today && e.status !== "retired");
  const down = items.filter((e) => e.status === "under_maintenance" || e.status === "out_of_service").length;

  return (
    <div className="staff-page">
      <StaffPageHeader eyebrow="Operations" title="Equipment & maintenance" description="Assets register, service logs and downtime tracking." />

      <section aria-label="Equipment totals" className="billing-summary">
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--teal"><CircleCheck aria-hidden="true" /></span><span className="billing-metric__label">In service</span><strong>{items.filter((e) => e.status === "in_service").length}</strong><small>Of {items.length} assets</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--amber"><Wrench aria-hidden="true" /></span><span className="billing-metric__label">Down</span><strong>{down}</strong><small>Maintenance / out of service</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--blue"><AlertTriangle aria-hidden="true" /></span><span className="billing-metric__label">Service due</span><strong>{serviceDue.length}</strong><small>Next 30 days</small></article>
      </section>

      <SoftGetForm className="billing-invoice-tools">
        <label className="billing-search"><Search aria-hidden="true" /><span className="sr-only">Search equipment</span><AutoSubmitSearchInput defaultValue={search} name="q" placeholder="Search name, tag or serial" /></label>
        <label className="billing-status-filter"><SlidersHorizontal aria-hidden="true" /><span className="sr-only">Filter by status</span><AutoSubmitSelect defaultValue={statusFilter} name="status"><option value="all">All statuses</option>{FILTER_STATUSES.map((s) => <option key={s} value={s}>{EQUIPMENT_STATUS_LABELS[s]}</option>)}</AutoSubmitSelect></label>
        <label className="billing-status-filter"><span className="sr-only">Filter by facility</span><AutoSubmitSelect defaultValue={facilityFilter} name="facility"><option value="">All facilities</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</AutoSubmitSelect></label>
        {search || statusFilter !== "all" || facilityFilter ? <Link className="billing-clear-filter" href="/staff/equipment">Clear</Link> : null}
      </SoftGetForm>
      {warrantyExpired.length ? <p className="staff-table-sub" style={{ marginBottom: ".75rem" }}>{warrantyExpired.length} asset{warrantyExpired.length === 1 ? " has" : "s have"} expired warranty.</p> : null}

      <EquipmentWorkspace items={filtered as never} facilities={facilities} departments={(departmentsRes.data ?? []) as never} canManage={data.canManage} />
    </div>
  );
}
