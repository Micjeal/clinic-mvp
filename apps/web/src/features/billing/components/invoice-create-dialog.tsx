"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { InvoiceCreateForm } from "@/features/billing/components/invoice-create-form";
import { InvoiceWorkspaceDialog } from "@/features/billing/components/invoice-workspace-dialog";

type Patient = { id: string; first_name: string; last_name: string; patient_number: string | null };
type Facility = { id: string; name: string };

export function InvoiceCreateDialog({ patients, facilities, triggerClassName = "btn btn-primary", children }: {
  patients: Patient[];
  facilities: Facility[];
  triggerClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [createdInvoiceId, setCreatedInvoiceId] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return <>
    <button className={triggerClassName} onClick={() => setOpen(true)} type="button">{children}</button>
    {open ? <div className="invoice-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section aria-labelledby="invoice-dialog-title" aria-modal="true" className="invoice-dialog" role="dialog">
        <header className="invoice-dialog__header">
          <div><p className="billing-section-eyebrow">Finance</p><h2 id="invoice-dialog-title">New invoice</h2><p>Bill a patient for services rendered. You can issue and take payment right after creating it.</p></div>
          <button aria-label="Close invoice form" className="invoice-dialog__close" onClick={() => setOpen(false)} type="button"><X aria-hidden="true" /></button>
        </header>
        <div className="invoice-dialog__body"><InvoiceCreateForm
          facilities={facilities}
          onCreated={(invoiceId) => {
            setOpen(false);
            setCreatedInvoiceId(invoiceId);
            router.refresh();
          }}
          patients={patients}
        /></div>
      </section>
    </div> : null}
    <InvoiceWorkspaceDialog
      key={createdInvoiceId ?? "closed"}
      initialView="invoice"
      invoiceId={createdInvoiceId ?? ""}
      onClose={() => setCreatedInvoiceId(null)}
      open={Boolean(createdInvoiceId)}
    />
  </>;
}
