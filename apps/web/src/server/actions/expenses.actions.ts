"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Permissions } from "@clinic/permissions";
import { safeServerMessage, NotFoundError, ValidationError } from "@/server/errors";
import { logServerError } from "@/server/logging";
import { requirePermission } from "@/server/permissions/require-permission";
import { hasRolePermission } from "@/server/repositories/staff.repository";
import * as repo from "@/server/repositories/expenses.repository";

const EXPENSE_TRANSITIONS: Record<string, string[]> = {
  recorded: ["approved", "void"],
  approved: ["paid", "void"],
  paid: [],
  void: [],
};

async function ctx(permission: import("@clinic/permissions").Permission) {
  const staff = await requirePermission(permission);
  return { orgId: staff.membership.organization_id, userId: staff.user.id, staff };
}

export async function getExpensesData() {
  const { orgId, staff } = await ctx(Permissions.EXPENSES_READ);
  const items = await repo.listExpenses(orgId);
  const canManage = await hasRolePermission(staff.membership.role_id, Permissions.EXPENSES_MANAGE);
  return { items, canManage };
}

const expenseSchema = z.object({
  facility_id: z.string().optional().or(z.literal("")), category: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(500), amount: z.coerce.number().positive(),
  currency_code: z.string().trim().max(8).optional().or(z.literal("")), expense_date: z.string().optional().or(z.literal("")),
  payment_method: z.string().trim().max(60).optional().or(z.literal("")), reference: z.string().trim().max(120).optional().or(z.literal("")),
});

function parseExpenseForm(formData: FormData) {
  return expenseSchema.parse({
    facility_id: formData.get("facility_id") || "", category: formData.get("category"),
    description: formData.get("description"), amount: formData.get("amount"),
    currency_code: formData.get("currency_code") || "", expense_date: formData.get("expense_date") || "",
    payment_method: formData.get("payment_method") || "", reference: formData.get("reference") || "",
  });
}

function toExpenseInput(input: z.infer<typeof expenseSchema>) {
  return {
    facilityId: input.facility_id || null, category: input.category, description: input.description,
    amount: input.amount, currencyCode: input.currency_code || "UGX",
    expenseDate: input.expense_date || new Date().toISOString().slice(0, 10),
    paymentMethod: input.payment_method || null, reference: input.reference || null,
  };
}

export async function getExpenseAction(id: string) {
  const { orgId } = await ctx(Permissions.EXPENSES_READ);
  const expense = await repo.getExpense(z.string().uuid().parse(id), orgId);
  if (!expense) return { error: "Expense not found." };
  return { expense };
}

export async function updateExpenseAction(_prev: unknown, formData: FormData) {
  try {
    const id = z.string().uuid().parse(formData.get("expense_id"));
    const input = parseExpenseForm(formData);
    const { orgId } = await ctx(Permissions.EXPENSES_MANAGE);
    const current = await repo.findExpenseStatus(id, orgId);
    if (!current) throw new NotFoundError("Expense not found");
    if (current !== "recorded") throw new ValidationError("Only recorded expenses can be edited.");
    await repo.updateExpense(id, orgId, toExpenseInput(input));
    revalidatePath("/staff/expenses");
    return { success: true };
  } catch (error) {
    logServerError("expenses", "update-failed", error);
    return { error: safeServerMessage(error, "We couldn't update the expense.") };
  }
}

export async function createExpenseAction(_prev: unknown, formData: FormData) {
  try {
    const input = parseExpenseForm(formData);
    const { orgId, userId } = await ctx(Permissions.EXPENSES_MANAGE);
    await repo.createExpense({
      organizationId: orgId, createdBy: userId, ...toExpenseInput(input),
    });
    revalidatePath("/staff/expenses");
    return { success: true };
  } catch (error) {
    logServerError("expenses", "create-failed", error);
    return { error: safeServerMessage(error, "We couldn't record the expense.") };
  }
}

export async function updateExpenseStatusAction(_prev: unknown, formData: FormData) {
  try {
    const id = z.string().uuid().parse(formData.get("expense_id"));
    const status = z.enum(["recorded", "approved", "paid", "void"]).parse(formData.get("status"));
    const { orgId } = await ctx(Permissions.EXPENSES_MANAGE);
    const current = await repo.findExpenseStatus(id, orgId);
    if (!current) throw new NotFoundError("Expense not found");
    if (current !== status && !(EXPENSE_TRANSITIONS[current] ?? []).includes(status)) {
      throw new ValidationError(`An expense marked ${current} cannot be changed to ${status}.`);
    }
    const payment = status === "paid" ? {
      paymentMethod: (formData.get("payment_method") as string | null)?.trim() || null,
      reference: (formData.get("reference") as string | null)?.trim() || null,
    } : undefined;
    if (current !== status) await repo.updateExpenseStatus(id, orgId, status, payment);
    revalidatePath("/staff/expenses");
    return { success: true };
  } catch (error) {
    logServerError("expenses", "status-failed", error);
    return { error: safeServerMessage(error, "We couldn't update the expense.") };
  }
}
