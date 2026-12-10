import { NextResponse } from "next/server";
import { requirePatient } from "@/server/auth/require-patient";
import { removePushSubscription } from "@/server/services/push.service";
import { AuthenticationError, NotFoundError } from "@/server/errors";
import { logServerError } from "@/server/logging";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let patientId: string;
  try {
    const { patient } = await requirePatient();
    patientId = patient.id;
  } catch (error) {
    if (error instanceof AuthenticationError || error instanceof NotFoundError) {
      return NextResponse.json({ error: "Sign in to manage notifications." }, { status: 401 });
    }
    throw error;
  }

  let body: { endpoint?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const endpoint = body.endpoint?.trim();
  if (!endpoint) return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });

  try {
    await removePushSubscription(endpoint, patientId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    logServerError("push", "unsubscribe-failed", error, { patientId });
    return NextResponse.json({ error: "Could not remove subscription." }, { status: 500 });
  }
}
