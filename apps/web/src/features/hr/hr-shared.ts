export const LEAVE_TYPE_LABELS: Record<string, string> = { annual: "Annual", sick: "Sick", maternity: "Maternity", paternity: "Paternity", compassionate: "Compassionate", unpaid: "Unpaid", other: "Other" };
export const LEAVE_STATUS_LABELS: Record<string, string> = { pending: "Pending", approved: "Approved", rejected: "Rejected", cancelled: "Cancelled" };

export function leaveDays(start: string, end: string) {
  const s = new Date(`${start}T00:00:00`).getTime();
  const e = new Date(`${end}T00:00:00`).getTime();
  return Number.isNaN(s) || Number.isNaN(e) ? 0 : Math.max(1, Math.round((e - s) / 86400000) + 1);
}
