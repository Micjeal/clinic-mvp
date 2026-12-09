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
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"error" | "success">("error");
  const refresh = useSoftRefresh();

  if (!canWrite || (stage !== "collect" && stage !== "process")) {
    return message ? <Feedback message={message} tone={tone} /> : null;
  }

  const config = stage === "collect"
    ? { label: "Collect sample", action: () => collectSampleAction(itemId, orderId), success: "Sample collected." }
    : { label: "Start processing", action: () => processItemAction(itemId, orderId), success: "Sample is now processing." };

  return (
    <div className="lab-inline-action">
      <button
        className="btn btn--secondary btn--compact"
        disabled={pending}
        onClick={() => startTransition(async () => {
          const outcome = await config.action();
          setTone(outcome.error ? "error" : "success");
          setMessage(outcome.error ?? config.success);
          if (!outcome.error) refresh();
        })}
        type="button"
      >
        {pending ? "Saving…" : config.label}
      </button>
      <Feedback message={message} tone={tone} />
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
  const refresh = useSoftRefresh();

  if (stage !== "result" && stage !== "approve") return null;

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
        setTone(outcome.error ? "error" : "success");
        setMessage(outcome.error ?? "Result saved — awaiting approval.");
        if (!outcome.error) refresh();
      })}
      className="staff-form-grid lab-result-form"
    >
      <input name="item_id" type="hidden" value={itemId} />
      <input name="order_id" type="hidden" value={orderId} />
      <input name="patient_id" type="hidden" value={patientId} />
      <label>Result value<input defaultValue={result?.result_value ?? ""} inputMode="decimal" name="result_value" placeholder="e.g. 5.4" /></label>
      <label>Unit<input defaultValue={result?.unit ?? unit ?? ""} name="unit" placeholder="e.g. g/dL" /></label>
      <label>Reference range<input defaultValue={result?.reference_range ?? referenceRange ?? ""} name="reference_range" placeholder="e.g. 12–16" /></label>
      <label>Flag<select defaultValue={result?.abnormal_flag ?? ""} name="abnormal_flag">
        <option value="">Not flagged</option>
        <option value="normal">Normal</option>
        <option value="low">Low</option>
        <option value="high">High</option>
        <option value="critical">Critical</option>
        <option value="abnormal">Abnormal</option>
      </select></label>
      <label className="staff-form-grid__wide">Comment / result text<textarea defaultValue={result?.result_text ?? ""} name="result_text" placeholder="Required when there is no numeric value" rows={2} /></label>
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
        type="button"
      >
        {pending ? "Approving…" : "Approve only"}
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
        type="button"
      >
        {pending ? "Saving…" : visible ? "Hide from patient" : "Release to patient"}
      </button>
      <Feedback message={message} tone="error" />
    </div>
  );
}
