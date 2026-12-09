/** Payment methods recorded on invoices/expenses — must match the DB check constraint on payments.payment_method. */
export const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "mobile_money", label: "Mobile money" },
  { value: "bank_transfer", label: "Bank transfer" },
  { value: "insurance", label: "Insurance" },
  { value: "other", label: "Other" },
] as const;

export type PaymentMethodValue = (typeof PAYMENT_METHODS)[number]["value"];

export const PAYMENT_METHOD_KEYS = PAYMENT_METHODS.map((method) => method.value) as PaymentMethodValue[];

export function enabledPaymentMethods(disabled: string[] | null | undefined) {
  const off = new Set(disabled ?? []);
  return PAYMENT_METHODS.filter((method) => !off.has(method.value));
}
