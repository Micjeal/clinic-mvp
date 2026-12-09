"use client";

import { useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { setPaymentMethodsAction } from "@/server/actions/settings.actions";
import { PAYMENT_METHODS } from "@/lib/payment-methods";

export function PaymentMethods({ disabled }: { disabled: string[] }) {
  const [pending, startTransition] = useTransition();
  const [off, setOff] = useState<Set<string>>(new Set(disabled));
  const [message, setMessage] = useState("");

  const toggle = (value: string) => {
    const next = new Set(off);
    if (next.has(value)) next.delete(value); else next.add(value);
    const enabled = PAYMENT_METHODS.map((m) => m.value).filter((v) => !next.has(v));
    if (!enabled.length) { setMessage("Keep at least one payment method enabled."); return; }
    setOff(next);
    setMessage("");
    startTransition(async () => {
      const result = await setPaymentMethodsAction(enabled);
      setMessage(result.error ?? "");
    });
  };

  return (
    <div className="payment-methods">
      {PAYMENT_METHODS.map((method) => {
        const enabled = !off.has(method.value);
        return (
          <button
            aria-pressed={enabled}
            className={`payment-methods__toggle${enabled ? " is-on" : ""}`}
            disabled={pending}
            key={method.value}
            onClick={() => toggle(method.value)}
            type="button"
          >
            <span className="payment-methods__switch" aria-hidden="true"><i /></span>
            {method.label}
          </button>
        );
      })}
      {message ? <p className="staff-form-message staff-form-message--error" role="alert">{message}</p> : null}
      {!message && pending ? <p className="staff-form-message" role="status"><CheckCircle2 aria-hidden="true" size={13} /> Saving…</p> : null}
    </div>
  );
}
