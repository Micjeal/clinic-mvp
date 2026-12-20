"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { WorkspaceDialog } from "@/components/ui/workspace-dialog";
import { getPatientBriefAction } from "@/server/actions/patient-brief.actions";
import type { PatientBrief } from "@/server/services/patient-records.service";

function ageFrom(dateOfBirth: string | null | undefined) {
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const month = now.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age >= 0 ? age : null;
}

export function PatientQuickViewDialog({ patientId, name, className = "workspace-link-trigger" }: {
  patientId: string;
  name: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<PatientBrief | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestRef = useRef(0);

  const openDialog = async () => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setOpen(true);
    setLoading(true);
    setError("");
    setData(null);
    try {
      const result = await getPatientBriefAction(patientId);
      if (requestRef.current !== requestId) return;
      if ("error" in result) setError(result.error);
      else setData(result);
    } catch {
      if (requestRef.current === requestId) setError("We couldn't load this patient.");
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  };

  const patient = data?.patient;
  const fullName = patient ? [patient.first_name, patient.last_name].filter(Boolean).join(" ") || name : name;
  const age = ageFrom(patient?.date_of_birth);
  const address = patient ? [patient.address_line, patient.city, patient.district].filter(Boolean).join(", ") : "";

  return (
    <>
      <button className={className} onClick={() => { void openDialog(); }} type="button">{name}</button>
      <WorkspaceDialog
        description={patient?.patient_number ? `Patient ${patient.patient_number}` : "Patient snapshot"}
        eyebrow="Patient"
        onClose={() => setOpen(false)}
        open={open}
        title={fullName}
      >
        {loading ? <p className="workspace-dialog__state" role="status">Loading patient…</p> : null}
        {error ? <p className="workspace-message workspace-message--error" role="alert">{error}</p> : null}
        {data && patient ? (
          <div className="workspace-stack">
            <div className="workspace-figures">
              <div className={data.outstanding > 0 ? "is-due" : ""}>
                <span>Outstanding balance</span>
                <strong>{Number(data.outstanding).toLocaleString()} UGX</strong>
              </div>
              <div><span>Phone</span><strong>{patient.phone || "—"}</strong></div>
              <div><span>Email</span><strong>{patient.email || "—"}</strong></div>
            </div>

            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Patient details</h3></div>
              <dl className="workspace-detail-grid">
                <div><dt>Patient number</dt><dd>{patient.patient_number || "—"}</dd></div>
                <div><dt>Date of birth</dt><dd>{patient.date_of_birth ? new Date(patient.date_of_birth).toLocaleDateString() : "—"}{age != null ? ` (${age} yrs)` : ""}</dd></div>
                <div><dt>Sex</dt><dd>{patient.sex || "—"}</dd></div>
                <div><dt>Blood group</dt><dd>{patient.blood_group || "—"}</dd></div>
                <div><dt>Address</dt><dd>{address || "—"}</dd></div>
                <div><dt>Status</dt><dd>{patient.is_active === false ? "Inactive" : "Active"}</dd></div>
              </dl>
            </section>

            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Insurance policies</h3><span>{data.policies.length ? `${data.policies.length} on file` : "None"}</span></div>
              {data.policies.length === 0 ? <p className="workspace-empty">No insurance policies linked to this patient.</p> : (
                <ul className="workspace-payment-list">
                  {data.policies.map((policy) => (
                    <li key={policy.id}>
                      <div className="workspace-payment-list__main">
                        <strong>{policy.insurance_schemes?.name || "Scheme"} · {policy.policy_number}</strong>
                        <span>
                          Coverage {Number(policy.coverage_percent ?? policy.insurance_schemes?.coverage_percent ?? 100)}%
                          {policy.member_number ? ` • Member ${policy.member_number}` : ""}
                        </span>
                        {policy.valid_from || policy.valid_to ? <small>Valid {policy.valid_from ? new Date(policy.valid_from).toLocaleDateString() : "—"} → {policy.valid_to ? new Date(policy.valid_to).toLocaleDateString() : "open"}</small> : null}
                      </div>
                      <div className="workspace-payment-list__side">
                        <span className={`workspace-status workspace-status--${policy.status}`}>{policy.status}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="workspace-section">
              <div className="workspace-section__head"><h3>Recent invoices</h3><span>{data.invoices.length ? `${data.invoices.length} shown` : "None"}</span></div>
              {data.invoices.length === 0 ? <p className="workspace-empty">No invoices for this patient yet.</p> : (
                <ul className="workspace-payment-list">
                  {data.invoices.map((invoice) => (
                    <li key={invoice.id}>
                      <div className="workspace-payment-list__main">
                        <strong>{invoice.invoice_number}</strong>
                        <span>Total {Number(invoice.total).toLocaleString()} {invoice.currency_code} • Balance {Number(invoice.balance).toLocaleString()} {invoice.currency_code}</span>
                        <small>{new Date(invoice.created_at).toLocaleDateString()}</small>
                      </div>
                      <div className="workspace-payment-list__side">
                        <span className={`workspace-status workspace-status--${invoice.status}`}>{invoice.status.replace("_", " ")}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {data.canViewRecord ? (
              <div className="workspace-actions-row">
                <Link className="btn btn--secondary btn--compact" href={`/staff/patients/${patient.id}`}>Open full patient record →</Link>
                <span className="workspace-hint">The full clinical record opens as a separate page when needed.</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </WorkspaceDialog>
    </>
  );
}
