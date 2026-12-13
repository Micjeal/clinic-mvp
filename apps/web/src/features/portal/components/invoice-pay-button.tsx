"use client";

import { useState } from "react";
import { Landmark, Smartphone, X } from "lucide-react";
import { MomoPayButton } from "@/features/portal/components/momo-pay-button";

type PaySettings = {
  mobile_money_provider: string | null;
  mobile_money_number: string | null;
  mobile_money_account_name: string | null;
  payment_instructions: string | null;
  bank_name: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
};

export function InvoicePayButton({ invoiceId, invoiceNumber, balance, currency, defaultPhone, momoEnabled, paySettings }: {
  invoiceId: string;
  invoiceNumber: string;
  balance: number;
  currency: string;
  defaultPhone?: string | null;
  momoEnabled: boolean;
  paySettings: PaySettings | null;
}) {
  const [open, setOpen] = useState(false);

  if (momoEnabled) {
    return <MomoPayButton balance={balance} currency={currency} defaultPhone={defaultPhone} invoiceId={invoiceId} invoiceNumber={invoiceNumber} />;
  }

  const momoNumber = paySettings?.mobile_money_number;
  const bankReady = Boolean(paySettings?.bank_name && paySettings?.bank_account_number);

  return (
    <>
      <button className="momo-pay-button" onClick={() => setOpen(true)} type="button">
        <Smartphone aria-hidden="true" />Pay
      </button>
      {open ? (
        <div className="momo-pay-backdrop" role="presentation">
          <div aria-label={`Payment options for ${invoiceNumber}`} aria-modal="true" className="momo-pay-dialog" role="dialog">
            <div className="momo-pay-dialog__header">
              <div>
                <h3>Pay {invoiceNumber}</h3>
                <p>{balance.toLocaleString()} {currency} due</p>
              </div>
              <button aria-label="Close" className="momo-pay-dialog__close" onClick={() => setOpen(false)} type="button"><X aria-hidden="true" /></button>
            </div>
            <div className="momo-pay-dialog__body">
              <p>Complete payment using any option below and quote <strong>{invoiceNumber}</strong> as the reference.</p>
              {momoNumber ? (
                <div className="invoice-pay-option">
                  <span className="invoice-pay-option__icon"><Smartphone aria-hidden="true" /></span>
                  <div>
                    <h4>{paySettings?.mobile_money_provider || "Mobile money"}</h4>
                    {paySettings?.mobile_money_account_name ? <p>{paySettings.mobile_money_account_name}</p> : null}
                    <p className="invoice-pay-option__value"><strong>{momoNumber}</strong></p>
                    <a className="invoice-pay-option__call" href={`tel:${momoNumber.replace(/\s/g, "")}`}>Call to confirm payment</a>
                  </div>
                </div>
              ) : null}
              {bankReady ? (
                <div className="invoice-pay-option">
                  <span className="invoice-pay-option__icon"><Landmark aria-hidden="true" /></span>
                  <div>
                    <h4>{paySettings?.bank_name}</h4>
                    {paySettings?.bank_account_name ? <p>{paySettings.bank_account_name}</p> : null}
                    <p className="invoice-pay-option__value"><strong>{paySettings?.bank_account_number}</strong></p>
                  </div>
                </div>
              ) : null}
              {paySettings?.payment_instructions ? <p className="invoice-pay-note">{paySettings.payment_instructions}</p> : null}
              {!momoNumber && !bankReady ? (
                <p className="invoice-pay-note">Please contact the clinic for payment details, quoting invoice <strong>{invoiceNumber}</strong>.</p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
