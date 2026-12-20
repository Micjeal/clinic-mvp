"use client";

import { useState, useTransition } from "react";
import {
  approveAndReleaseLabResultServerAction,
  approveLabResultServerAction,
  collectSampleAction,
  processItemAction,
  saveLabResultAction,
  setLabResultVisibilityAction,
} from "@/server/actions/lab.actions";
import { useSoftRefresh } from "@/lib/use-soft-refresh";
import type { LabItemStage } from "@/lib/lab-workflow";

type ActionResult = { success?: string | boolean; error?: string };

function Feedback({ message, tone }: { message: string; tone: "error" | "success" }) {
  if (!message) return null;
  return <p className={`staff-form-message staff-form-message--${tone}`} role={tone === "error" ? "alert" : "status"}>{message}</p>;
}

/** Stage-aware sample buttons. Result entry lives in `LabResultForm`. */
export function LabItemActions({ itemId, orderId, stage, canWrite }: { itemId: string; orderId: string; stage: LabItemStage; canWrite: boolean }) {
  const [pending, startTransition] = useTransition();
  // Feedback is scoped to the stage that produced it. Once the item moves on
  // (e.g. collected → processing) the old message disappears instead of
  // hanging around next to the next step's controls.
  const [feedback, setFeedback] = useState<{ stage: LabItemStage; message: string; tone: "error" | "success" } | null>(null);
  const refresh = useSoftRefresh();

  if (!canWrite || (stage !== "collect" && stage !== "process")) {
    return null;
  }

  const config = stage === "collect"
    ? { label: "Collect sample", action: () => collectSampleAction(itemId, orderId), success: "Sample collected." }
    : { label: "Start processing", action: () => processItemAction(itemId, orderId), success: "Sample is now processing." };

  const visibleFeedback = feedback?.stage === stage ? feedback : null;

  return (
    <div className="lab-inline-action">
      <button
        className="btn btn--secondary btn--compact"
        disabled={pending}
        onClick={() => {
          setFeedback(null);
          startTransition(async () => {
            const outcome = await config.action();
            setFeedback({
              stage,
              message: outcome.error ?? config.success,
              tone: outcome.error ? "error" : "success",
            });
            if (!outcome.error) refresh();
          });
        }}
        type="button"
      >
        {pending ? "Saving…" : config.label}
      </button>
      <Feedback message={visibleFeedback?.message ?? ""} tone={visibleFeedback?.tone ?? "error"} />
    </div>
  );
}

type ItemResult = {
  id: string;
  result_value: string | null;
  unit: string | null;
  reference_range: string | null;
  abnormal_flag: string | null;
  result_text: string | null;
  resulted_at: string | null;
  approved_at: string | null;
  patient_visible: boolean;
} | null;

export function LabResultForm({ itemId, orderId, patientId, unit, referenceRange, result, stage }: {
  itemId: string;
  orderId: string;
  patientId: string;
  unit: string | null;
  referenceRange: string | null;
  result: ItemResult;
  stage: LabItemStage;
}) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"error" | "success">("error");
  const [fields, setFields] = useState({
    result_value: result?.result_value ?? "",
    unit: result?.unit ?? unit ?? "",
    reference_range: result?.reference_range ?? referenceRange ?? "",
    abnormal_flag: result?.abnormal_flag ?? "",
    result_text: result?.result_text ?? "",
  });
  const refresh = useSoftRefresh();

  if (stage !== "result" && stage !== "approve") return null;

  const updateField = (name: keyof typeof fields, value: string) => {
    setFields((previous) => ({ ...previous, [name]: value }));
    // A saved/updated confirmation or a previous error no longer describes
    // what is on screen once the user starts editing again.
    if (message) setMessage("");
  };

  return (
    <form
      action={(formData) => startTransition(async () => {
        const value = String(formData.get("result_value") ?? "").trim();
        const text = String(formData.get("result_text") ?? "").trim();
        if (!value && !text) {
          setTone("error");
          setMessage("Enter a result value or a comment. Blank results are not accepted.");
          return;
        }
        const outcome: ActionResult = await saveLabResultAction(null, formData);
        if (outcome.error) {
          setTone("error");
          setMessage(outcome.error);
          return;
        }
        // Keep the saved (trimmed) values in the inputs so the result can be
        // reviewed or corrected, and clear any stale failure message.
        setFields({
          result_value: value,
          unit: String(formData.get("unit") ?? "").trim(),
          reference_range: String(formData.get("reference_range") ?? "").trim(),
          abnormal_flag: String(formData.get("abnormal_flag") ?? "").trim(),
          result_text: text,
        });
        setTone("success");
        setMessage(result ? "Result updated — awaiting approval." : "Result saved — awaiting approval.");
        refresh();
      })}
      className="staff-form-grid lab-result-form"
    >
      <input name="item_id" type="hidden" value={itemId} />
      <input name="order_id" type="hidden" value={orderId} />
      <input name="patient_id" type="hidden" value={patientId} />
      <label>Result value<input inputMode="decimal" name="result_value" onChange={(event) => updateField("result_value", event.target.value)} placeholder="e.g. 5.4" value={fields.result_value} /></label>
      <label>Unit<input name="unit" onChange={(event) => updateField("unit", event.target.value)} placeholder="e.g. g/dL" value={fields.unit} /></label>
      <label>Reference range<input name="reference_range" onChange={(event) => updateField("reference_range", event.target.value)} placeholder="e.g. 12–16" value={fields.reference_range} /></label>
      <label>Flag<select name="abnormal_flag" onChange={(event) => updateField("abnormal_flag", event.target.value)} value={fields.abnormal_flag}>
        <option value="">Not flagged</option>
        <option value="normal">Normal</option>
        <option value="low">Low</option>
        <option value="high">High</option>
        <option value="critical">Critical</option>
        <option value="abnormal">Abnormal</option>
      </select></label>
      <label className="staff-form-grid__wide">Comment / result text<textarea name="result_text" onChange={(event) => updateField("result_text", event.target.value)} placeholder="Required when there is no numeric value" rows={2} value={fields.result_text} /></label>
      <p className="lab-result-form__hint">Enter a value or a comment. A result cannot be saved blank.</p>
      <div className="lab-result-form__actions">
        <button className="btn lab-result-form__save" disabled={pending} type="submit">{pending ? "Saving…" : result ? "Update result" : "Save result"}</button>
        <Feedback message={message} tone={tone} />
      </div>
    </form>
  );
}

export function ApproveResultButton({ resultId, orderId, compact = true }: { resultId: string; orderId: string; compact?: boolean }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const refresh = useSoftRefresh();
  return (
    <div className="lab-inline-action">
      <button
        className={compact ? "btn btn--secondary btn--compact" : "btn btn--secondary"}
        disabled={pending}
        onClick={() => startTransition(async () => {
          const outcome = await approveLabResultServerAction(resultId, orderId);
          setMessage(outcome.error ?? "");
          if (!outcome.error) refresh();
        })}
        title="Approve this result now and release it to the patient later"
        type="button"
      >
        {pending ? "Approving…" : "Approve, release later"}
      </button>
      <Feedback message={message} tone="error" />
    </div>
  );
}

export function ApproveAndReleaseButton({ resultId, orderId }: { resultId: string; orderId: string }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const refresh = useSoftRefresh();
  return (
    <div className="lab-inline-action">
      <button
        className="btn btn--compact"
        disabled={pending}
        onClick={() => startTransition(async () => {
          const outcome = await approveAndReleaseLabResultServerAction(resultId, orderId);
          setMessage(outcome.error ?? "");
          if (!outcome.error) refresh();
        })}
        title="Approve this result and release it to the patient portal immediately"
        type="button"
      >
        {pending ? "Releasing…" : "Approve & release"}
      </button>
      <Feedback message={message} tone="error" />
    </div>
  );
}

export function ReleaseResultButton({ resultId, orderId, visible }: { resultId: string; orderId: string; visible: boolean }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const refresh = useSoftRefresh();
  return (
    <div className="lab-inline-action">
      <button
        className="btn btn--secondary btn--compact"
        disabled={pending}
        onClick={() => startTransition(async () => {
          const outcome = await setLabResultVisibilityAction(resultId, orderId, !visible);
          setMessage(outcome.error ?? "");
          if (!outcome.error) refresh();
        })}
        title={visible ? "Hide this released result from the patient portal" : "Release this approved result to the patient portal"}
        type="button"
      >
        {pending ? "Saving…" : visible ? "Hide from patient" : "Release to patient"}
      </button>
      <Feedback message={message} tone="error" />
    </div>
  );
}
