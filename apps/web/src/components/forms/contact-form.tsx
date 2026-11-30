"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { submitContactAction } from "@/server/actions/contact.actions";

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn" disabled={pending} type="submit">{pending ? "Sending..." : "Send message"}</button>;
}

export function ContactForm() {
  const [state, action] = useActionState(submitContactAction, null);
  return <form action={action} className="auth-form contact-form">
    <div className="form-grid"><label>Your name<input autoComplete="name" maxLength={120} name="name" required /></label><label>Email address<input autoComplete="email" maxLength={254} name="email" required type="email" /></label></div>
    <label>Subject<input maxLength={140} name="subject" required /></label>
    <label>Message<textarea maxLength={5000} minLength={10} name="message" required rows={6} /></label>
    <label aria-hidden="true" className="contact-form__trap" tabIndex={-1}>Leave this field empty<input autoComplete="off" name="website" tabIndex={-1} /></label>
    {state?.error ? <p className="error" role="alert">{state.error}</p> : null}
    {state?.success ? <p className="success" role="status">{state.success}</p> : null}
    <Submit />
  </form>;
}
