import Link from "next/link";
import { MailCheck } from "lucide-react";
import ResendVerificationForm from "@/components/forms/resend-verification-form";

export const metadata = { title: "Resend confirmation" };

export default function ResendVerificationPage() {
  return <section className="auth-page"><div className="site-container auth-layout">
    <div className="auth-intro"><span className="icon-box"><MailCheck aria-hidden="true" /></span><p className="eyebrow">Patient access</p><h1>Confirm your email.</h1><p>Request a fresh confirmation link to finish setting up your patient account.</p></div>
    <div className="auth-card"><div><h2>Resend confirmation</h2><p>Enter the email address you used to register.</p></div><ResendVerificationForm /><p className="auth-switch"><Link href="/login">Back to sign in</Link></p></div>
  </div></section>;
}
