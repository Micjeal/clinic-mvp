"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, ReceiptText, ShieldCheck, Wallet } from "lucide-react";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { InvoiceWorkspaceDialog } from "@/features/billing/components/invoice-workspace-dialog";
import { PatientQuickViewDialog } from "@/features/patients/components/patient-quick-view-dialog";
import { ClaimActions, ClaimForm, PolicyForm, SchemeForm } from "@/features/insurance/components/insurance-workspace";
import {
  getClaimFormAction,
  getClaimWorkspaceAction,
  getPoliciesDirectoryAction,
  getSchemesDirectoryAction,
} from "@/server/actions/insurance.actions";
import type {
  ClaimFormBundle,
  InsuranceClaimWorkspace,
  InsurancePolicyRow,
  InsuranceSchemeOption,
  PoliciesDirectory,
  SchemesDirectory,
} from "@/server/services/insurance.service";

export type InsuranceClaimRow = {
  id: string;
  claim_number: string;
  status: string;
  claimed_amount: number;
  approved_amount: number | null;
  paid_amount: number | null;
  currency_code: string;
  diagnosis_summary?: string | null;
  notes?: string | null;
  submitted_at?: string | null;
  patients?: { id?: string; first_name?: string | null; last_name?: string | null; patient_number?: string | null } | null;
  insurance_schemes?: { id?: string; name?: string | null } | null;
  invoices?: { id?: string; invoice_number?: string | null; total?: number | null; currency_code?: string | null } | null;
};

const STATUS_LABELS: Record<string, string> = { draft: "Draft", submitted: "Submitted", under_review: "Under review", approved: "Approved", partially_paid: "Part paid", paid: "Paid", denied: "Denied", appealed: "Appealed" };
const TYPE_LABELS: Record<string, string> = { nhif: "NHIF", private: "Private", employer: "Employer", community: "Community", other: "Other" };

function money(value: number | string | null | undefined) {
  return Number(value ?? 0).toLocaleString();
}

function claimStatusClass(status: string) {
  if (status === "paid") return "workspace-status--paid";
  if (status === "denied") return "workspace-status--void";
  if (status === "approved" || status === "partially_paid") return "workspace-status--issued";
  if (status === "draft") return "workspace-status--draft";
  return "workspace-status--pending";
}

export function InsuranceWorkspace({ claims, canCreateClaim }: { claims: InsuranceClaimRow[]; canCreateClaim: boolean }) {
  const router = useRouter();

  const [claimId, setClaimId] = useState<string | null>(null);
  const [claim, setClaim] = useState<InsuranceClaimWorkspace | null>(null);
  const [claimLoading, setClaimLoading] = useState(false);
  const [claimError, setClaimError] = useState("");

  const [newClaimOpen, setNewClaimOpen] = useState(false);
  const [formBundle, setFormBundle] = useState<ClaimFormBundle | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState("");

  const [schemesOpen, setSchemesOpen] = useState(false);
  const [schemesDir, setSchemesDir] = useState<SchemesDirectory | null>(null);
  const [schemesLoading, setSchemesLoading] = useState(false);
  const [schemesError, setSchemesError] = useState("");

  const [policiesOpen, setPoliciesOpen] = useState(false);
  const [policiesDir, setPoliciesDir] = useState<PoliciesDirectory | null>(null);
  const [policiesLoading, setPoliciesLoading] = useState(false);
  const [policiesError, setPoliciesError] = useState("");

  const [invoiceId, setInvoiceId] = useState<string | null>(null);

  const loadClaim = useCallback(async (id: string) => {
    setClaimLoading(true);
    setClaimError("");
    try {
      const result = await getClaimWorkspaceAction(id);
      if ("error" in result) {
        setClaimError(result.error);
        setClaim(null);
        return;
      }
      setClaim(result);
    } catch {
      setClaimError("We couldn't load this claim.");
    } finally {
      setClaimLoading(false);
    }
  }, []);

  const openClaim = (id: string) => {
    setClaimId(id);
    setClaim(null);
    setClaimError("");
    void loadClaim(id);
  };

  const openNewClaim = async () => {
    setNewClaimOpen(true);
    setFormLoading(true);
    setFormError("");
    try {
      const result = await getClaimFormAction();
      if ("error" in result) setFormError(result.error);
      else setFormBundle(result);
    } catch {
      setFormError("We couldn't load the claim form.");
    } finally {
      setFormLoading(false);
    }
  };

  const loadSchemes = useCallback(async () => {
    setSchemesLoading(true);
    setSchemesError("");
    try {
      const result = await getSchemesDirectoryAction();
      if ("error" in result) setSchemesError(result.error);
      else setSchemesDir(result);
    } catch {
      setSchemesError("We couldn't load the schemes.");
    } finally {
      setSchemesLoading(false);
    }
  }, []);

  const openSchemes = () => {
    setSchemesOpen(true);
    void loadSchemes();
  };

  const loadPolicies = useCallback(async () => {
    setPoliciesLoading(true);
    setPoliciesError("");
    try {
      const result = await getPoliciesDirectoryAction();
      if ("error" in result) setPoliciesError(result.error);
      else setPoliciesDir(result);
    } catch {
      setPoliciesError("We couldn't load the policies.");
    } finally {
      setPoliciesLoading(false);
    }
  }, []);

  const openPolicies = () => {
    setPoliciesOpen(true);
    void loadPolicies();
  };

  const active = claim?.claim;
  const activePatient = active?.patients ?? null;
  const activeScheme = active?.insurance_schemes ?? null;
  const activeInvoice = active?.invoices ?? null;
  const activeInvoiceId = activeInvoice?.id ?? null;
  const patientName = activePatient ? [activePatient.first_name, activePatient.last_name].filter(Boolean).join(" ") || "Patient" : "Patient";
  const approvedOutstanding = active ? Math.max(0, Number(active.approved_amount ?? active.claimed_amount) - Number(active.paid_amount ?? 0)) : 0;

  return (
    <>
      <div className="staff-page">
        <StaffPageHeader
          actions={<>
            <button className="btn btn--secondary" onClick={openSchemes} type="button"><ShieldCheck aria-hidden="true" />Schemes</button>
            <button className="btn btn--secondary" onClick={openPolicies} type="button"><Wallet aria-hidden="true" />Policies</button>
            {canCreateClaim ? <button className="btn" onClick={openNewClaim} type="button"><Plus aria-hidden="true" />New claim</button> : null}
          </>}
          description="Medical schemes, patient policies and insurance claims — open a claim to process it without leaving this page."
          eyebrow="Finance"
          title="Insurance & claims"
        />

        <div className="staff-kpi-grid">
          <div className="staff-kpi"><span>Open claims</span><strong>{claims.filter((c) => !["paid", "denied"].includes(c.status)).length}</strong></div>
          <div className="staff-kpi"><span>Awaiting payout</span><strong>{claims.filter((c) => ["submitted", "under_review", "approved"].includes(c.status)).reduce((s, c) => s + Number(c.claimed_amount) - Number(c.paid_amount ?? 0), 0).toLocaleString()} UGX</strong></div>
          <div className="staff-kpi"><span>Total claims</span><strong>{claims.length}</strong></div>
        </div>

        <section className="staff-panel">
          <div className="billing-section-heading">
            <div>
              <p className="billing-section-eyebrow">Claims</p>
              <h2>Insurance claims</h2>
              <p>Click a claim number or press Process to review and approve payouts in place.</p>
            </div>
            <span className="billing-count-badge">{claims.length} claims</span>
          </div>
          <div className="staff-table-wrap">
            <table className="staff-table">
              <thead><tr><th>Claim</th><th>Patient</th><th>Scheme</th><th className="staff-col-amount">Claimed</th><th className="staff-col-amount">Paid</th><th>Status</th><th /></tr></thead>
              <tbody>
                {claims.length === 0 ? <tr><td colSpan={7} className="staff-table-empty">No claims yet.{canCreateClaim ? " Use New claim to create the first one." : ""}</td></tr> :
                  claims.map((row) => {
                    const patient = row.patients;
                    const scheme = row.insurance_schemes;
                    const name = patient ? `${patient.first_name ?? ""} ${patient.last_name ?? ""}`.trim() || "Patient" : "—";
                    return (
                      <tr key={row.id}>
                        <td><button className="workspace-link-trigger workspace-link-trigger--strong" onClick={() => openClaim(row.id)} type="button">{row.claim_number}</button></td>
                        <td>{patient?.id ? <PatientQuickViewDialog name={name} patientId={patient.id} /> : name}{patient?.patient_number ? <span className="staff-table-sub billing-patient-number">{patient.patient_number}</span> : null}</td>
                        <td>{scheme?.name ?? "—"}</td>
                        <td className="staff-col-amount">{money(row.claimed_amount)} {row.currency_code}</td>
                        <td className="staff-col-amount">{money(row.paid_amount)}</td>
                        <td><span className={`staff-status staff-status--${row.status === "paid" ? "paid" : row.status === "denied" ? "void" : "issued"}`}>{STATUS_LABELS[row.status] ?? row.status.replace("_", " ")}</span></td>
                        <td><button className="btn btn--secondary btn--compact" onClick={() => openClaim(row.id)} type="button">Open</button></td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <WorkspaceDialog
        description={active ? `${patientName}${activeScheme?.name ? ` • ${activeScheme.name}` : ""}` : "Loading claim…"}
        eyebrow="Finance · Insurance claim"
        headerActions={active ? <span className={`workspace-status ${claimStatusClass(active.status)}`}>{STATUS_LABELS[active.status] ?? active.status.replace("_", " ")}</span> : null}
        onClose={() => setClaimId(null)}
        open={Boolean(claimId)}
        size="lg"
        title={active?.claim_number ?? "Insurance claim"}
      >
        {claimLoading && !claim ? <p className="workspace-dialog__state" role="status">Loading claim…</p> : null}
        {claimError ? (
          <div className="workspace-dialog__state" role="alert">
            <p>{claimError}</p>
            {claimId ? <button className="btn btn--secondary btn--compact" onClick={() => { void loadClaim(claimId); }} type="button">Try again</button> : null}
          </div>
        ) : null}
        {active && claim ? (
          <div className="workspace-stack">
            <div className="workspace-figures">
              <div><span>Claimed</span><strong>{money(active.claimed_amount)} {active.currency_code}</strong></div>
              <div><span>Approved</span><strong>{active.approved_amount != null ? `${money(active.approved_amount)} ${active.currency_code}` : "—"}</strong></div>
              <div className={Number(active.paid_amount ?? 0) > 0 ? "is-settled" : ""}><span>Paid by insurer</span><strong>{money(active.paid_amount)} {active.currency_code}</strong></div>
            </div>

            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Claim details</h3><span>{active.submitted_at ? `Submitted ${new Date(active.submitted_at).toLocaleDateString()}` : "Not submitted yet"}</span></div>
              <dl className="workspace-detail-grid">
                <div><dt>Patient</dt><dd>{patientName}{activePatient?.patient_number ? ` (${activePatient.patient_number})` : ""}</dd></div>
                <div><dt>Scheme</dt><dd>{activeScheme?.name ?? "—"}{activeScheme?.coverage_percent != null ? ` — ${activeScheme.coverage_percent}% cover` : ""}</dd></div>
                <div><dt>Invoice</dt><dd>{activeInvoice?.invoice_number ? <>{activeInvoice.invoice_number}{activeInvoice.total != null ? ` · ${money(activeInvoice.total)} ${activeInvoice.currency_code ?? ""}` : ""}</> : "Manual claim"}</dd></div>
                <div><dt>Approved outstanding</dt><dd>{money(approvedOutstanding)} {active.currency_code}</dd></div>
                <div><dt>Diagnosis</dt><dd>{active.diagnosis_summary || "—"}</dd></div>
                <div><dt>Notes</dt><dd>{active.notes || "—"}</dd></div>
                <div><dt>Submitted</dt><dd>{active.submitted_at ? new Date(active.submitted_at).toLocaleString() : "—"}</dd></div>
                <div><dt>Processed</dt><dd>{active.processed_at ? new Date(active.processed_at).toLocaleString() : "—"}</dd></div>
              </dl>
              {activeInvoiceId ? (
                <div className="workspace-actions-row">
                  <button className="btn btn--secondary btn--compact" onClick={() => { setClaimId(null); setInvoiceId(activeInvoiceId); }} type="button"><ReceiptText aria-hidden="true" />Open invoice &amp; collect</button>
                  <span className="workspace-hint">Opens the invoice workspace here without leaving insurance.</span>
                </div>
              ) : null}
            </section>

            {claim.canSubmit || claim.canProcess ? (
              <section className="workspace-pay-panel">
                <div className="workspace-pay-panel__head">
                  <div>
                    <p className="billing-section-eyebrow">Next step</p>
                    <h3>{active.status === "draft" ? "Submit the claim" : active.status === "submitted" ? "Start review" : "Process this claim"}</h3>
                    <p>{active.status === "draft" ? "Submit the draft to the scheme so it can be reviewed." : active.status === "submitted" ? "Move the claim into review, then approve, deny or record the insurer payout." : "Approve, deny or record the insurer payout. Payouts update the linked invoice balance automatically."}</p>
                  </div>
                </div>
                <ClaimActions
                  canProcess={claim.canProcess}
                  canSubmit={claim.canSubmit}
                  claimId={active.id}
                  onChanged={() => {
                    if (claimId) void loadClaim(claimId);
                    router.refresh();
                  }}
                  status={active.status}
                />
              </section>
            ) : (
              <p className="workspace-hint">You can view this claim. Creating claims or processing approvals and payouts needs the matching insurance permission.</p>
            )}
          </div>
        ) : null}
      </WorkspaceDialog>

      <WorkspaceDialog
        description={formBundle ? "Claim against a patient invoice or manually. Selecting an invoice fills the patient and amount." : "Loading claim form…"}
        eyebrow="Finance · New claim"
        onClose={() => setNewClaimOpen(false)}
        open={newClaimOpen}
        size="lg"
        title="New insurance claim"
      >
        {formLoading ? <p className="workspace-dialog__state" role="status">Loading claim form…</p> : null}
        {formError ? <p className="workspace-message workspace-message--error" role="alert">{formError}</p> : null}
        {formBundle ? (
          <ClaimForm
            facilities={formBundle.facilities}
            invoices={formBundle.invoices as never}
            onCreated={(createdId) => {
              setNewClaimOpen(false);
              setClaim(null);
              setClaimId(createdId);
              router.refresh();
            }}
            patients={formBundle.patients as never}
            schemes={formBundle.schemes as never}
          />
        ) : null}
      </WorkspaceDialog>

      <WorkspaceDialog
        description="Payers and medical schemes used for claims and patient policies."
        eyebrow="Finance · Insurance"
        onClose={() => setSchemesOpen(false)}
        open={schemesOpen}
        size="lg"
        title="Insurance schemes"
      >
        {schemesLoading && !schemesDir ? <p className="workspace-dialog__state" role="status">Loading schemes…</p> : null}
        {schemesError ? <p className="workspace-message workspace-message--error" role="alert">{schemesError}</p> : null}
        {schemesDir ? (
          <div className="workspace-stack">
            {schemesDir.canManage ? (
              <section className="workspace-section">
                <div className="workspace-section__head"><h3>Add a scheme</h3><span>Available immediately for claims</span></div>
                <SchemeForm onSaved={() => { void loadSchemes(); router.refresh(); }} />
              </section>
            ) : null}
            <section className="workspace-section">
              <div className="workspace-section__head"><h3>All schemes</h3><span>{schemesDir.schemes.length} configured</span></div>
              {schemesDir.schemes.length === 0 ? <p className="workspace-empty">No schemes configured yet.</p> : (
                <div className="workspace-table-wrap"><table className="workspace-table">
                  <thead><tr><th>Name</th><th>Type</th><th>Coverage</th><th>Pre-auth</th><th>Contact</th></tr></thead>
                  <tbody>
                    {schemesDir.schemes.map((scheme: InsuranceSchemeOption) => (
                      <tr key={scheme.id}>
                        <td>{scheme.name}</td>
                        <td>{TYPE_LABELS[scheme.scheme_type] ?? scheme.scheme_type}</td>
                        <td>{Number(scheme.coverage_percent)}%</td>
                        <td>{scheme.preauth_required ? "Required" : "—"}</td>
                        <td>{scheme.contact_phone ?? scheme.contact_email ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              )}
            </section>
          </div>
        ) : null}
      </WorkspaceDialog>

      <WorkspaceDialog
        description="Coverage linked to patients. Add or review policies without leaving the insurance page."
        eyebrow="Finance · Insurance"
        onClose={() => setPoliciesOpen(false)}
        open={policiesOpen}
        size="lg"
        title="Patient insurance policies"
      >
        {policiesLoading && !policiesDir ? <p className="workspace-dialog__state" role="status">Loading policies…</p> : null}
        {policiesError ? <p className="workspace-message workspace-message--error" role="alert">{policiesError}</p> : null}
        {policiesDir ? (
          <div className="workspace-stack">
            {policiesDir.canManage ? (
              <section className="workspace-section">
                <div className="workspace-section__head"><h3>Add a policy</h3><span>Links coverage to a patient</span></div>
                <PolicyForm
                  onSaved={() => { void loadPolicies(); router.refresh(); }}
                  patients={policiesDir.patients as never}
                  schemes={policiesDir.schemes as never}
                />
              </section>
            ) : null}
            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Active policies</h3><span>{policiesDir.policies.length} active</span></div>
              {policiesDir.policies.length === 0 ? <p className="workspace-empty">No active policies.</p> : (
                <div className="workspace-table-wrap"><table className="workspace-table">
                  <thead><tr><th>Policy</th><th>Scheme</th><th>Member</th><th>Coverage</th><th>Valid</th></tr></thead>
                  <tbody>
                    {policiesDir.policies.map((policy: InsurancePolicyRow) => (
                      <tr key={policy.id}>
                        <td>{policy.policy_number}</td>
                        <td>{policy.insurance_schemes?.name ?? "—"}</td>
                        <td>{policy.member_number ?? "—"}</td>
                        <td>{policy.coverage_percent != null ? `${policy.coverage_percent}%` : "Scheme default"}</td>
                        <td>{policy.valid_from ? `${policy.valid_from} → ${policy.valid_to ?? "open"}` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              )}
            </section>
          </div>
        ) : null}
      </WorkspaceDialog>

      <InvoiceWorkspaceDialog
        key={invoiceId ?? "closed"}
        initialView="invoice"
        invoiceId={invoiceId ?? ""}
        onClose={() => setInvoiceId(null)}
        open={Boolean(invoiceId)}
      />
    </>
  );
}
