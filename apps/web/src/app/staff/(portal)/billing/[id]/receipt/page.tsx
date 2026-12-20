import { notFound } from "next/navigation";
import Link from "next/link";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { StaffPageHeader } from "@/features/staff/components/staff-content";
import { getInvoiceReceipt } from "@/server/services/billing.service";
import { InvoiceReceiptPreview } from "@/features/billing/components/invoice-receipt";

export const metadata = { title: "Receipt" };

export default async function InvoiceReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let data;
  try {
    data = await getInvoiceReceipt(id);
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const { invoice, payments, organization, receiptFooter } = data;

  return (
    <div className="staff-page">
      <div className="print-controls-page" data-print-hide="true">
        <Link className="btn btn--secondary btn--compact" href={`/staff/billing/${invoice.id}`}>Back to invoice</Link>
      </div>
      <StaffPageHeader eyebrow="Finance" title="Payment receipt" description={`${invoice.invoice_number} • ${invoice.status.replace("_", " ")}`} />
      <div style={{ maxWidth: "860px" }}>
        <InvoiceReceiptPreview
          invoice={invoice as never}
          organization={organization as never}
          payments={payments as never}
          receiptFooter={receiptFooter}
        />
      </div>
    </div>
  );
}
