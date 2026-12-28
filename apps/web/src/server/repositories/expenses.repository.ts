import "server-only";
import { createClient } from "@/lib/supabase/server";

const untyped = async () => (await createClient()) as unknown as import("@supabase/supabase-js").SupabaseClient;
const SELECT = "*,facilities!expenses_facility_id_fkey(id,name)";
const DETAIL_SELECT = `${SELECT},created_by_profile:profiles!expenses_created_by_fkey(full_name)`;

export async function getExpense(id: string, organizationId: string) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("expenses").select(DETAIL_SELECT).eq("id", id).eq("organization_id", organizationId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function listExpenses(organizationId: string) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("expenses").select(SELECT).eq("organization_id", organizationId).order("expense_date", { ascending: false }).limit(500);
  if (error) throw error;
  return data ?? [];
}

export async function createExpense(input: { organizationId: string; facilityId: string | null; category: string; description: string; amount: number; currencyCode: string; expenseDate: string; paymentMethod: string | null; reference: string | null; createdBy: string }) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("expenses").insert({
    organization_id: input.organizationId, facility_id: input.facilityId, category: input.category,
    description: input.description, amount: input.amount, currency_code: input.currencyCode,
    expense_date: input.expenseDate, payment_method: input.paymentMethod, reference: input.reference,
    created_by: input.createdBy,
  }).select("id").single();
  if (error) throw error;
  return data.id;
}

export async function findExpenseStatus(id: string, organizationId: string) {
  const supabase = await untyped();
  const { data, error } = await supabase.from("expenses").select("status").eq("id", id).eq("organization_id", organizationId).maybeSingle();
  if (error) throw error;
  return (data?.status as string | undefined) ?? null;
}

export async function updateExpense(id: string, organizationId: string, input: { facilityId: string | null; category: string; description: string; amount: number; currencyCode: string; expenseDate: string; paymentMethod: string | null; reference: string | null }) {
  const supabase = await untyped();
  const { error } = await supabase.from("expenses").update({
    facility_id: input.facilityId, category: input.category, description: input.description,
    amount: input.amount, currency_code: input.currencyCode, expense_date: input.expenseDate,
    payment_method: input.paymentMethod, reference: input.reference,
  }).eq("id", id).eq("organization_id", organizationId).eq("status", "recorded");
  if (error) throw error;
}

export async function updateExpenseStatus(id: string, organizationId: string, status: string, payment?: { paymentMethod: string | null; reference: string | null }) {
  const supabase = await untyped();
  const patch: Record<string, unknown> = { status };
  if (payment) { patch.payment_method = payment.paymentMethod; patch.reference = payment.reference; }
  const { error } = await supabase.from("expenses").update(patch).eq("id", id).eq("organization_id", organizationId);
  if (error) throw error;
}
