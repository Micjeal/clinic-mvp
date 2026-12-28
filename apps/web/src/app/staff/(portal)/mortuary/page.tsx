import Link from "next/link";
import { FileText, Search, SlidersHorizontal, UserCheck, Users } from "lucide-react";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getMortuaryData } from "@/server/actions/mortuary.actions";
import { createClient } from "@/lib/supabase/server";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError } from "@/server/errors";
import { MortuaryWorkspace } from "@/features/mortuary/components/mortuary-workspace";
import { listOrgFacilities } from "@/server/repositories/billing.repository";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { AutoSubmitSearchInput, AutoSubmitSelect } from "@/components/forms/auto-submit-fields";

export const metadata = { title: "Mortuary" };

const STATUS_LABELS: Record<string, string> = { in_mortuary: "In mortuary", released: "Released", transferred: "Transferred" };
const FILTER_STATUSES = ["in_mortuary", "released", "transferred"];

function getParam(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export default async function MortuaryPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; status?: string | string[]; facility?: string | string[] }> }) {
  let data;
  try {
    data = await getMortuaryData();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const staff = await requirePermission(Permissions.MORTUARY_READ);
  const supabase = (await createClient()) as unknown as import("@supabase/supabase-js").SupabaseClient;
  const { data: patients } = await supabase.from("patients").select("id,first_name,last_name,patient_number").eq("organization_id", staff.membership.organization_id).eq("is_active", true).order("last_name").limit(500);
  const facilities = await listOrgFacilities(staff.membership.organization_id);

  const params = await searchParams;
  const search = getParam(params.q).toLowerCase();
  const requestedStatus = getParam(params.status);
  const statusFilter = FILTER_STATUSES.includes(requestedStatus) ? requestedStatus : "all";
  const facilityFilter = getParam(params.facility);

  const entries = (data.entries as { id: string; deceased_name: string; status: string; facility_id?: string; patients?: { first_name?: string; last_name?: string; patient_number?: string } | null }[]);
  const filtered = entries.filter((e) => {
    const p = e.patients;
    const haystack = `${e.deceased_name} ${p?.first_name ?? ""} ${p?.last_name ?? ""} ${p?.patient_number ?? ""}`.toLowerCase();
    return haystack.includes(search) && (statusFilter === "all" || e.status === statusFilter) && (!facilityFilter || e.facility_id === facilityFilter);
  });

  const inMortuary = entries.filter((e) => e.status === "in_mortuary").length;
  const released = entries.filter((e) => e.status === "released").length;
  const transferred = entries.filter((e) => e.status === "transferred").length;

  return (
    <div className="staff-page">
      <StaffPageHeader eyebrow="Operations" title="Mortuary" description="Deceased register and release tracking." />

      <section aria-label="Mortuary totals" className="billing-summary">
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--amber"><Users aria-hidden="true" /></span><span className="billing-metric__label">In mortuary</span><strong>{inMortuary}</strong><small>Awaiting release</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--teal"><UserCheck aria-hidden="true" /></span><span className="billing-metric__label">Released</span><strong>{released}</strong><small>To family / funeral homes</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--blue"><FileText aria-hidden="true" /></span><span className="billing-metric__label">Transferred</span><strong>{transferred}</strong><small>To another facility</small></article>
      </section>

      <SoftGetForm className="billing-invoice-tools">
        <label className="billing-search"><Search aria-hidden="true" /><span className="sr-only">Search register</span><AutoSubmitSearchInput defaultValue={search} name="q" placeholder="Search name or patient" /></label>
        <label className="billing-status-filter"><SlidersHorizontal aria-hidden="true" /><span className="sr-only">Filter by status</span><AutoSubmitSelect defaultValue={statusFilter} name="status"><option value="all">All statuses</option>{FILTER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</AutoSubmitSelect></label>
        <label className="billing-status-filter"><span className="sr-only">Filter by facility</span><AutoSubmitSelect defaultValue={facilityFilter} name="facility"><option value="">All facilities</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</AutoSubmitSelect></label>
        {search || statusFilter !== "all" || facilityFilter ? <Link className="billing-clear-filter" href="/staff/mortuary">Clear</Link> : null}
      </SoftGetForm>

      <MortuaryWorkspace entries={filtered as never} facilities={facilities} patients={(patients ?? []) as never} canManage={data.canManage} />
    </div>
  );
}
