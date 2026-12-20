import { NextResponse } from "next/server";
import { autoInvoicePendingCharges } from "@/server/services/auto-invoicing.service";
import { reconcilePendingMomoPayments } from "@/server/services/momo.service";
import { logServerError } from "@/server/logging";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Vercel Cron entry point for automatic invoicing.
 * Converts pending encounter charges into issued invoices and notifies
 * patients. Schedule declared in vercel.json; Vercel sends
 * `Authorization: Bearer $CRON_SECRET` on each invocation.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Cron is not configured." }, { status: 503 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    let mobileMoney: Awaited<ReturnType<typeof reconcilePendingMomoPayments>> | { error: string } | null = null;
    try {
      mobileMoney = await reconcilePendingMomoPayments();
    } catch (momoError) {
      logServerError("momo", "cron-reconcile-failed", momoError);
      mobileMoney = { error: "Mobile money reconciliation failed." };
    }
    const result = await autoInvoicePendingCharges();
    return NextResponse.json({ ...result, mobileMoney });
  } catch (error) {
    logServerError("auto-invoicing", "cron-failed", error);
    return NextResponse.json({ error: "Auto-invoicing failed." }, { status: 500 });
  }
}
