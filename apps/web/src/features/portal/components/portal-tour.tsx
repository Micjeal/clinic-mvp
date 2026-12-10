"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Bell, CalendarPlus, FileText, LayoutDashboard, Smartphone, UserRound, Wallet, X } from "lucide-react";

const TOUR_FLAG = "portal-tour-seen";
const TOUR_PWA_FLAG = "portal-tour-pwa-seen";
export const TOUR_OPEN_EVENT = "portal-tour:open";

function isStandalone(){
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

const SLIDES = [
  {
    icon: LayoutDashboard,
    title: "Welcome to your patient portal",
    body: "This is your secure hub for everything about your care — appointments, bills, test results and visit summaries, all in one place.",
  },
  {
    icon: CalendarPlus,
    title: "Book and track appointments",
    body: "Request appointments from the Appointments page, pick a service and preferred time, then follow the status here as the clinic confirms it.",
  },
  {
    icon: Wallet,
    title: "Pay your bills",
    body: "Finished visits appear under Billing & Results as invoices. Pay by mobile money or bank transfer using the details shown, then the clinic records your payment.",
  },
  {
    icon: FileText,
    title: "See your results",
    body: "Lab and imaging results are released to you here once the clinic approves them. Visit summaries keep a readable record of each consultation.",
  },
  {
    icon: UserRound,
    title: "Keep your profile accurate",
    body: "Check My Profile for your contact details, emergency contacts and medical information. Correct details help the clinic reach you and treat you safely.",
  },
  {
    icon: Smartphone,
    title: "Get notified anywhere",
    body: "Tap the bell to read alerts, or Enable alerts to install the app and receive lock-screen notifications for invoices, results and appointments.",
  },
] as const;

export function PortalTour() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);

  const close = (seen = true) => {
    if (seen) {
      try {
        window.localStorage.setItem(TOUR_FLAG, "1");
        if (isStandalone()) window.localStorage.setItem(TOUR_PWA_FLAG, "1");
      } catch { /* private mode */ }
    }
    setOpen(false);
  };

  useEffect(() => {
    let seen = true;
    let pwaSeen = true;
    try {
      seen = Boolean(window.localStorage.getItem(TOUR_FLAG));
      pwaSeen = Boolean(window.localStorage.getItem(TOUR_PWA_FLAG));
    } catch { /* treat as seen-safe */ }
    const standalone = isStandalone();
    if (!seen || (standalone && !pwaSeen)) {
      const timer = window.setTimeout(() => setOpen(true), 600);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const onOpen = () => { setIndex(0); setOpen(true); };
    window.addEventListener(TOUR_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(TOUR_OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    dialogRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const slide = SLIDES[index];
  const Icon = slide.icon;
  const isLast = index === SLIDES.length - 1;

  return (
    <div className="portal-tour-backdrop" role="presentation">
      <div aria-label="Portal tour" aria-modal="true" className="portal-tour" ref={dialogRef} role="dialog" tabIndex={-1}>
        <div className="portal-tour__header">
          <img alt="Clinic logo" className="portal-tour__logo" src="/icons/hospica-logo.jpeg" />
          <button aria-label="Skip tour" className="portal-tour__close" onClick={() => close()} type="button"><X aria-hidden="true" /></button>
        </div>
        <div className="portal-tour__body">
          <span className="portal-tour__icon"><Icon aria-hidden="true" /></span>
          <p className="portal-tour__step">Step {index + 1} of {SLIDES.length}</p>
          <h2>{slide.title}</h2>
          <p>{slide.body}</p>
        </div>
        <div className="portal-tour__footer">
          <div aria-hidden="true" className="portal-tour__dots">
            {SLIDES.map((_, dot) => <i className={dot === index ? "is-active" : ""} key={dot} />)}
          </div>
          <div className="portal-tour__nav">
            {index > 0 ? <button className="portal-tour__button portal-tour__button--ghost" onClick={() => setIndex((value) => value - 1)} type="button"><ArrowLeft aria-hidden="true" />Back</button> : null}
            {isLast ? (
              <button className="portal-tour__button portal-tour__button--primary" onClick={() => { close(); router.push("/portal"); }} type="button">Get started<ArrowRight aria-hidden="true" /></button>
            ) : (
              <button className="portal-tour__button portal-tour__button--primary" onClick={() => setIndex((value) => value + 1)} type="button">Next<ArrowRight aria-hidden="true" /></button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PortalTourReplayButton({ className = "" }: { className?: string }) {
  return (
    <button
      className={className || "portal-tour-replay"}
      onClick={() => {
        try { window.localStorage.removeItem(TOUR_FLAG); } catch { /* ignore */ }
        window.dispatchEvent(new Event(TOUR_OPEN_EVENT));
      }}
      type="button"
    >
      <Bell aria-hidden="true" />How the portal works
    </button>
  );
}
