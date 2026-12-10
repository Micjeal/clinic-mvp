import { NextResponse } from "next/server";
import { requirePatient } from "@/server/auth/require-patient";
import { savePushSubscription } from "@/server/services/push.service";
import { AuthenticationError, NotFoundError, ValidationError } from "@/server/errors";
import { logServerError } from "@/server/logging";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let patientId: string;
  try {
    const { patient } = await requirePatient();
    patientId = patient.id;
  } catch (error) {
    if (error instanceof AuthenticationError || error instanceof NotFoundError) {
      return NextResponse.json({ error: "Sign in to enable notifications." }, { status: 401 });
    }
    throw error;
  }

  let body: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const endpoint = body.endpoint?.trim();
  const p256dh = body.keys?.p256dh?.trim();
  const auth = body.keys?.auth?.trim();
  if (!endpoint || !p256dh || !auth || endpoint.length > 2000) {
    return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });
  }

  try {
    await savePushSubscription({
      patientId,
      endpoint,
      p256dh,
      auth,
      userAgent: request.headers.get("user-agent"),
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError("push", "subscribe-failed", error, { patientId });
    return NextResponse.json({ error: "Could not save subscription." }, { status: 500 });
  }
}
