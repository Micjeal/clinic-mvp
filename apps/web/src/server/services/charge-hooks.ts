import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { logServerError } from "@/server/logging";

/**
 * Captures a charge from the standard_charges catalog for an encounter.
 * Looks up the first active charge in the given category (optionally matching name).
 * No-ops when no catalog item exists or price is 0 — charges are catalog-driven.
 */
export async function chargeFromCatalog(input: {
  organizationId: string;
  encounterId: string;
  patientId: string;
  facilityId: string | null;
  category: "consultation" | "triage" | "procedure" | "bed_day" | "registration" | "other";
  nameMatch?: string;
  quantity?: number;
  actorId?: string | null;
  sourceType: string;
  sourceId: string;
  description?: string;
}) {
  try {
    const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
    let query = admin.from("standard_charges").select("name,price,currency_code")
      .eq("organization_id", input.organizationId).eq("category", input.category).eq("is_active", true);
    if (input.nameMatch) query = query.ilike("name", `%${input.nameMatch}%`);
    const { data: charge } = await query.order("created_at", { ascending: true }).limit(1).maybeSingle();
    const price = Number(charge?.price ?? 0);
    if (!charge || price <= 0) return;
    const quantity = input.quantity ?? 1;
    const { error } = await admin.from("encounter_charges").insert({
      organization_id: input.organizationId,
      encounter_id: input.encounterId,
      patient_id: input.patientId,
      facility_id: input.facilityId,
      charge_type: input.category === "bed_day" ? "supply" : "procedure",
      description: input.description ?? `${input.category.replace("_", " ")}: ${charge.name}`,
      quantity,
      unit_price: price,
      total: quantity * price,
      currency_code: charge.currency_code ?? "UGX",
      source_type: input.sourceType,
      source_id: input.sourceId,
      created_by: input.actorId ?? null,
    });
    if (error) {
      if (String(error.code) === "23505") return; // already charged
      throw error;
    }
    try {
      const { autoInvoicePendingCharges } = await import("@/server/services/auto-invoicing.service");
      await autoInvoicePendingCharges(input.organizationId);
    } catch (invoiceError) {
      logServerError("billing", "auto-invoice-on-charge-failed", invoiceError, { organizationId: input.organizationId });
    }
  } catch (error) {
    logServerError("billing", "catalog-charge-failed", error, { category: input.category, sourceId: input.sourceId });
  }
}
