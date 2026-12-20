"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { transitionQueueAction } from "@/server/actions/reception.actions";

type Result = { error?: string; success?: string } | null;

export function VisitDispositionActions({
  queueId,
  encounterId,
  priority,
  canAdmit,
  canComplete,
  requiresOverride,
  investigationsReady,
  pendingInvestigationCount,
}: {
  queueId: string;
  encounterId: string;
  priority: "routine" | "priority" | "urgent" | "emergency";
  canAdmit: boolean;
  canComplete: boolean;
  requiresOverride: boolean;
  investigationsReady: boolean;
  pendingInvestigationCount: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<Result>(null);

  return (
    <div className={`visit-disposition${investigationsReady ? " is-ready" : " is-blocked"}`}>
      <div className="visit-disposition__copy">
        <p className="eyebrow">Disposition</p>
        <h3>{investigationsReady ? "Results reviewed — choose the next step" : "Results are still outstanding"}</h3>
        <p>
          {investigationsReady
            ? "Send the patient home to complete this visit, or admit them for inpatient care. Completing the visit requires every ordered investigation to be approved."
            : `${pendingInvestigationCount} investigation${pendingInvestigationCount === 1 ? "" : "s"} must be approved before this visit can be completed. You can still admit the patient.`}
        </p>
      </div>
      <div className="visit-disposition__actions">
        {canAdmit ? <Link className="btn btn--secondary" href={`/staff/wards/admissions/new?encounter=${encounterId}`}>Admit patient</Link> : null}
        {canComplete ? (
          <form
            action={(formData) => startTransition(async () => {
              const outcome = await transitionQueueAction(queueId, "completed", priority, formData);
              setResult(outcome);
              if (!outcome?.error) {
                router.push("/staff/queue");
                router.refresh();
              }
            })}
            className="visit-disposition__form"
          >
            {requiresOverride ? <label className="visit-disposition__override"><span>Override reason</span><input className="staff-queue-override-reason" name="override_reason" placeholder="Why you are completing on behalf of the clinician" required /></label> : null}
            <button className="btn" disabled={pending || !investigationsReady} type="submit">
              {pending ? "Completing..." : "Send home & complete visit"}
            </button>
          </form>
        ) : null}
      </div>
      {!investigationsReady ? <p className="visit-disposition__note">Complete the lab/imaging steps above, then return here to finish the visit.</p> : null}
      {result?.error ? <p className="staff-form-message staff-form-message--error" role="alert">{result.error}</p> : null}
      {result?.success ? <p className="staff-form-message staff-form-message--success" role="status">{result.success}</p> : null}
    </div>
  );
}
