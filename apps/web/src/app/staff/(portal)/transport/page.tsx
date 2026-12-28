import Link from "next/link";
import { Ambulance, CircleCheck, Search, Siren, SlidersHorizontal } from "lucide-react";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getTransportData } from "@/server/actions/transport.actions";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError } from "@/server/errors";
import { TransportWorkspace } from "@/features/transport/components/transport-workspace";
import { TRANSPORT_STATUS_LABELS, TRANSPORT_TYPE_LABELS, TRANSPORT_PRIORITY_LABELS } from "@/features/transport/transport-shared";
import { listOrgFacilities } from "@/server/repositories/billing.repository";
import { createClient } from "@/lib/supabase/server";
import { SoftGetForm } from "@/components/forms/soft-get-form";
import { AutoSubmitSearchInput, AutoSubmitSelect } from "@/components/forms/auto-submit-fields";

export const metadata = { title: "Transport" };

const FILTER_STATUSES = ["requested", "assigned", "en_route", "completed", "cancelled"];
const FILTER_TYPES = ["pickup", "dropoff", "transfer", "emergency"];
const FILTER_PRIORITIES = ["routine", "urgent", "emergency"];

function getParam(value?: string | string[]) {
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export default async function TransportPage({ searchParams }: { searchParams: Promise<{ q?: string | string[]; status?: string | string[]; type?: string | string[]; priority?: string | string[] }> }) {
  let data;
  try {
    data = await getTransportData();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const staff = await requirePermission(Permissions.TRANSPORT_READ);
  const supabase = (await createClient()) as unknown as import("@supabase/supabase-js").SupabaseClient;
  const [facilities, patientsRes] = await Promise.all([
    listOrgFacilities(staff.membership.organization_id),
    supabase.from("patients").select("id,first_name,last_name,patient_number").eq("organization_id", staff.membership.organization_id).eq("is_active", true).order("last_name").limit(500),
  ]);

  const params = await searchParams;
  const search = getParam(params.q).toLowerCase();
  const requestedStatus = getParam(params.status);
  const statusFilter = FILTER_STATUSES.includes(requestedStatus) ? requestedStatus : "all";
  const typeFilter = getParam(params.type);
  const priorityFilter = getParam(params.priority);

  const requests = data.requests as { id: string; request_type: string; status: string; priority: string; pickup_location: string; destination: string | null; patients?: { first_name?: string; last_name?: string; patient_number?: string } | null }[];
  const filtered = requests.filter((r) => {
    const p = r.patients;
    const haystack = `${p?.first_name ?? ""} ${p?.last_name ?? ""} ${p?.patient_number ?? ""} ${r.pickup_location} ${r.destination ?? ""}`.toLowerCase();
    return haystack.includes(search)
      && (statusFilter === "all" || r.status === statusFilter)
      && (!typeFilter || r.request_type === typeFilter)
      && (!priorityFilter || r.priority === priorityFilter);
  });

  const active = requests.filter((r) => !["completed", "cancelled"].includes(r.status));
  const enRoute = requests.filter((r) => r.status === "en_route").length;
  const emergencies = requests.filter((r) => r.priority === "emergency" && !["completed", "cancelled"].includes(r.status)).length;

  return (
    <div className="staff-page">
      <StaffPageHeader eyebrow="Operations" title="Transport & ambulance" description="Patient transport requests and dispatch." />

      <section aria-label="Transport totals" className="billing-summary">
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--blue"><Ambulance aria-hidden="true" /></span><span className="billing-metric__label">Active</span><strong>{active.length}</strong><small>Open requests</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--teal"><CircleCheck aria-hidden="true" /></span><span className="billing-metric__label">En route</span><strong>{enRoute}</strong><small>On the road now</small></article>
        <article className="billing-metric"><span className="billing-metric__icon billing-metric__icon--amber"><Siren aria-hidden="true" /></span><span className="billing-metric__label">Emergencies</span><strong>{emergencies}</strong><small>Unresolved urgent</small></article>
      </section>

      <SoftGetForm className="billing-invoice-tools">
        <label className="billing-search"><Search aria-hidden="true" /><span className="sr-only">Search requests</span><AutoSubmitSearchInput defaultValue={search} name="q" placeholder="Search patient or route" /></label>
        <label className="billing-status-filter"><SlidersHorizontal aria-hidden="true" /><span className="sr-only">Filter by status</span><AutoSubmitSelect defaultValue={statusFilter} name="status"><option value="all">All statuses</option>{FILTER_STATUSES.map((s) => <option key={s} value={s}>{TRANSPORT_STATUS_LABELS[s]}</option>)}</AutoSubmitSelect></label>
        <label className="billing-status-filter"><span className="sr-only">Filter by type</span><AutoSubmitSelect defaultValue={typeFilter} name="type"><option value="">All types</option>{FILTER_TYPES.map((t) => <option key={t} value={t}>{TRANSPORT_TYPE_LABELS[t]}</option>)}</AutoSubmitSelect></label>
        <label className="billing-status-filter"><span className="sr-only">Filter by priority</span><AutoSubmitSelect defaultValue={priorityFilter} name="priority"><option value="">All priorities</option>{FILTER_PRIORITIES.map((p) => <option key={p} value={p}>{TRANSPORT_PRIORITY_LABELS[p]}</option>)}</AutoSubmitSelect></label>
        {search || statusFilter !== "all" || typeFilter || priorityFilter ? <Link className="billing-clear-filter" href="/staff/transport">Clear</Link> : null}
      </SoftGetForm>

      <TransportWorkspace requests={filtered as never} facilities={facilities} patients={(patientsRes.data ?? []) as never} canManage={data.canManage} />
    </div>
  );
}
