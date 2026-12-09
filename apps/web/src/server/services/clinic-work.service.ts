import "server-only";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError } from "@/server/errors";
import { hasRolePermission } from "@/server/repositories/staff.repository";
import { requireStaff } from "@/server/auth/require-staff";
import { listAppointmentsForOrganization } from "@/server/repositories/appointment.repository";
import { listQueueEntries } from "@/server/repositories/reception.repository";
import { listLabOrders } from "@/server/repositories/lab.repository";
import { listImagingOrders } from "@/server/repositories/radiology.repository";
import { listPrescriptions } from "@/server/repositories/pharmacy.repository";
import { listInvoices } from "@/server/repositories/billing.repository";
import { listClaims } from "@/server/repositories/insurance.repository";
import { ITEM_STAGE_ACTION, itemStage, labPriorityTone } from "@/lib/lab-workflow";

export type ClinicWorkItem = { id: string; title: string; patient: string; detail: string; href: string; action: string; tone: "critical" | "warning" | "info"; time?: string };
export type ClinicWorkSummary = { href: string; count: number; tone: ClinicWorkItem["tone"] }[];

const permissionByHref: Record<string, string> = {
  "/staff/appointments": Permissions.APPOINTMENT_READ,
  "/staff/queue": Permissions.QUEUE_READ,
  "/staff/lab": Permissions.LAB_READ,
  "/staff/radiology": Permissions.RADIOLOGY_READ,
  "/staff/pharmacy": Permissions.PRESCRIPTION_READ,
  "/staff/billing": Permissions.BILLING_READ,
  "/staff/insurance": Permissions.INSURANCE_READ,
};

export async function getClinicWorkItems(): Promise<ClinicWorkItem[]> {
  const staff = await requireStaff();
  const orgId = staff.membership.organization_id;
  const allowed = new Set<string>();
  await Promise.all(Object.entries(permissionByHref).map(async ([href, permission]) => {
    if (await hasRolePermission(staff.membership.role_id, permission as never)) allowed.add(href);
  }));
  if (!allowed.size) throw new AuthorizationError("This account has no permission to view clinic work.");

  const tasks: Promise<ClinicWorkItem[]>[] = [];
  if (allowed.has("/staff/appointments")) tasks.push(listAppointmentsForOrganization(orgId).then((rows) => rows.filter((row) => ["requested", "confirmed"].includes(row.status) && !row.clinicianUserId).map((row) => ({ id: row.id, title: row.status === "requested" ? "Review appointment request" : "Assign a clinician", patient: row.patient.name, detail: `${row.department.name} · ${row.status === "requested" ? "Awaiting review" : "No clinician assigned"}`, href: `/staff/appointments?status=${row.status}`, action: "Open appointment", tone: row.status === "requested" ? "warning" : "info", time: row.scheduledStart }))));
  if (allowed.has("/staff/queue")) tasks.push(listQueueEntries(orgId, staff.membership.primary_facility_id ?? undefined).then((rows) => rows.map((row) => {
    const encounter = row.encounters as { patients?: { first_name?: string; last_name?: string }; chief_complaint?: string | null } | null;
    const patient = encounter?.patients;
    const priority = String(row.priority ?? "routine");
    return { id: String(row.id), title: priority === "emergency" || priority === "urgent" ? `${priority === "emergency" ? "Emergency" : "Urgent"} patient waiting` : "Patient needs next care step", patient: [patient?.first_name, patient?.last_name].filter(Boolean).join(" ") || "Patient", detail: `${String(row.status).replaceAll("_", " ")} · ${encounter?.chief_complaint || "No visit note"}`, href: "/staff/queue", action: "Open patient queue", tone: priority === "emergency" ? "critical" : priority === "urgent" ? "warning" : "info", time: String(row.checked_in_at ?? "") };
  })));
  if (allowed.has("/staff/lab")) tasks.push(listLabOrders(orgId).then((rows) => rows.flatMap((order: any) => {
    const items = Array.isArray(order.lab_order_items) ? order.lab_order_items : order.lab_order_items ? [order.lab_order_items] : [];
    return items.flatMap((item: any) => {
      const stage = itemStage(item);
      if (stage === "done" || stage === "cancelled") return [];
      const title = stage === "collect" ? "Collect lab sample" : stage === "process" ? "Process lab sample" : stage === "result" ? "Enter lab result" : stage === "approve" ? "Approve lab result" : "Release lab result";
      return [{
        id: `${order.id}-${item.id}`,
        title,
        patient: `${order.patients?.first_name ?? ""} ${order.patients?.last_name ?? ""}`.trim() || "Patient",
        detail: `${item.lab_tests?.name ?? "Lab test"} · ${ITEM_STAGE_ACTION[stage]}`,
        href: `/staff/lab/orders/${order.id}`,
        action: "Open lab order",
        tone: labPriorityTone(order.priority),
        time: order.ordered_at,
      }];
    });
  })));
  if (allowed.has("/staff/radiology")) tasks.push(listImagingOrders(orgId).then((rows) => rows.filter((order: any) => ["ordered", "scheduled", "in_progress", "completed"].includes(order.status) && !(Array.isArray(order.imaging_reports) ? order.imaging_reports[0]?.status === "final" && order.imaging_reports[0]?.approved_at : order.imaging_reports?.status === "final" && order.imaging_reports?.approved_at)).map((order: any) => ({ id: order.id, title: order.status === "completed" ? "Finalize imaging report" : "Complete imaging request", patient: `${order.patients?.first_name ?? ""} ${order.patients?.last_name ?? ""}`.trim() || "Patient", detail: `${order.imaging_tests?.name ?? "Imaging"} · ${String(order.status).replaceAll("_", " ")}`, href: `/staff/radiology/orders/${order.id}`, action: "Open imaging order", tone: order.priority === "emergency" ? "critical" : order.priority === "urgent" ? "warning" : "info", time: order.created_at }))));
  if (allowed.has("/staff/pharmacy")) tasks.push(listPrescriptions(orgId).then((rows) => rows.filter((rx: any) => ["active", "partially_dispensed"].includes(rx.status)).map((rx: any) => ({ id: rx.id, title: "Prescription awaiting dispensing", patient: `${rx.patients?.first_name ?? ""} ${rx.patients?.last_name ?? ""}`.trim() || "Patient", detail: `${rx.prescription_items?.filter((item: any) => ["active", "partially_dispensed"].includes(item.status)).length ?? 0} item(s) to dispense`, href: `/staff/pharmacy/${rx.id}`, action: "Open prescription", tone: "info", time: rx.prescribed_at }))));
  if (allowed.has("/staff/billing")) tasks.push(listInvoices(orgId).then((rows) => rows.filter((invoice: any) => ["issued", "partially_paid"].includes(invoice.status) && Number(invoice.balance ?? 0) > 0).map((invoice: any) => ({ id: invoice.id, title: "Invoice payment outstanding", patient: `${invoice.patients?.first_name ?? ""} ${invoice.patients?.last_name ?? ""}`.trim() || invoice.invoice_number || "Invoice", detail: `${invoice.currency_code ?? "UGX"} ${Number(invoice.balance).toLocaleString()} remaining`, href: `/staff/billing?invoice=${invoice.id}`, action: "Open billing", tone: "warning", time: invoice.issued_at }))));
  if (allowed.has("/staff/insurance")) tasks.push(listClaims(orgId).then((rows) => rows.filter((claim: any) => ["submitted", "under_review", "approved"].includes(claim.status)).map((claim: any) => ({ id: claim.id, title: claim.status === "approved" ? "Approved claim awaiting payment" : "Insurance claim needs follow-up", patient: `${claim.patients?.first_name ?? ""} ${claim.patients?.last_name ?? ""}`.trim() || claim.claim_number || "Insurance claim", detail: `${claim.claim_number ?? "Claim"} · ${String(claim.status).replaceAll("_", " ")}`, href: `/staff/insurance?claim=${claim.id}`, action: "Open claim", tone: claim.status === "approved" ? "warning" : "info", time: claim.submitted_at }))));

  const groups = await Promise.all(tasks);
  const toneRank = { critical: 0, warning: 1, info: 2 };
  return groups.flat().sort((a, b) => toneRank[a.tone] - toneRank[b.tone] || new Date(a.time || 0).getTime() - new Date(b.time || 0).getTime());
}

export function summarizeClinicWork(items: ClinicWorkItem[]): ClinicWorkSummary {
  const counts = new Map<string, ClinicWorkItem[]>();
  for (const item of items) counts.set(item.href.split("?")[0], [...(counts.get(item.href.split("?")[0]) ?? []), item]);
  return [...counts.entries()].map(([href, rows]) => ({ href, count: rows.length, tone: rows.some((row) => row.tone === "critical") ? "critical" : rows.some((row) => row.tone === "warning") ? "warning" : "info" }));
}
