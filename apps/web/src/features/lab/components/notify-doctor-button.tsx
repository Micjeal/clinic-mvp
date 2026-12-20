"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, RotateCcw, Send } from "lucide-react";
import { notifyDoctorLabAction, undoNotifyDoctorLabAction } from "@/server/actions/lab.actions";
import { notifyDoctorImagingAction } from "@/server/actions/radiology.actions";

export function NotifyDoctorButton({ orderId, kind, notified }: { orderId: string; kind: "lab" | "imaging"; notified: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (notified) {
    return (
      <div className="notify-doctor-state" aria-live="polite">
        <span className="notify-doctor-state__badge">
          <CheckCircle2 aria-hidden="true" />
          Sent to doctor
        </span>
        {kind === "lab" ? (
          <button
            className="btn btn--secondary btn--compact notify-doctor-state__undo"
            disabled={pending}
            onClick={() => startTransition(async () => {
              const result = await undoNotifyDoctorLabAction(orderId);
              if (!result?.error) router.refresh();
            })}
            type="button"
            title="Undo if this was marked as sent by mistake"
          >
            <RotateCcw aria-hidden="true" />
            {pending ? "Undoing..." : "Undo"}
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <button className="btn" disabled={pending} onClick={() => startTransition(async () => {
      const result = kind === "lab" ? await notifyDoctorLabAction(orderId) : await notifyDoctorImagingAction(orderId);
      if (!result?.error) router.refresh();
    })} type="button">
      <Send aria-hidden="true" />
      {pending ? "Sending..." : "Send to doctor"}
    </button>
  );
}
