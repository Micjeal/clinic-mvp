import { Wallet, Smartphone, Landmark, FlaskConical, ScanLine } from "lucide-react";
import { requirePatient } from "@/server/auth/require-patient";
import { createAdminClient } from "@/lib/supabase/admin";
import { clinicOrganizationId } from "@/config/clinic";
import { PatientPageHeader } from "@/features/patient/components/patient-content";
import { InvoicePayButton } from "@/features/portal/components/invoice-pay-button";
import { isMomoConfigured } from "@/server/services/momo.service";

export const metadata = { title: "Billing & Results" };

export default async function PortalBillingPage() {
  const { patient } = await requirePatient();
  const admin = createAdminClient() as unknown as import("@supabase/supabase-js").SupabaseClient;
  const [invoicesRes, labRes, imagingRes, settingsRes] = await Promise.all([
    admin.from("invoices").select("id,invoice_number,status,currency_code,total,balance,issued_at,due_at").eq("patient_id", patient.id).not("status", "in", "(draft,void,refunded)").order("created_at", { ascending: false }).limit(50),
    admin.from("lab_results").select("id,result_value,unit,reference_range,abnormal_flag,result_text,resulted_at,lab_order_items!inner(lab_orders!inner(patient_id),lab_tests(name,code))").eq("lab_order_items.lab_orders.patient_id", patient.id).eq("patient_visible", true).order("resulted_at", { ascending: false }).limit(50),
    admin.from("imaging_reports").select("id,findings,impression,recommendations,status,patient_visible,reported_at,imaging_orders!inner(patient_id,imaging_tests(name))").eq("imaging_orders.patient_id", patient.id).eq("patient_visible", true).order("reported_at", { ascending: false }).limit(50),
    admin.from("organization_settings").select("mobile_money_provider,mobile_money_number,mobile_money_account_name,payment_instructions,bank_name,bank_account_name,bank_account_number").eq("organization_id", clinicOrganizationId()).maybeSingle(),
  ]);
  const invoices = invoicesRes.data ?? [];
  const labResults = labRes.data ?? [];
  const imagingReports = imagingRes.data ?? [];
  const paySettings = settingsRes.data;
  const momoEnabled = isMomoConfigured();
  const unpaid = invoices.filter((inv) => Number(inv.balance) > 0);
  const paidHistory = invoices.filter((inv) => Number(inv.balance) <= 0);
  const outstanding = unpaid.reduce((sum, i) => sum + Number(i.balance), 0);
  const showMobileMoney = Boolean(paySettings?.mobile_money_number) && unpaid.length > 0;
  const showBank = Boolean(paySettings?.bank_name && paySettings?.bank_account_number) && unpaid.length > 0;

  return (
    <div className="patient-portal-page">
      <PatientPageHeader eyebrow="Billing" title="Billing & Results" description="Your invoices, payments and released test results." />

      <div className="billing-summary">
        <div className="billing-summary__card"><span>Invoices</span><strong>{invoices.length}</strong></div>
        <div className="billing-summary__card"><span>Outstanding</span><strong>{outstanding.toLocaleString()} UGX</strong></div>
        <div className="billing-summary__card"><span>Lab results</span><strong>{labResults.length}</strong></div>
        <div className="billing-summary__card"><span>Imaging reports</span><strong>{imagingReports.length}</strong></div>
      </div>

      <section className="patient-section">
        <div className="patient-section-heading"><div><p className="eyebrow">Payments</p><h2>Invoices</h2></div></div>
        {showMobileMoney ? (
          <div className="patient-pay-card">
            <span className="patient-pay-card__icon"><Smartphone aria-hidden="true" /></span>
            <div>
              <h3>Pay with {paySettings?.mobile_money_provider || "mobile money"}</h3>
              <p>Send payment to <strong>{paySettings?.mobile_money_number}</strong>{paySettings?.mobile_money_account_name ? <> · {paySettings.mobile_money_account_name}</> : null}. Quote your invoice number as the reference, then show your confirmation at reception so staff can record it.</p>
              {paySettings?.payment_instructions ? <p className="patient-pay-card__note">{paySettings.payment_instructions}</p> : null}
            </div>
          </div>
        ) : null}
        {showBank ? (
          <div className="patient-pay-card">
            <span className="patient-pay-card__icon"><Landmark aria-hidden="true" /></span>
            <div>
              <h3>Pay by bank transfer</h3>
              <p>Bank: <strong>{paySettings?.bank_name}</strong>{paySettings?.bank_account_name ? <> · {paySettings.bank_account_name}</> : null} · Account: <strong>{paySettings?.bank_account_number}</strong>. Quote your invoice number as the reference.</p>
            </div>
          </div>
        ) : null}
        {invoices.length === 0 ? <div className="patient-empty-state"><Wallet aria-hidden="true" /><div><h3>No invoices yet</h3><p>Charges for your visits will appear here once billed.</p></div></div> : (
          <>
            {unpaid.length ? (
              <>
                <h3 className="patient-subsection-title">Amount due</h3>
                <div className="patient-table-wrap"><table className="patient-table patient-table--scroll">
                  <thead><tr><th>Invoice</th><th>Status</th><th className="patient-col-amount">Total</th><th className="patient-col-amount">Balance</th><th>Issued</th><th>Due</th><th /></tr></thead>
                  <tbody>
                    {unpaid.map((inv) => (
                      <tr key={inv.id}>
                        <td><strong>{inv.invoice_number}</strong></td>
                        <td><span className={`patient-status patient-status--${inv.status}`}>{String(inv.status).replace("_", " ")}</span></td>
                        <td>{Number(inv.total).toLocaleString()} {inv.currency_code}</td>
                        <td><strong>{Number(inv.balance).toLocaleString()} {inv.currency_code}</strong></td>
                        <td>{inv.issued_at ? new Date(inv.issued_at).toLocaleDateString() : "—"}</td>
                        <td>{inv.due_at ? new Date(inv.due_at).toLocaleDateString() : "—"}</td>
                        <td><InvoicePayButton balance={Number(inv.balance)} currency={inv.currency_code} defaultPhone={patient.phone} invoiceId={inv.id} invoiceNumber={inv.invoice_number} momoEnabled={momoEnabled} paySettings={paySettings} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              </>
            ) : null}
            {paidHistory.length ? (
              <>
                <h3 className="patient-subsection-title">Payment history</h3>
                <div className="patient-table-wrap"><table className="patient-table patient-table--scroll">
                  <thead><tr><th>Invoice</th><th>Status</th><th className="patient-col-amount">Total</th><th className="patient-col-amount">Balance</th><th>Issued</th><th /></tr></thead>
                  <tbody>
                    {paidHistory.map((inv) => (
                      <tr key={inv.id}>
                        <td><strong>{inv.invoice_number}</strong></td>
                        <td><span className={`patient-status patient-status--${inv.status}`}>{String(inv.status).replace("_", " ")}</span></td>
                        <td>{Number(inv.total).toLocaleString()} {inv.currency_code}</td>
                        <td>—</td>
                        <td>{inv.issued_at ? new Date(inv.issued_at).toLocaleDateString() : "—"}</td>
                        <td />
                      </tr>
                    ))}
                  </tbody>
                </table></div>
              </>
            ) : null}
          </>
        )}
      </section>

      <section className="patient-section">
        <div className="patient-section-heading"><div><p className="eyebrow">Diagnostics</p><h2>Lab results</h2></div></div>
        {labResults.length === 0 ? <p className="patient-empty">No released lab results.</p> : (
          <ul className="patient-list">
            {labResults.map((r) => {
              const item = Array.isArray(r.lab_order_items) ? r.lab_order_items[0] : r.lab_order_items;
              const test = item && typeof item === "object" ? (item as { lab_tests?: { name?: string; code?: string } | { name?: string; code?: string }[] }).lab_tests : undefined;
              const testName = Array.isArray(test) ? test[0]?.name : test?.name;
              const testCode = Array.isArray(test) ? test[0]?.code : test?.code;
              return (
                <li key={r.id} className="patient-list-item patient-result-item">
                  <span className="patient-result-item__icon"><FlaskConical aria-hidden="true" /></span>
                  <div className="patient-result-item__body">
                    <strong>{testName ?? "Laboratory test"}{testCode ? <span className="patient-sub"> · {testCode}</span> : null}</strong>
                    <p className="patient-result-item__value">
                      {r.result_value ?? r.result_text ?? "Result"}{r.unit ? ` ${r.unit}` : ""}
                      {r.reference_range ? <span className="patient-sub"> · ref {r.reference_range}</span> : null}
                      {r.abnormal_flag && r.abnormal_flag !== "normal" ? <span className="patient-flag"> {r.abnormal_flag}</span> : null}
                    </p>
                    {r.result_text && r.result_value ? <p className="patient-sub">{r.result_text}</p> : null}
                    <span className="patient-sub">{r.resulted_at ? new Date(r.resulted_at).toLocaleDateString() : ""}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="patient-section">
        <div className="patient-section-heading"><div><p className="eyebrow">Diagnostics</p><h2>Imaging reports</h2></div></div>
        {imagingReports.length === 0 ? <p className="patient-empty">No released imaging reports.</p> : (
          <ul className="patient-list">
            {imagingReports.map((r) => {
              const order = Array.isArray(r.imaging_orders) ? r.imaging_orders[0] : r.imaging_orders;
              const exam = order && typeof order === "object" ? (order as { imaging_tests?: { name?: string } | { name?: string }[] }).imaging_tests : undefined;
              const examName = Array.isArray(exam) ? exam[0]?.name : exam?.name;
              return (
                <li key={r.id} className="patient-list-item patient-result-item">
                  <span className="patient-result-item__icon"><ScanLine aria-hidden="true" /></span>
                  <div className="patient-result-item__body">
                    <strong>{examName ?? "Imaging report"}</strong>
                    {r.impression ? <p>{r.impression}</p> : r.findings ? <p>{r.findings}</p> : null}
                    {r.recommendations ? <p className="patient-sub">Recommendations: {r.recommendations}</p> : null}
                    <span className="patient-sub">{r.reported_at ? new Date(r.reported_at).toLocaleDateString() : ""}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
