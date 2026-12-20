import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { StaffSection } from "@/features/staff/components/staff-content";
import { AuthorizationError } from "@/server/errors";
import { getSettingsContext } from "@/server/services/settings.service";
import { SettingsBackLink } from "@/features/settings/components/settings-back-link";
import { ReceiptText } from "lucide-react";
import { ChargeCatalog } from "@/features/settings/components/charge-catalog";
import { PaymentMethods } from "@/features/settings/components/payment-methods";
import { listStandardCharges } from "@/server/repositories/charge.repository";
import { createClient } from "@/lib/supabase/server";
import { PendingLabTests } from "@/features/settings/components/pending-lab-tests";
import { SettingsForm } from "@/features/settings/components/settings-form";
import { updatePaymentSettingsAction } from "@/server/actions/settings.actions";
import { isMomoConfigured } from "@/server/services/momo.service";

export const metadata = { title: "Billing & payments · Settings" };

async function pendingTests(orgId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("lab_tests").select("id,code,name,price").eq("organization_id", orgId).eq("is_active", false).order("created_at", { ascending: false }).limit(50);
  return data ?? [];
}

export default async function BillingSettingsPage() {
  let context;
  try {
    context = await getSettingsContext();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const effective = context.effective;

  return (
    <div className="staff-page">
      <SettingsBackLink />
      <div className="staff-page-heading staff-page-heading--doctor lab-order-heading">
        <div className="staff-doctor-avatar lab-order-heading__icon" aria-hidden="true"><ReceiptText size={26} /></div>
        <div className="doctor-identity-copy">
          <p className="eyebrow">Settings</p>
          <h1>Billing & payments</h1>
          <p>Currency, payment methods, invoices, receipts and the charge catalog that drives automatic billing.</p>
        </div>
      </div>

      <StaffSection title="Currency" eyebrow="Organization" description="Set under Organization profile. It applies to new invoices and payments only.">
        <dl className="staff-settings-summary">
          <div><dt>Billing currency</dt><dd>{context.organization.currency_code}</dd></div>
          <div><dt>Historical records</dt><dd>Each invoice and payment stores its own currency — past transactions are never converted.</dd></div>
        </dl>
      </StaffSection>

      <StaffSection title="Payment methods" eyebrow="Recording" description="Choose which methods staff can pick when recording payments. Disabled methods disappear from the payment form.">
        <PaymentMethods disabled={effective.disabled_payment_methods ?? []} />
      </StaffSection>

      <div className="staff-form-page">
        <SettingsForm
          action={updatePaymentSettingsAction}
          cancelHref="/staff/settings"
          submitLabel="Save payment details"
          sections={[
            {
              eyebrow: "Patient payments",
              title: "Mobile money & payment instructions",
              description: "Shown to patients on their portal billing page so they know where to send mobile money payments. Staff still record each payment manually after confirming it.",
              fields: [
                { name: "auto_invoicing_enabled", label: "Automatically generate & send invoices", type: "checkbox", defaultValue: effective.auto_invoicing_enabled, hint: "When on, pending visit charges become issued invoices automatically and the patient is notified. Turn off to keep manual invoicing." },
                { name: "mobile_money_provider", label: "Mobile money provider", type: "text", defaultValue: effective.mobile_money_provider, placeholder: "e.g. MTN Mobile Money, Airtel Money", hint: "Leave blank to hide mobile money instructions." },
                { name: "mobile_money_number", label: "Mobile money number", type: "text", defaultValue: effective.mobile_money_number, placeholder: "e.g. 0772 000 000" },
                { name: "mobile_money_account_name", label: "Account name", type: "text", defaultValue: effective.mobile_money_account_name, placeholder: "Name the money is sent to" },
                { name: "payment_instructions", label: "Extra payment instructions", type: "textarea", defaultValue: effective.payment_instructions, placeholder: "e.g. Send the invoice number as the reference, then show your receipt at reception.", wide: true, hint: "Optional note shown under the payment details." },
              ],
            },
            {
              eyebrow: "Bank transfer",
              title: "Bank account details",
              description: "Shown to patients alongside mobile money so they can pay by bank transfer. Leave blank to hide.",
              fields: [
                { name: "bank_name", label: "Bank name", type: "text", defaultValue: effective.bank_name, placeholder: "e.g. Stanbic Bank Uganda" },
                { name: "bank_account_name", label: "Account name", type: "text", defaultValue: effective.bank_account_name, placeholder: "Name on the account" },
                { name: "bank_account_number", label: "Account number", type: "text", defaultValue: effective.bank_account_number, placeholder: "e.g. 9030XXXXXXXX" },
              ],
            },
            {
              eyebrow: "Invoices & receipts",
              title: "Numbering, terms, tax & footer",
              description: "Controls how new invoices are numbered, when they fall due, the default tax rate applied to manual invoices, and the message printed on receipts.",
              fields: [
                { name: "invoice_prefix", label: "Invoice prefix", type: "text", defaultValue: effective.invoice_prefix, placeholder: "INV-", hint: "Letters, digits and dashes — e.g. CMC- produces CMC-2026-00001." },
                { name: "invoice_due_days", label: "Payment terms (days)", type: "number", defaultValue: effective.invoice_due_days, hint: "Days after issue before the invoice is due. 0 = due on receipt." },
                { name: "default_tax_rate_percent", label: "Default tax rate (%)", type: "number", defaultValue: effective.default_tax_rate_percent, hint: "Applied to new manual invoices. 0 = no tax. Existing invoices keep their totals." },
                { name: "receipt_footer", label: "Receipt footer", type: "textarea", defaultValue: effective.receipt_footer, placeholder: "e.g. Thank you for choosing us. Bring this receipt for any queries.", wide: true, hint: "Optional message shown at the bottom of receipts." },
              ],
            },
          ]}
        />
      </div>

      <StaffSection className="billing-settings-panel" title="Standard charges" eyebrow="Catalog" description="Stable fees used for automatic charge capture — consultation, triage, bed-day, procedures and lab tests. Lab charges prefer a catalog entry whose name contains the test name; the price on the test itself is the fallback. Changing a price here affects new charges only.">
        <ChargeCatalog charges={await listStandardCharges(context.organization.id)} />
      </StaffSection>
      <StaffSection title="Pending lab tests" eyebrow="Approval" description="Tests requested by clinicians stay inactive until approved here.">
        <PendingLabTests tests={await pendingTests(context.organization.id)} />
      </StaffSection>
      <StaffSection title="Provider integration" eyebrow="Status">
        <dl className="staff-settings-summary">
          <div><dt>Patient payment gateway</dt><dd>{isMomoConfigured() ? "MTN MoMo collection configured — patients can pay invoices online from the portal; pending requests are reconciled by the nightly cron." : "Not configured — invoices are settled at the front desk"}</dd></div>
          <div><dt>Refunds & receipts</dt><dd>Receipts print from each invoice (footer above); refunds reverse a completed payment and restore the invoice balance.</dd></div>
          <div><dt>Tax engine</dt><dd>Flat default rate above — per-line tax is entered on the invoice where used</dd></div>
        </dl>
      </StaffSection>
    </div>
  );
}
