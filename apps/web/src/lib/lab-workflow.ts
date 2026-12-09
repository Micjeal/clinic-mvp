/**
 * Shared laboratory worklist / journey helpers.
 *
 * These helpers are intentionally free of server-only imports so the lab
 * worklist, order detail, clinical visit workspace and clinic-work service can
 * all describe the same workflow. This keeps the visible "next step" in sync
 * with the state machine enforced in `lab.service.ts`.
 */

export type LabResultLike = {
  id?: string;
  result_value?: string | null;
  result_text?: string | null;
  unit?: string | null;
  reference_range?: string | null;
  abnormal_flag?: string | null;
  approved_at?: string | null;
  patient_visible?: boolean | null;
  resulted_at?: string | null;
} | null | undefined;

export type LabItemLike = {
  id?: string;
  status?: string | null;
  specimen_id?: string | null;
  collected_at?: string | null;
  completed_at?: string | null;
  lab_tests?: { name?: string | null; code?: string | null; default_unit?: string | null; reference_range_text?: string | null } | null;
  lab_results?: LabResultLike | LabResultLike[] | null;
};

export type LabOrderLike = {
  id?: string;
  status?: string | null;
  priority?: string | null;
  ordered_at?: string | null;
  completed_at?: string | null;
  clinician_notified_at?: string | null;
  lab_order_items?: LabItemLike[] | null;
};

export type LabItemStage = "collect" | "process" | "result" | "approve" | "release" | "done" | "cancelled";

export function asArray<T>(value: T[] | T | null | undefined): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

export function firstResult(item: LabItemLike | null | undefined): NonNullable<LabResultLike> | null {
  if (!item) return null;
  const rows = asArray(item.lab_results);
  return rows[0] ?? null;
}

/** A result only counts as captured when it has a value or a written comment. */
export function hasResultValue(result: LabResultLike): boolean {
  if (!result) return false;
  return Boolean((result.result_value ?? "").trim() || (result.result_text ?? "").trim());
}

export function resultDisplayValue(result: LabResultLike): string {
  if (!result) return "";
  const value = (result.result_value ?? "").trim();
  if (!value) return "";
  return `${value}${result.unit ? ` ${result.unit}` : ""}`;
}

export function itemStage(item: LabItemLike): LabItemStage {
  if ((item.status ?? "ordered") === "cancelled") return "cancelled";
  const result = firstResult(item);
  if (result) {
    if (!result.approved_at) return hasResultValue(result) ? "approve" : "result";
    if (!result.patient_visible) return "release";
    return "done";
  }
  switch (item.status ?? "ordered") {
    case "ordered":
      return "collect";
    case "sample_collected":
      return "process";
    case "processing":
      return "result";
    case "completed":
      // Defensive: legacy rows can be marked completed without a result.
      return "result";
    default:
      return "collect";
  }
}

export const ITEM_STAGE_LABEL: Record<LabItemStage, string> = {
  collect: "Collect sample",
  process: "Process sample",
  result: "Enter result",
  approve: "Awaiting approval",
  release: "Release to patient",
  done: "Released",
  cancelled: "Cancelled",
};

export const ITEM_STAGE_ACTION: Record<LabItemStage, string> = {
  collect: "Collect sample",
  process: "Start processing",
  result: "Enter result",
  approve: "Approve result",
  release: "Release to patient",
  done: "Complete",
  cancelled: "Cancelled",
};

const STAGE_ORDER: LabItemStage[] = ["collect", "process", "result", "approve", "release", "done"];

export function liveItems(order: LabOrderLike | null | undefined): LabItemLike[] {
  return asArray(order?.lab_order_items).filter((item) => (item.status ?? "ordered") !== "cancelled");
}

export function isItemApproved(item: LabItemLike): boolean {
  const result = firstResult(item);
  return Boolean(result?.approved_at);
}

/** The order is clinically complete once every live test has an approved result. */
export function allLiveApproved(order: LabOrderLike | null | undefined): boolean {
  if ((order?.status ?? "") === "cancelled") return false;
  const live = liveItems(order);
  if (!live.length) return false;
  return live.every((item) => isItemApproved(item));
}

export function allLiveReleased(order: LabOrderLike | null | undefined): boolean {
  if ((order?.status ?? "") === "cancelled") return false;
  const live = liveItems(order);
  if (!live.length) return false;
  return live.every((item) => {
    const result = firstResult(item);
    return Boolean(result?.approved_at && result.patient_visible);
  });
}

/** The single next action required to move the whole order forward. */
export function orderStage(order: LabOrderLike | null | undefined): LabItemStage {
  if ((order?.status ?? "") === "cancelled") return "cancelled";
  const live = liveItems(order);
  if (!live.length) return "done";
  const stages = live.map(itemStage);
  for (const stage of STAGE_ORDER) {
    if (stages.includes(stage)) return stage;
  }
  return "done";
}

export type LabOrderProgress = {
  total: number;
  entered: number;
  approved: number;
  released: number;
  percent: number;
  stage: LabItemStage;
  complete: boolean;
  fullyReleased: boolean;
};

export function orderProgress(order: LabOrderLike | null | undefined): LabOrderProgress {
  const live = liveItems(order);
  const total = live.length;
  const entered = live.filter((item) => hasResultValue(firstResult(item))).length;
  const approved = live.filter(isItemApproved).length;
  const released = live.filter((item) => {
    const result = firstResult(item);
    return Boolean(result?.approved_at && result.patient_visible);
  }).length;
  return {
    total,
    entered,
    approved,
    released,
    percent: total ? Math.round((approved / total) * 100) : 0,
    stage: orderStage(order),
    complete: allLiveApproved(order),
    fullyReleased: allLiveReleased(order),
  };
}

export function orderStatusLabel(order: LabOrderLike | null | undefined): string {
  if ((order?.status ?? "") === "cancelled") return "Cancelled";
  const progress = orderProgress(order);
  if (!progress.total) return order?.status === "completed" ? "Completed" : "Ordered";
  if (progress.fullyReleased) return "Released";
  if (progress.complete) return "Awaiting release";
  if (progress.approved > 0) return "In progress";
  if (progress.entered > 0) return "Awaiting approval";
  return "Ordered";
}

export function isLabOrderActive(order: LabOrderLike | null | undefined): boolean {
  const stage = orderStage(order);
  return stage !== "done" && stage !== "cancelled" && stage !== "release";
}

export function isLabOrderAwaitingRelease(order: LabOrderLike | null | undefined): boolean {
  return orderStage(order) === "release";
}

export function isLabOrderComplete(order: LabOrderLike | null | undefined): boolean {
  return allLiveReleased(order) || (order?.status ?? "") === "cancelled";
}

export const LAB_PRIORITY_LABEL: Record<string, string> = { routine: "Routine", urgent: "Urgent", stat: "STAT" };
export const LAB_PRIORITY_RANK: Record<string, number> = { stat: 0, urgent: 1, routine: 2 };

export function labPriorityTone(priority: string | null | undefined): "critical" | "warning" | "info" {
  if (priority === "stat") return "critical";
  if (priority === "urgent") return "warning";
  return "info";
}
