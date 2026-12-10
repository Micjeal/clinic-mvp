"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Smartphone, X, XCircle } from "lucide-react";
import { checkMomoPaymentStatusAction, initiateMomoPaymentAction } from "@/server/actions/portal-payment.actions";

type Phase = "idle" | "form" | "waiting" | "success" | "failed";

export function MomoPayButton({ invoiceId, invoiceNumber, balance, currency, defaultPhone }: {
  invoiceId: string;
  invoiceNumber: string;
  balance: number;
  currency: string;
  defaultPhone?: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [phone, setPhone] = useState(defaultPhone ?? "");
  const [error, setError] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
  useEffect(() => stopPolling, []);

  const close = () => { stopPolling(); setOpen(false); setPhase("idle"); setError(""); };

  const startPolling = (ref: string) => {
    stopPolling();
    let attempts = 0;
    pollRef.current = setInterval(async () => {
      attempts += 1;
      const result = await checkMomoPaymentStatusAction(ref);
      if (result.status === "successful") {
        stopPolling();
        setPhase("success");
        router.refresh();
      } else if (result.status === "failed") {
        stopPolling();
        setPhase("failed");
        setError("reason" in result && result.reason ? String(result.reason) : "Payment was not completed.");
      } else if (attempts >= 24 || "error" in result) {
        stopPolling();
        setPhase("failed");
        setError("Timed out waiting for confirmation. If you approved the prompt, the clinic will confirm shortly.");
      }
    }, 5000);
  };

  const submit = async () => {
    setError("");
    setPhase("waiting");
    const result = await initiateMomoPaymentAction({ invoiceId, phone });
    if ("error" in result && result.error) {
      setPhase("form");
      setError(result.error);
      return;
    }
    if (result.referenceId) {
      setReferenceId(result.referenceId);
      startPolling(result.referenceId);
    } else {
      setPhase("form");
      setError("Could not start the payment.");
    }
  };

  return (
    <>
      <button className="momo-pay-button" onClick={() => setOpen(true)} type="button">
        <Smartphone aria-hidden="true" />Pay
      </button>
      {open ? (
        <div className="momo-pay-backdrop" role="presentation">
          <div aria-label={`Pay invoice ${invoiceNumber}`} aria-modal="true" className="momo-pay-dialog" role="dialog">
            <div className="momo-pay-dialog__header">
              <div>
                <h3>Pay with MTN MoMo</h3>
                <p>{invoiceNumber} · {balance.toLocaleString()} {currency}</p>
              </div>
              <button aria-label="Close" className="momo-pay-dialog__close" onClick={close} type="button"><X aria-hidden="true" /></button>
            </div>

            {phase === "form" || phase === "idle" ? (
              <div className="momo-pay-dialog__body">
                <p>Enter the MTN mobile money number to charge. You&apos;ll get a prompt on that phone — approve it with your PIN.</p>
                <label className="momo-pay-field">
                  <span>MTN MoMo number</span>
                  <input inputMode="tel" onChange={(e) => setPhone(e.target.value)} placeholder="e.g. 0772 123 456" type="tel" value={phone} />
                </label>
                {error ? <p className="momo-pay-error" role="alert">{error}</p> : null}
                <button className="momo-pay-submit" disabled={!phone.trim()} onClick={() => void submit()} type="button">Send payment request</button>
              </div>
            ) : null}

            {phase === "waiting" ? (
              <div className="momo-pay-dialog__body momo-pay-dialog__body--center">
                <span className="momo-pay-spinner" aria-hidden="true" />
                <h4>Check your phone</h4>
                <p>A payment prompt was sent to <strong>{phone}</strong>. Enter your MTN MoMo PIN to approve {balance.toLocaleString()} {currency}.</p>
                <p className="momo-pay-hint">This window updates automatically once you approve.</p>
              </div>
            ) : null}

            {phase === "success" ? (
              <div className="momo-pay-dialog__body momo-pay-dialog__body--center">
                <CheckCircle2 aria-hidden="true" className="momo-pay-success-icon" />
                <h4>Payment received</h4>
                <p>Your payment for {invoiceNumber} was confirmed. The invoice balance has been updated.</p>
                <button className="momo-pay-submit" onClick={close} type="button">Done</button>
              </div>
            ) : null}

            {phase === "failed" ? (
              <div className="momo-pay-dialog__body momo-pay-dialog__body--center">
                <XCircle aria-hidden="true" className="momo-pay-fail-icon" />
                <h4>Payment not completed</h4>
                <p>{error}</p>
                <div className="momo-pay-actions">
                  <button className="momo-pay-submit" onClick={() => { setPhase("form"); setError(""); }} type="button">Try again</button>
                  <button className="momo-pay-ghost" onClick={close} type="button">Close</button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
