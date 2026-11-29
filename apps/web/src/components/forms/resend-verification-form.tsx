"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { resendVerificationAction } from "@/server/actions/auth.actions";

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn auth-submit" disabled={pending}>{pending ? "Sending…" : "Resend confirmation link"}</button>;
}

export default function ResendVerificationForm() {
  const [state, action] = useActionState(resendVerificationAction, null);
  return <form action={action} className="auth-form">
    <label>Email address<input autoComplete="email" name="email" required type="email" /></label>
    {state?.error ? <p className="error" role="alert">{state.error}</p> : null}
    {state?.success ? <p className="success" role="status">{state.success}</p> : null}
    <Submit />
  </form>;
}
