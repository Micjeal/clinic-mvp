"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClaimAction, createPolicyAction, createSchemeAction, processClaimAction, submitClaimAction } from "@/server/actions/insurance.actions";
import { useSoftRefresh } from "@/lib/use-soft-refresh";

type Invoice = { id: string; invoice_number: string; patient_id: string; total: number; balance: number; currency_code: string; patients?: { first_name?: string; last_name?: string; patient_number?: string } | null };
type Scheme = { id: string; name: string; scheme_type: string; coverage_percent: number };
type Patient = { id: string; first_name: string; last_name: string; patient_number: string | null };

export function ClaimForm({ invoices, schemes, patients, facilities, onCreated }: { invoices: Invoice[]; schemes: Scheme[]; patients: Patient[]; facilities: { id: string; name: string }[]; onCreated?: (claimId: string) => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [patientId, setPatientId] = useState("");
  const [claimedAmount, setClaimedAmount] = useState("");
  const [currencyCode, setCurrencyCode] = useState("UGX");
  const invoice = invoices.find((item) => item.id === invoiceId);

  const selectInvoice = (value: string) => {
    setInvoiceId(value);
    const selected = invoices.find((item) => item.id === value);
    if (selected) {
      setClaimedAmount(String(Number(selected.balance)));
      setCurrencyCode(selected.currency_code || "UGX");
      setPatientId(selected.patient_id);
    } else {
      setClaimedAmount("");
      setCurrencyCode("UGX");
    }
  };

  return (
    <form action={(formData) => startTransition(async () => {
      setError("");
      const result = await createClaimAction(null, formData);
      if (result.error) { setError(result.error); return; }
      if (result.claimId) {
        if (onCreated) onCreated(result.claimId);
        else router.push(`/staff/insurance/claims/${result.claimId}`);
      }
    })} className="staff-editor-sections">
      <section className="staff-editor-section">
        <p className="eyebrow">Claim</p>
        <h2>New insurance claim</h2>
        <p className="workspace-hint">Pick an invoice to fill the patient and claimed amount automatically, or create a manual claim.</p>
        <div className="staff-form-grid">
          <label>Invoice (optional)<select name="invoice_id" onChange={(e) => selectInvoice(e.target.value)} value={invoiceId}>
            <option value="">Manual claim — no invoice</option>
            {invoices.map((item) => {
              const patient = item.patients;
              return <option key={item.id} value={item.id}>{item.invoice_number} — {patient ? `${patient.first_name} ${patient.last_name}` : "Patient"} • {Number(item.balance).toLocaleString()} due</option>;
            })}
          </select></label>
          <label>Scheme<select name="insurance_scheme_id" required>
            <option value="">Choose a scheme</option>
            {schemes.map((scheme) => <option key={scheme.id} value={scheme.id}>{scheme.name} ({scheme.scheme_type.toUpperCase()})</option>)}
          </select></label>
          <label>Patient<select name="patient_id" onChange={(e) => setPatientId(e.target.value)} required value={patientId}>
            <option value="">Choose a patient</option>
            {patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.first_name} {patient.last_name}{patient.patient_number ? ` (${patient.patient_number})` : ""}</option>)}
          </select></label>
          <label>Facility<select name="facility_id" required>
            <option value="">Choose a facility</option>
            {facilities.map((facility) => <option key={facility.id} value={facility.id}>{facility.name}</option>)}
          </select></label>
          <label>Claimed amount<input min="0.01" name="claimed_amount" onChange={(e) => setClaimedAmount(e.target.value)} required step="0.01" type="number" value={claimedAmount} /></label>
          <label>Currency<input maxLength={3} name="currency_code" onChange={(e) => setCurrencyCode(e.target.value)} value={currencyCode} /></label>
          <label className="staff-form-grid__wide">Diagnosis summary<input name="diagnosis_summary" placeholder="e.g. Severe malaria, admitted 2 days" /></label>
          <label className="staff-form-grid__wide">Notes<textarea name="notes" rows={2} /></label>
        </div>
      </section>
      {invoice ? <p className="workspace-hint">Claiming against invoice {invoice.invoice_number} ({Number(invoice.balance).toLocaleString()} {invoice.currency_code} balance).</p> : null}
      {error ? <p className="staff-form-message staff-form-message--error" role="alert">{error}</p> : null}
      <div className="staff-form-actions"><button className="btn" disabled={pending} type="submit">{pending ? "Creating…" : "Create claim"}</button></div>
    </form>
  );
}

export function ClaimActions({ claimId, status, canProcess, canSubmit = true, onChanged }: { claimId: string; status: string; canProcess: boolean; canSubmit?: boolean; onChanged?: () => void }) {
  const refresh = useSoftRefresh();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const notify = () => {
    if (onChanged) onChanged();
    else refresh();
  };
  const run = (fn: () => Promise<{ error?: string }>, successText: string) => startTransition(async () => {
    setMessage("");
    const result = await fn();
    setMessage(result.error ?? successText);
    if (!result.error) notify();
  });
  const showProcess = canProcess && ["under_review", "approved", "partially_paid"].includes(status);
  return (
    <div>
      <div className="staff-form-actions" style={{ flexWrap: "wrap" }}>
        {status === "draft" && canSubmit ? <button className="btn btn--compact" disabled={pending} onClick={() => run(() => submitClaimAction(claimId), "Claim submitted to the scheme.")} type="button">Submit to scheme</button> : null}
        {canProcess && status === "submitted" ? <button className="btn btn--compact" disabled={pending} onClick={() => run(() => processInline(claimId, "under_review"), "Claim moved to under review.")} type="button">Start review</button> : null}
      </div>
      {showProcess ? <ProcessForm claimId={claimId} onChanged={notify} status={status} /> : null}
      {message ? <p className="workspace-hint" role="status">{message}</p> : null}
    </div>
  );
}

function processInline(claimId: string, action: "under_review") {
  const formData = new FormData();
  formData.set("claim_id", claimId);
  formData.set("action", action);
  return processClaimAction(null, formData);
}

function ProcessForm({ claimId, status, onChanged }: { claimId: string; status: string; onChanged: () => void }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const onlyPayout = status === "partially_paid";
  return (
    <form action={(formData) => startTransition(async () => {
      setMessage("");
      const result = await processClaimAction(null, formData);
      setMessage(result.error ?? "Claim updated.");
      if (!result.error) onChanged();
    })} className="staff-form-grid workspace-process-form">
      <input name="claim_id" type="hidden" value={claimId} />
      {onlyPayout ? (
        <input name="action" type="hidden" value="paid" />
      ) : (
        <label>Decision<select name="action" defaultValue="approved">
          <option value="approved">Approve</option>
          <option value="denied">Deny</option>
          <option value="paid">Record insurer payout</option>
        </select></label>
      )}
      {onlyPayout ? <p className="workspace-hint staff-form-grid__wide">This claim is part paid. Record the remaining insurer payout against the approved amount.</p> : null}
      <label>Approved amount<input min="0" name="approved_amount" placeholder="Defaults to claimed amount" step="0.01" type="number" /></label>
      <label>Payout amount<input min="0" name="paid_amount" placeholder="Defaults to approved outstanding" step="0.01" type="number" /></label>
      <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Processing…" : "Apply decision"}</button>{message ? <span className="workspace-hint" role="status">{message}</span> : null}</div>
    </form>
  );
}

export function SchemeForm({ onSaved }: { onSaved?: () => void }) {
  const refresh = useSoftRefresh();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <form action={(formData) => startTransition(async () => {
      setMessage("");
      const result = await createSchemeAction(null, formData);
      setMessage(result.error ?? "Scheme added.");
      if (!result.error) {
        if (onSaved) onSaved();
        else refresh();
      }
    })} className="staff-form-grid workspace-directory-form">
      <label>Name<input name="name" placeholder="e.g. NHIF" required /></label>
      <label>Type<select name="scheme_type" defaultValue="private"><option value="nhif">NHIF</option><option value="private">Private</option><option value="employer">Employer</option><option value="community">Community</option><option value="other">Other</option></select></label>
      <label>Phone<input name="contact_phone" /></label>
      <label>Email<input name="contact_email" type="email" /></label>
      <label>Coverage %<input max="100" min="0" name="coverage_percent" step="0.01" type="number" /></label>
      <label style={{ display: "flex", alignItems: "center", gap: ".5rem" }}><input name="preauth_required" type="checkbox" value="true" /> Pre-authorisation required</label>
      <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Adding…" : "Add scheme"}</button>{message ? <span className="workspace-hint" role="status">{message}</span> : null}</div>
    </form>
  );
}

export function PolicyForm({ patients, schemes, onSaved }: { patients: Patient[]; schemes: Scheme[]; onSaved?: () => void }) {
  const refresh = useSoftRefresh();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <form action={(formData) => startTransition(async () => {
      setMessage("");
      const result = await createPolicyAction(null, formData);
      setMessage(result.error ?? "Policy added.");
      if (!result.error) {
        if (onSaved) onSaved();
        else refresh();
      }
    })} className="staff-form-grid workspace-directory-form">
      <label>Patient<select name="patient_id" required><option value="">Choose…</option>{patients.map((p) => <option key={p.id} value={p.id}>{p.first_name} {p.last_name}{p.patient_number ? ` (${p.patient_number})` : ""}</option>)}</select></label>
      <label>Scheme<select name="insurance_scheme_id" required><option value="">Choose…</option>{schemes.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Policy number<input name="policy_number" required /></label>
      <label>Member number<input name="member_number" /></label>
      <label>Group number<input name="group_number" /></label>
      <label>Coverage %<input max="100" min="0" name="coverage_percent" step="0.01" type="number" /></label>
      <label>Valid from<input name="valid_from" type="date" /></label>
      <label>Valid to<input name="valid_to" type="date" /></label>
      <div className="staff-form-actions"><button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Adding…" : "Add policy"}</button>{message ? <span className="workspace-hint" role="status">{message}</span> : null}</div>
    </form>
  );
}
