export const EXPENSE_CATEGORIES = ["Salaries", "Utilities", "Medical supplies", "Equipment", "Rent", "Insurance", "Transport", "Other"] as const;

export const EXPENSE_STATUS_LABELS: Record<string, string> = { recorded: "Recorded", approved: "Approved", paid: "Paid", void: "Void" };
