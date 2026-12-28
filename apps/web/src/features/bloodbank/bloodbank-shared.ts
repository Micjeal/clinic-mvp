export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const;
export const COMPONENT_LABELS: Record<string, string> = { whole_blood: "Whole blood", red_cells: "Red cells", platelets: "Platelets", plasma: "Plasma", cryoprecipitate: "Cryoprecipitate" };
export const UNIT_STATUS_LABELS: Record<string, string> = { available: "Available", reserved: "Reserved", issued: "Issued", discarded: "Discarded", expired: "Expired" };
export const UNIT_STATUS_TONE: Record<string, string> = { available: "staff-status--success", reserved: "staff-status--info", issued: "", discarded: "staff-status--danger", expired: "staff-status--warning" };

export function daysUntil(date: string | null | undefined) {
  if (!date) return null;
  const d = new Date(`${date}T00:00:00`).getTime();
  if (Number.isNaN(d)) return null;
  return Math.ceil((d - new Date(new Date().toDateString()).getTime()) / 86400000);
}
