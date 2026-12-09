"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { safeServerMessage } from "@/server/errors";
import { logServerError } from "@/server/logging";
import {
  saveOrganizationLogo,
  updateAppointmentSettings,
  updateBrandingSettings,
  updateGeneralSettings,
  updateLocalizationSettings,
  updateNotificationSettings,
  updatePaymentSettings,
  createCustomRole,
  updateCustomRole,
  updateOrganizationProfile,
} from "@/server/services/settings.service";

const optionalText = (max: number) => z.string().trim().max(max).optional().nullable().or(z.literal(""));
const boolField = z.string().optional().transform((value) => value === "true");
const optionalInt = (min: number, max: number) => z.preprocess(
  (value) => value === "" || value == null ? null : value,
  z.coerce.number().int().min(min).max(max).nullable().optional(),
);

const generalSchema = z.object({
  default_date_format: z.enum(["d mmm yyyy", "yyyy-mm-dd", "dd/mm/yyyy", "mm/dd/yyyy"]),
  default_time_format: z.enum(["12h", "24h"]),
  default_locale: z.string().trim().min(2).max(20),
});

const appointmentSchema = z.object({
  online_booking_enabled: boolField,
  booking_min_advance_minutes: z.coerce.number().int().min(0).max(10080),
  booking_max_advance_days: z.coerce.number().int().min(1).max(365),
  patient_cancellation_enabled: boolField,
  cancellation_cutoff_hours: z.coerce.number().int().min(0).max(168),
});

const notificationSchema = z.object({
  in_app_notifications_enabled: boolField,
  email_notifications_enabled: boolField,
  sms_notifications_enabled: boolField,
  appointment_reminders_enabled: boolField,
  reminder_hours_before: z.coerce.number().int().min(1).max(168),
});

const localizationSchema = z.object({
  timezone: z.string().trim().min(3).max(60),
  currency_code: z.string().trim().length(3).toUpperCase(),
});

const brandingSchema = z.object({
  brand_color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Use a hex colour like #0d9488"),
});

const paymentSchema = z.object({
  auto_invoicing_enabled: boolField,
  mobile_money_provider: optionalText(60),
  mobile_money_number: optionalText(30),
  mobile_money_account_name: optionalText(120),
  payment_instructions: optionalText(500),
  invoice_prefix: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9-]{0,11}$/, "Use 1–12 letters, digits or dashes").optional().or(z.literal("")),
  invoice_due_days: z.coerce.number().int().min(0).max(365),
  default_tax_rate_percent: z.coerce.number().min(0).max(100),
  receipt_footer: optionalText(300),
  bank_name: optionalText(80),
  bank_account_name: optionalText(120),
  bank_account_number: optionalText(40),
});

const organizationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  legal_name: optionalText(160),
  email: z.string().trim().email().optional().nullable().or(z.literal("")),
  phone: optionalText(40),
  website: z.string().trim().url().optional().nullable().or(z.literal("")),
  timezone: z.string().trim().min(3).max(60).optional(),
  currency_code: z.string().trim().length(3).toUpperCase().optional(),
  description: optionalText(2000),
  address_line: optionalText(200),
  city: optionalText(100),
  district: optionalText(100),
  country_code: z.string().trim().length(2).toUpperCase(),
  emergency_phone: optionalText(40),
});

function revalidateSettings() {
  revalidatePath("/staff/settings");
  revalidatePath("/staff/settings/general");
  revalidatePath("/staff/settings/appointments");
  revalidatePath("/staff/settings/notifications");
  revalidatePath("/staff/settings/branding");
  revalidatePath("/staff/settings/billing");
  revalidatePath("/staff/settings/organization");
  revalidatePath("/staff/settings/localization");
  revalidatePath("/staff/settings/facilities");
  revalidatePath("/staff/settings/users");
  revalidatePath("/staff/settings/roles");
}

export async function updateGeneralSettingsAction(_prev: unknown, formData: FormData) {
  try {
    const input = generalSchema.parse(Object.fromEntries(formData));
    await updateGeneralSettings(input);
    revalidateSettings();
    return { success: true };
  } catch (error) {
    logServerError("settings", "general-update-failed", error);
    return { error: safeServerMessage(error, "We couldn't save your preferences.") };
  }
}

export async function updateAppointmentSettingsAction(_prev: unknown, formData: FormData) {
  try {
    const input = appointmentSchema.parse(Object.fromEntries(formData));
    await updateAppointmentSettings(input);
    revalidateSettings();
    revalidatePath("/appointments");
    revalidatePath("/portal/appointments/new");
    return { success: true };
  } catch (error) {
    logServerError("settings", "appointments-update-failed", error);
    return { error: safeServerMessage(error, "We couldn't save the booking rules.") };
  }
}

export async function updateNotificationSettingsAction(_prev: unknown, formData: FormData) {
  try {
    const input = notificationSchema.parse(Object.fromEntries(formData));
    await updateNotificationSettings(input);
    revalidateSettings();
    return { success: true };
  } catch (error) {
    logServerError("settings", "notifications-update-failed", error);
    return { error: safeServerMessage(error, "We couldn't save the notification settings.") };
  }
}

export async function updatePaymentSettingsAction(_prev: unknown, formData: FormData) {
  try {
    const input = paymentSchema.parse(Object.fromEntries(formData));
    await updatePaymentSettings({
      auto_invoicing_enabled: input.auto_invoicing_enabled,
      mobile_money_provider: input.mobile_money_provider || null,
      mobile_money_number: input.mobile_money_number || null,
      mobile_money_account_name: input.mobile_money_account_name || null,
      payment_instructions: input.payment_instructions || null,
      invoice_prefix: input.invoice_prefix || "INV-",
      invoice_due_days: input.invoice_due_days,
      default_tax_rate_percent: input.default_tax_rate_percent,
      receipt_footer: input.receipt_footer || null,
      bank_name: input.bank_name || null,
      bank_account_name: input.bank_account_name || null,
      bank_account_number: input.bank_account_number || null,
    });
    revalidateSettings();
    revalidatePath("/portal/billing");
    return { success: true };
  } catch (error) {
    logServerError("settings", "payments-update-failed", error);
    return { error: safeServerMessage(error, "We couldn't save the payment settings.") };
  }
}

const PAYMENT_METHOD_KEYS = ["cash", "card", "mobile_money", "bank_transfer", "insurance", "other"] as const;
const paymentMethodsSchema = z.array(z.enum(PAYMENT_METHOD_KEYS)).min(1);

export async function setPaymentMethodsAction(enabled: unknown) {
  try {
    const methods = paymentMethodsSchema.parse(enabled);
    const disabled = PAYMENT_METHOD_KEYS.filter((key) => !methods.includes(key));
    await updatePaymentSettings({ disabled_payment_methods: disabled });
    revalidateSettings();
    return { success: true };
  } catch (error) {
    logServerError("settings", "payment-methods-update-failed", error);
    return { error: safeServerMessage(error, "We couldn't save the payment methods.") };
  }
}

export async function updateBrandingSettingsAction(_prev: unknown, formData: FormData) {
  try {
    const input = brandingSchema.parse({ brand_color: formData.get("brand_color") });
    await updateBrandingSettings({ brand_color: input.brand_color });
    revalidateSettings();
    revalidatePath("/staff", "layout");
    return { success: true };
  } catch (error) {
    logServerError("settings", "branding-update-failed", error);
    return { error: safeServerMessage(error, "We couldn't save the branding settings.") };
  }
}

export async function updateOrganizationProfileAction(_prev: unknown, formData: FormData) {
  try {
    const raw = Object.fromEntries(formData);
    const input = organizationSchema.parse(raw);
    await updateOrganizationProfile({
      name: input.name,
      legal_name: input.legal_name || null,
      email: input.email || null,
      phone: input.phone || null,
      website: input.website || null,
      description: input.description || null,
      address_line: input.address_line || null,
      city: input.city || null,
      district: input.district || null,
      country_code: input.country_code,
      emergency_phone: input.emergency_phone || null,
      ...(input.timezone ? { timezone: input.timezone } : {}),
      ...(input.currency_code ? { currency_code: input.currency_code } : {}),
    });
    revalidateSettings();
    revalidatePath("/contact");
    revalidatePath("/", "layout");
    return { success: true };
  } catch (error) {
    logServerError("settings", "organization-update-failed", error);
    return { error: safeServerMessage(error, "We couldn't save the organization profile.") };
  }
}

export async function updateLocalizationSettingsAction(_prev: unknown, formData: FormData) {
  try {
    const input = localizationSchema.parse(Object.fromEntries(formData));
    await updateLocalizationSettings({ timezone: input.timezone, currency_code: input.currency_code });
    revalidateSettings();
    revalidatePath("/", "layout");
    return { success: true };
  } catch (error) {
    logServerError("settings", "localization-update-failed", error);
    return { error: safeServerMessage(error, "We couldn't save the regional settings.") };
  }
}

const roleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: optionalText(300),
});

const permissionListSchema = z.array(z.string().trim().min(3).max(80)).max(200);

export async function createRoleAction(_prev: unknown, formData: FormData) {
  try {
    const input = roleSchema.parse({ name: formData.get("name"), description: formData.get("description") });
    const permissionKeys = permissionListSchema.parse(formData.getAll("permissions").map(String));
    await createCustomRole({ name: input.name, description: input.description || null, permissionKeys });
    revalidateSettings();
    revalidatePath("/staff/settings/roles");
    revalidatePath("/staff/users");
    return { success: true };
  } catch (error) {
    logServerError("settings", "role-create-failed", error);
    return { error: safeServerMessage(error, "We couldn't create the role.") };
  }
}

export async function updateRolePermissionsAction(roleId: string, _prev: unknown, formData: FormData) {
  try {
    const name = formData.get("name");
    const description = formData.get("description");
    const permissionKeys = permissionListSchema.parse(formData.getAll("permissions").map(String));
    await updateCustomRole(roleId, {
      ...(typeof name === "string" && name.trim() ? { name } : {}),
      ...(typeof description === "string" ? { description } : {}),
      permissionKeys,
    });
    revalidateSettings();
    revalidatePath("/staff/settings/roles");
    revalidatePath("/staff/users");
    return { success: true };
  } catch (error) {
    logServerError("settings", "role-update-failed", error);
    return { error: safeServerMessage(error, "We couldn't update the role.") };
  }
}

export async function uploadOrganizationLogoAction(_prev: unknown, formData: FormData) {
  try {
    const file = formData.get("logo");
    const remove = formData.get("remove_logo") === "true";
    const result = await saveOrganizationLogo({
      file: file instanceof File && file.size > 0 ? file : null,
      remove,
    });
    revalidateSettings();
    revalidatePath("/", "layout");
    revalidatePath("/contact");
    return { success: true, logoUrl: result.logoUrl };
  } catch (error) {
    logServerError("settings", "logo-upload-failed", error);
    return { error: safeServerMessage(error, "We couldn't update the logo.") };
  }
}

const chargeSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(1).max(120),
  category: z.enum(["consultation","triage","procedure","bed_day","registration","other"]),
  price: z.coerce.number().min(0).max(999999999),
  is_active: boolField,
});

export async function saveStandardChargeAction(_previous: unknown, formData: FormData) {
  try {
    const parsed = chargeSchema.safeParse({
      id: formData.get("id"), name: formData.get("name"), category: formData.get("category"),
      price: formData.get("price"), is_active: formData.get("is_active"),
    });
    if (!parsed.success) return { error: "Enter a valid charge name, category and price." };
    const { getSettingsContext } = await import("@/server/services/settings.service");
    const context = await getSettingsContext();
    const { upsertStandardCharge } = await import("@/server/repositories/charge.repository");
    await upsertStandardCharge({ id: parsed.data.id || undefined, organizationId: context.organization.id, name: parsed.data.name, category: parsed.data.category, price: parsed.data.price, isActive: parsed.data.is_active ?? true });
    revalidatePath("/staff/settings/billing");
    return { success: "Charge saved." };
  } catch (error) {
    logServerError("settings-actions", "save-charge-failed", error);
    return { error: safeServerMessage(error, "Unable to save the charge.") };
  }
}

export async function deactivateStandardChargeAction(id: string) {
  try {
    const { getSettingsContext } = await import("@/server/services/settings.service");
    const context = await getSettingsContext();
    const { deactivateStandardCharge } = await import("@/server/repositories/charge.repository");
    await deactivateStandardCharge(id, context.organization.id);
    revalidatePath("/staff/settings/billing");
    return { success: "Charge deactivated." };
  } catch (error) {
    logServerError("settings-actions", "deactivate-charge-failed", error);
    return { error: safeServerMessage(error, "Unable to deactivate the charge.") };
  }
}

export async function activateLabTestAction(id: string) {
  try {
    const { getSettingsContext } = await import("@/server/services/settings.service");
    const context = await getSettingsContext();
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { error } = await supabase.from("lab_tests").update({ is_active: true }).eq("id", id).eq("organization_id", context.organization.id);
    if (error) throw error;
    revalidatePath("/staff/settings/billing");
    revalidatePath("/staff/lab/tests");
    return { success: "Test activated." };
  } catch (error) {
    logServerError("settings-actions", "activate-test-failed", error);
    return { error: safeServerMessage(error, "Unable to activate the test.") };
  }
}
