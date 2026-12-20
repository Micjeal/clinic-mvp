import Link from "next/link";
import {Plus} from "lucide-react";
import {getDepartmentStats, listDepartments, listFacilities} from "@/server/services/catalog.service";
import {StaffPageHeader} from "@/features/staff/components/staff-content";
import {StaffAccessDenied} from "@/features/staff/components/access-denied";
import {AuthorizationError} from "@/server/errors";
import {StatusBadge, CatalogPagination, CatalogEmpty, CatalogStats} from "@/features/catalog/catalog-ui";
import {SoftGetForm} from "@/components/forms/soft-get-form";

function departmentFilterSummary(search: string, facility: string, status: string, facilities: {id: string; name: string}[]) {
  const selectedFacility = facilities.find((item) => item.id === facility)?.name;
  const selectedStatus = status === "active" ? "Active" : status === "inactive" ? "Inactive" : null;
  const filters = [search ? `Search: â€œ${search}â€` : null, selectedFacility, selectedStatus].filter(Boolean);
  return filters;
}

export const metadata = {title: "Departments"};

export default async function DepartmentsPage({searchParams}: {searchParams: Promise<{search?: string; facility?: string; status?: string; page?: string}>}) {
  const params = await searchParams;
  let result, facilities, stats;
  try {
    [result, facilities, stats] = await Promise.all([
      listDepartments({
        facilityId: params.facility || undefined,
        status: params.status === "active" || params.status === "inactive" ? params.status : "all",
        search: params.search,
        page: Math.max(1, Number(params.page) || 1),
        pageSize: 25,
      }),
      listFacilities(),
      getDepartmentStats(),
    ]);
  } catch (error) { if (error instanceof AuthorizationError) return <StaffAccessDenied />; throw error; }

  const activeFilters = departmentFilterSummary(params.search ?? "", params.facility ?? "", params.status ?? "all", facilities);

  return <div className="staff-page staff-departments-page">
    <StaffPageHeader
      eyebrow="Administration"
      title="Departments"
      description="Manage clinical departments, their facilities, visibility and ordering."
      actions={<Link className="btn" href="/staff/departments/new"><Plus aria-hidden="true" />Add department</Link>}
    />
    <CatalogStats items={[
      {label: "Total departments", value: stats.total},
      {label: "Active", value: stats.active},
      {label: "Publicly visible", value: stats.public, hint: "shown on the website"},
      {label: "Facilities", value: facilities.length},
    ]} />
    <SoftGetForm className="staff-directory-filters staff-departments-filters">
      <div className="staff-departments-filters__intro"><strong>Find a department</strong><span>Search by name or code, then narrow by facility or status.</span></div>
      <label className="staff-directory-search"><span className="sr-only">Search departments</span><input name="search" placeholder="Search name or code" type="search" defaultValue={params.search ?? ""} /></label>
      <label><span className="staff-departments-filter-label">Facility</span><select name="facility" defaultValue={params.facility ?? ""}><option value="">All facilities</option>{facilities.map((facility) => <option key={facility.id} value={facility.id}>{facility.name}</option>)}</select></label>
      <label><span className="staff-departments-filter-label">Status</span><select name="status" defaultValue={params.status ?? "all"}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
      <button className="btn btn--secondary" type="submit">Apply filters</button>
    </SoftGetForm>
    {result.items.length ? <section className="staff-panel staff-departments-results" aria-labelledby="department-results-title">
      <header className="staff-departments-results__heading"><div><p className="eyebrow">Directory</p><h2 id="department-results-title">Department list</h2><p>{result.total} department{result.total === 1 ? "" : "s"} in this organization</p></div><span className="staff-departments-results__count">Showing {result.items.length} of {result.total}</span></header>
      {activeFilters.length ? <div className="staff-departments-active-filters" aria-label="Applied filters">{activeFilters.map((filter) => <span key={filter}>{filter}</span>)}</div> : null}
      <div className="staff-panel-table-wrap"><table className="staff-table staff-departments-table">
      <caption className="sr-only">Departments</caption>
      <thead><tr><th>Department</th><th>Facility</th><th>Order</th><th className="staff-col-status">Status & visibility</th><th className="staff-departments-actions-head"><span className="sr-only">Action</span><span aria-hidden="true">Action</span></th></tr></thead>
      <tbody>{result.items.map((department) => <tr key={department.id}>
        <td><div className="staff-departments-name"><strong>{department.name}</strong><small className="staff-row-substatus">{department.code || "No code assigned"}</small></div></td>
        <td>{department.facility_name ?? "—"}</td>
        <td>{department.sort_order}</td>
        <td><StatusBadge active={department.is_active} public={department.is_public} /></td>
        <td className="staff-departments-action-cell"><Link className="staff-table-action" href={`/staff/departments/${department.id}`}>Manage</Link></td>
      </tr>)}</tbody>
      </table></div>
    </section> : <CatalogEmpty title={result.total ? "No departments found" : "No departments yet"} description={result.total ? "Try changing the search or filters." : "Add your first department under a facility."} action={!result.total ? <Link className="btn" href="/staff/departments/new"><Plus aria-hidden="true" />Add department</Link> : null} />}
    <CatalogPagination basePath="/staff/departments" page={result.page} pageSize={result.pageSize} params={{search: params.search ?? "", facility: params.facility ?? "", status: params.status ?? "all"}} total={result.total} />
  </div>;
}

