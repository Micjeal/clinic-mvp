import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { logServerError } from "@/server/logging";

type UntypedClient = import("@supabase/supabase-js").SupabaseClient;

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

function vapidConfigured() {
  return Boolean(process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) && Boolean(process.env.VAPID_PRIVATE_KEY);
}

export function isPushConfigured() {
  return vapidConfigured();
}

export async function savePushSubscription(input: { patientId: string; endpoint: string; p256dh: string; auth: string; userAgent?: string | null }) {
  const admin = createAdminClient() as unknown as UntypedClient;
  const { error } = await admin.from("push_subscriptions").upsert({
    patient_id: input.patientId,
    endpoint: input.endpoint,
    p256dh: input.p256dh,
    auth: input.auth,
    user_agent: input.userAgent ?? null,
    last_used_at: new Date().toISOString(),
  }, { onConflict: "endpoint" });
  if (error) throw error;
}

export async function removePushSubscription(endpoint: string, patientId?: string) {
  const admin = createAdminClient() as unknown as UntypedClient;
  let query = admin.from("push_subscriptions").delete().eq("endpoint", endpoint);
  if (patientId) query = query.eq("patient_id", patientId);
  const { error } = await query;
  if (error) throw error;
}

/**
 * Sends a web-push notification to every device subscribed by the patient.
 * Dead endpoints (404/410) are pruned. Never throws — push is best-effort.
 */
export async function sendPushToPatient(patientId: string, payload: PushPayload) {
  if (!vapidConfigured() || !patientId) return { sent: 0, removed: 0 };
  try {
    const admin = createAdminClient() as unknown as UntypedClient;
    const { data: subs, error } = await admin
      .from("push_subscriptions")
      .select("id,endpoint,p256dh,auth")
      .eq("patient_id", patientId);
    if (error) throw error;
    if (!subs?.length) return { sent: 0, removed: 0 };

    const webpush = (await import("web-push")).default;
    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY!;
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@clinic.local", publicKey, process.env.VAPID_PRIVATE_KEY!);

    const body = JSON.stringify({ title: payload.title, body: payload.body, url: payload.url ?? "/portal", tag: payload.tag });
    let sent = 0;
    let removed = 0;
    await Promise.all(subs.map(async (sub) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, body, { TTL: 60 * 60 });
        sent += 1;
        await admin.from("push_subscriptions").update({ last_used_at: new Date().toISOString() }).eq("id", sub.id);
      } catch (pushError) {
        const status = (pushError as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await admin.from("push_subscriptions").delete().eq("id", sub.id);
          removed += 1;
        } else {
          logServerError("push", "send-failed", pushError, { subscriptionId: sub.id });
        }
      }
    }));
    return { sent, removed };
  } catch (error) {
    logServerError("push", "send-to-patient-failed", error, { patientId });
    return { sent: 0, removed: 0 };
  }
}
