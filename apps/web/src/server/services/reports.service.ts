import "server-only";
import { Permissions } from "@clinic/permissions";
import { requirePermission } from "@/server/permissions/require-permission";
import { createClient } from "@/lib/supabase/server";
import { facilityLocalDateTimeToInstant } from "@/lib/facility-time";
import { localDateKey } from "@/features/appointments/utils/staff-appointments";
import { listQueueEntries } from "@/server/repositories/reception.repository";

const untyped = async () => (await createClient()) as unknown as import("@supabase/supabase-js").SupabaseClient;
export type ReportRange = 7 | 30 | 90;

async function count(table: string, orgId: string, filter?: (q: any) => any): Promise<number> {
  const supabase = await untyped();
  let query = supabase.from(table).select("id", { count: "exact", head: true }).eq("organization_id", orgId);
  if (filter) query = filter(query);
  const { count: c, error } = await query;
  if (error) return 0;
  return c ?? 0;
}

async function fetchAllPages(query: any, orderColumn: string) {
  const rows: Record<string, any>[] = [];
  for (let offset = 0; offset < 100000; offset += 1000) {
    const { data, error } = await query.order(orderColumn, { ascending: true }).range(offset, offset + 999);
    if (error) return [];
    const page = (data ?? []) as Record<string, any>[];
    rows.push(...page);
    if (page.length < 1000) break;
  }
  return rows;
}

async function fetchTimeRows(table: string, columns: string, orgId: string, dateColumn: string, start: string, end: string) {
  const supabase = await untyped();
  const query = supabase.from(table).select(columns).eq("organization_id", orgId).gte(dateColumn, start).lt(dateColumn, end);
  return fetchAllPages(query, dateColumn);
}

async function fetchActiveQueueRows(orgId: string) {
  const supabase = await untyped();
  const query = supabase.from("queue_entries").select("status").eq("organization_id", orgId).not("status", "in", "(completed,cancelled)");
  return fetchAllPages(query, "checked_in_at");
}

async function fetchOrganizationRows(table: string, columns: string, orgId: string, filter?: (query: any) => any) {
  const supabase = await untyped();
  let query = supabase.from(table).select(columns).eq("organization_id", orgId);
  if (filter) query = filter(query);
  return fetchAllPages(query, "created_at");
}

function shiftDateKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function atLocalMidnight(dateKey: string, timeZone: string) {
  return facilityLocalDateTimeToInstant(`${dateKey}T00:00`, timeZone)?.toISOString() ?? `${dateKey}T00:00:00.000Z`;
}

type ActivityRow = { date: string; endDate: string; appointments: number; encounters: number };

function buildActivity(appointmentRows: { scheduled_start: string }[], encounterRows: { started_at: string }[], firstDay: string, days: number, timeZone: string) {
  const bucketDays = Math.ceil(days / 14);
  const bucketCount = Math.ceil(days / bucketDays);
  const buckets: ActivityRow[] = Array.from({ length: bucketCount }, (_, index) => {
    const offset = index * bucketDays;
    return { date: shiftDateKey(firstDay, offset), endDate: shiftDateKey(firstDay, Math.min(days - 1, offset + bucketDays - 1)), appointments: 0, encounters: 0 };
  });
  const add = (dateValue: string, field: "appointments" | "encounters") => {
    const day = localDateKey(dateValue, timeZone);
    const [year, month, date] = day.split("-").map(Number);
    const [startYear, startMonth, startDate] = firstDay.split("-").map(Number);
    const index = Math.floor((Date.UTC(year, month - 1, date) - Date.UTC(startYear, startMonth - 1, startDate)) / 86400000);
    if (index < 0 || index >= days) return;
    const bucket = Math.floor(index / bucketDays);
    buckets[bucket][field] += 1;
  };
  appointmentRows.forEach((row) => add(row.scheduled_start, "appointments"));
  encounterRows.forEach((row) => add(row.started_at, "encounters"));
  return buckets;
}

async function debtorAging(orgId: string) {
  const invoices = await fetchOrganizationRows("invoices", "balance,issued_at,created_at", orgId, (query) => query.in("status", ["issued", "partially_paid"]).gt("balance", 0));
  const now = Date.now();
  const buckets = { current: 0, days30: 0, days60: 0, days90: 0 };
  for (const inv of invoices) {
    const ageDays = (now - new Date((inv.issued_at ?? inv.created_at) as string).getTime()) / 86400000;
    const amount = Number(inv.balance);
    if (ageDays <= 30) buckets.current += amount;
    else if (ageDays <= 60) buckets.days30 += amount;
    else if (ageDays <= 90) buckets.days60 += amount;
    else buckets.days90 += amount;
  }
  return buckets;
}

export async function getOperationalReports(timeZone = "Africa/Kampala", range: ReportRange = 7) {
  const staff = await requirePermission(Permissions.REPORTS_READ);
  const orgId = staff.membership.organization_id;
  const now = new Date();
  const today = localDateKey(now.toISOString(), timeZone);
  const firstDay = shiftDateKey(today, 1 - range);
  const rangeStart = atLocalMidnight(firstDay, timeZone);
  const todayStart = atLocalMidnight(today, timeZone);
  const tomorrowStart = atLocalMidnight(shiftDateKey(today, 1), timeZone);

  const [appointmentResult, encounterResult, queueResult, appointmentsToday, encountersTotal,
    invoicesPaid, invoicesOutstanding, claimsOpen, labPending, imagingPending,
    admissionsActive, patientsTotal, queueActive, aging, recentAppointmentRows, queueRows] = await Promise.all([
    fetchTimeRows("appointments", "scheduled_start,status", orgId, "scheduled_start", rangeStart, tomorrowStart),
    fetchTimeRows("encounters", "started_at", orgId, "started_at", rangeStart, tomorrowStart),
    fetchActiveQueueRows(orgId),
    count("appointments", orgId, (q) => q.gte("scheduled_start", todayStart).lt("scheduled_start", tomorrowStart)),
    count("encounters", orgId),
    fetchOrganizationRows("invoices", "total", orgId, (query) => query.eq("status", "paid")),
    fetchOrganizationRows("invoices", "balance", orgId, (query) => query.in("status", ["issued", "partially_paid"])),
    count("insurance_claims", orgId, (q) => q.in("status", ["draft", "submitted", "under_review", "approved"])),
    count("lab_orders", orgId, (q) => q.in("status", ["ordered", "sample_collected", "processing"])),
    count("imaging_orders", orgId, (q) => q.in("status", ["ordered", "scheduled", "in_progress"])),
    count("admissions", orgId, (q) => q.in("status", ["admitted", "on_leave"])),
    count("patients", orgId),
    count("queue_entries", orgId, (q) => q.not("status", "in", "(completed,cancelled)")),
    debtorAging(orgId),
    fetchOrganizationRows("appointments", "id,scheduled_start,status,reason,patients!appointments_patient_id_fkey(first_name,last_name,patient_number)", orgId, (query) => query.order("scheduled_start", { ascending: false }).limit(15)),
    listQueueEntries(orgId).catch(() => []),
  ]);

  const appointments = appointmentResult;
  const encounters = encounterResult;
  const appointmentStatusCounts = new Map<string, number>();
  for (const row of appointments) appointmentStatusCounts.set(row.status, (appointmentStatusCounts.get(row.status) ?? 0) + 1);
  const queueStageNames = ["waiting_triage", "in_triage", "waiting_clinician", "with_clinician"];
  const queueStageCounts = new Map<string, number>();
  for (const row of queueRows) queueStageCounts.set(row.status, (queueStageCounts.get(row.status) ?? 0) + 1);

  return {
    range,
    firstDay,
    today,
    appointmentsToday,
    appointmentsInRange: appointments.length,
    encountersTotal,
    encountersToday: encounters.filter((row) => localDateKey(row.started_at, timeZone) === today).length,
    revenueCollected: invoicesPaid.reduce((total, row) => total + Number(row.total ?? 0), 0),
    revenueOutstanding: invoicesOutstanding.reduce((total, row) => total + Number(row.balance ?? 0), 0),
    openClaims: claimsOpen,
    labPending,
    imagingPending,
    admissionsActive,
    patientsTotal,
    queueActive,
    activity: buildActivity(appointments as { scheduled_start: string }[], encounters as { started_at: string }[], firstDay, range, timeZone),
    appointmentStatuses: [...appointmentStatusCounts.entries()].map(([status, count]) => ({ status, count })),
    queueStages: queueStageNames.map((status) => ({ status, count: queueStageCounts.get(status) ?? 0 })),
    debtorAging: aging,
    recentAppointments: (recentAppointmentRows as Record<string, any>[]).map((row) => {
      const patient = row.patients as { first_name?: string; last_name?: string; patient_number?: string } | null;
      return {
        id: row.id,
        scheduledStart: row.scheduled_start,
        status: row.status,
        reason: row.reason ?? null,
        patientName: patient ? `${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() : "—",
        patientNumber: patient?.patient_number ?? null,
      };
    }),
    queueDetails: queueRows.map((entry: any) => {
      const patient = entry.encounters?.patients;
      return {
        id: entry.id,
        status: entry.status,
        priority: entry.priority,
        checkedInAt: entry.checked_in_at,
        patientName: patient ? `${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() : "—",
        patientNumber: patient?.patient_number ?? null,
        department: entry.departments?.name ?? null,
      };
    }),
  };
}
