"use client";

import { Wrench,
  ArrowUpRight,
  BriefcaseMedical,
  BedDouble,
  Building,
  Building2,
  CalendarDays,
  Check,
  Users,
  ClipboardCheck,
  ChartColumn,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  Globe2,
  Hospital,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Stethoscope,
  FlaskConical,
  Package,
  Pill,
  Plus,
  ScanLine,
  ShoppingCart,
  ShieldCheck,
  Wallet,
  X,
  Ambulance,
  Droplets,
  Receipt,
  Bot,
  Send } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { staffSignOutAction } from "@/server/actions/staff-auth.actions";
import { staffAssistantAction, type AssistantLink } from "@/server/actions/staff-assistant.actions";
import type { ClinicWorkItem, ClinicWorkSummary } from "@/server/services/clinic-work.service";

type Context = { name: string; role: string; organization: string; permissions?: string[]; brandColor?: string; dateFormat?: string; timeFormat?: string; locale?: string; timezone?: string };

function formatTopbarDate(date: Date, dateFormat: string, timeFormat: string, locale: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat(locale, {
    timeZone,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: timeFormat === "12h",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const dayText = new Intl.DateTimeFormat(locale, { month: "short", timeZone }).format(date);
  const dateText = dateFormat === "yyyy-mm-dd" ? `${get("year")}-${get("month")}-${get("day")}`
    : dateFormat === "dd/mm/yyyy" ? `${get("day")}/${get("month")}/${get("year")}`
    : dateFormat === "mm/dd/yyyy" ? `${get("month")}/${get("day")}/${get("year")}`
    : `${Number(get("day"))} ${dayText} ${get("year")}`;
  const meridiem = timeFormat === "12h" ? ` ${get("dayPeriod")}` : "";
  return `${dateText} · ${get("hour")}:${get("minute")}${meridiem}`;
}

const navigation = [
  { href: "/staff", label: "Dashboard", icon: LayoutDashboard, group: "Overview" },
  { href: "/staff/summary", label: "Summary", icon: ChartColumn, group: "Overview" },
  { href: "/staff/clinic-work", label: "Clinic work", icon: ClipboardCheck, group: "Overview" },
  { href: "/staff/reception", label: "Reception", icon: ClipboardCheck, permission: "reception.checkin", group: "Daily operations" },
  { href: "/staff/queue", label: "Queue", icon: ClipboardList, permission: "queue.read", group: "Daily operations" },
  { href: "/staff/triage", label: "Triage", icon: Stethoscope, permission: "triage.write", group: "Daily operations" },
  { href: "/staff/billing", label: "Billing", icon: Wallet, permission: "billing.read", group: "Finance" },
  { href: "/staff/expenses", label: "Expenses", icon: Receipt, permission: "expenses.read", group: "Finance" },
  { href: "/staff/insurance", label: "Insurance", icon: ShieldCheck, permission: "insurance.read", group: "Finance" },
  { href: "/staff/lab", label: "Laboratory", icon: FlaskConical, permission: "lab.read", group: "Clinical" },
  { href: "/staff/radiology", label: "Radiology", icon: ScanLine, permission: "radiology.read", group: "Clinical" },
  { href: "/staff/pharmacy", label: "Pharmacy", icon: Pill, permission: "prescription.read", group: "Clinical" },
  { href: "/staff/inventory", label: "Inventory", icon: Package, permission: "inventory.read", group: "Operations" },
  { href: "/staff/wards", label: "Wards", icon: BedDouble, permission: "ward.read", group: "Inpatient" },
  { href: "/staff/patients", label: "Patients", icon: Users, permission: "patient.read", group: "Records" },
  { href: "/staff/hr", label: "Staff scheduling", icon: CalendarDays, permission: "hr.read", group: "People" },
  { href: "/staff/theatre", label: "Theatre", icon: Stethoscope, permission: "theatre.read", group: "Clinical" },
  { href: "/staff/bloodbank", label: "Blood bank", icon: Droplets, permission: "bloodbank.read", group: "Clinical" },
  { href: "/staff/mortuary", label: "Mortuary", icon: ClipboardList, permission: "mortuary.read", group: "Operations" },
  { href: "/staff/equipment", label: "Equipment", icon: Wrench, permission: "equipment.read", group: "Operations" },
  { href: "/staff/transport", label: "Transport", icon: Ambulance, permission: "transport.read", group: "Operations" },
  { href: "/staff/procurement", label: "Procurement", icon: ShoppingCart, permission: "procurement.read", group: "Operations" },
  { href: "/staff/reports", label: "Reports", icon: ChartColumn, permission: "reports.read", group: "Management" },
  { href: "/staff/appointments", label: "Appointments", icon: CalendarDays, permission: "appointment.read", group: "Daily operations" },
  { href: "/staff/users", label: "Staff", icon: Building2, permission: "staff.manage", group: "Administration" },
  { href: "/staff/facilities", label: "Facilities", icon: Hospital, permission: "facility.manage", group: "Administration" },
  { href: "/staff/departments", label: "Departments", icon: Building, permission: "department.manage", group: "Administration" },
  { href: "/staff/services", label: "Services", icon: BriefcaseMedical, permission: "service.manage", group: "Administration" },
  { href: "/staff/settings", label: "Settings", icon: Settings, permission: "settings.manage", group: "Administration" },
];

function initialsFromName(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function Navigation({ close, permissions = [], workSummary = [] }: { close?: () => void; permissions?: string[]; workSummary?: ClinicWorkSummary }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const [pill, setPill] = useState({ top: 0, height: 0, visible: false });
  const items = navigation.filter((item) => !item.permission || permissions.includes(item.permission));
  useLayoutEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active) { setPill((current) => ({ ...current, visible: false })); return; }
    const update = () => {
      const navBox = nav.getBoundingClientRect();
      const activeBox = active.getBoundingClientRect();
      setPill({ top: activeBox.top - navBox.top, height: activeBox.height, visible: true });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    observer.observe(active);
    return () => observer.disconnect();
  }, [pathname, permissions.length]);
  return (
    <nav aria-label="Staff navigation" className="staff-nav" ref={navRef}>
      <span aria-hidden="true" className="staff-nav__pill" style={{ height: pill.height, transform: `translateY(${pill.top}px)`, opacity: pill.visible ? 1 : 0 }} />
      {items.map((item, index) => {
        const Icon = item.icon;
        const active = item.href === "/staff" ? pathname === item.href : pathname.startsWith(item.href);
        const showGroup = index === 0 || items[index - 1].group !== item.group;
        const work = workSummary.find((entry) => entry.href === item.href);
        return (
          <div className="staff-nav__group" key={item.href}>
            {showGroup ? <p className="staff-nav-label staff-nav-label--group">{item.group}</p> : null}
            <Link
              aria-current={active ? "page" : undefined}
              className={active ? "is-active" : ""}
              href={item.href}
              onClick={close}
              title={item.label}
            >
              <Icon aria-hidden="true" />
              <span>{item.label}</span>
              {item.href === "/staff/summary" && workSummary.length ? <span className="staff-nav__badge staff-nav__badge--all" aria-label={`${workSummary.reduce((sum, entry) => sum + entry.count, 0)} clinic issues`}>{workSummary.reduce((sum, entry) => sum + entry.count, 0)}</span> : null}
              {work && work.count > 0 ? <span className={`staff-nav__badge staff-nav__badge--${work.tone}`} aria-label={`${work.count} pending`}>{work.count}</span> : null}
            </Link>
          </div>
        );
      })}
    </nav>
  );
}

function SignOut() {
  return (
    <form action={staffSignOutAction}>
      <button className="staff-signout" type="submit">
        <LogOut aria-hidden="true" />
        <span>Sign out</span>
      </button>
    </form>
  );
}

function AccountSection({ context }: { context: Context }) {
  const initials = initialsFromName(context.name);
  return (
    <section aria-label="Signed-in account" className="staff-sidebar-account">
      <p className="staff-nav-label staff-nav-label--account">Account</p>
      <div className="staff-sidebar-profile" title={`${context.name} (${context.role})`}>
        <span aria-hidden="true" className="staff-sidebar-avatar">
          {initials}
        </span>
        <span className="staff-sidebar-profile__text">
          <strong>{context.name}</strong>
          <small>{context.role}</small>
        </span>
      </div>
    </section>
  );
}

type CustomWorkItem = { id: string; title: string; note: string; createdAt: string };
type ChatMessage = { role: "user" | "assistant"; text: string; links?: AssistantLink[] };

const moduleLabels: Record<string, string> = {
  appointments: "Appointments", queue: "Queue", triage: "Triage", billing: "Billing",
  expenses: "Expenses", insurance: "Insurance", lab: "Laboratory", lab_orders: "Laboratory",
  radiology: "Radiology", pharmacy: "Pharmacy", patients: "Patients", wards: "Wards",
};

function moduleTag(href: string) {
  const segment = href.split("/").filter(Boolean)[1] ?? "clinic";
  return moduleLabels[segment] ?? segment.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
}

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}

function ActiveWorkPanel({ open, onClose, onToggle, workItems, permissions }: {
  open: boolean;
  onClose: () => void;
  onToggle: () => void;
  workItems: ClinicWorkItem[];
  permissions: string[];
}) {
  const [customItems, setCustomItems] = useState<CustomWorkItem[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Hydrate client-only workspace data from localStorage after mount.
    /* eslint-disable react-hooks/set-state-in-effect */
    setCustomItems(readStored<CustomWorkItem[]>("ccare-aw-custom", []));
    setDismissed(readStored<string[]>("ccare-aw-dismissed", []));
    setMessages(readStored<ChatMessage[]>("ccare-aw-chat", []));
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem("ccare-aw-chat", JSON.stringify(messages.slice(-30)));
  }, [messages, hydrated]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages, chatBusy]);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem("ccare-aw-custom", JSON.stringify(customItems));
  }, [customItems, hydrated]);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem("ccare-aw-dismissed", JSON.stringify(dismissed));
  }, [dismissed, hydrated]);

  const visibleItems = [
    ...customItems.map((item) => ({ kind: "custom" as const, item })),
    ...workItems.filter((item) => !dismissed.includes(item.id)).slice(0, 7).map((item) => ({ kind: "work" as const, item })),
  ];
  const activeCount = visibleItems.length;
  const links = navigation
    .filter((item) => item.href !== "/staff" && (!item.permission || permissions.includes(item.permission)))
    .map((item) => ({ href: item.href, label: item.label }));

  const addCustom = () => {
    const title = window.prompt("What are you working on?");
    if (!title?.trim()) return;
    setCustomItems((current) => [{ id: `custom-${Date.now()}`, title: title.trim(), note: "Personal task", createdAt: new Date().toISOString() }, ...current].slice(0, 10));
  };

  const dismiss = (id: string, isCustom: boolean) => {
    if (isCustom) setCustomItems((current) => current.filter((item) => item.id !== id));
    else setDismissed((current) => [...current, id]);
  };

  const sendChat = async () => {
    const text = chatInput.trim();
    if (!text || chatBusy) return;
    setChatInput("");
    setMessages((current) => [...current, { role: "user", text }]);
    setChatBusy(true);
    try {
      const reply = await staffAssistantAction(text);
      setMessages((current) => [...current, { role: "assistant", text: reply.reply, links: reply.links }]);
    } catch {
      setMessages((current) => [...current, { role: "assistant", text: "Sorry, I couldn't answer that right now. Try rephrasing or open Clinic work for your task list." }]);
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <>
      <button
        aria-expanded={open}
        aria-label={open ? "Hide active work panel" : `Show active work panel, ${activeCount} items`}
        className="staff-aw-rail"
        onClick={onToggle}
        title="Active work (Alt + W)"
        type="button"
      >
        <span className="staff-aw-rail__label">Active work</span>
        {activeCount > 0 ? <span className="staff-aw-rail__count">{activeCount}</span> : null}
        <kbd className="staff-aw-rail__key">Alt W</kbd>
      </button>
      <aside aria-hidden={!open} aria-label="Active work and fast links" className={`staff-aw-panel${open ? " is-open" : ""}`}>
        <header className="staff-aw__header">
          <div>
            <p className="staff-aw__eyebrow">Active work</p>
            <h2>{activeCount} item{activeCount === 1 ? "" : "s"}</h2>
          </div>
          <div className="staff-aw__header-actions">
            <button aria-label="Add active work item" className="staff-aw__add" onClick={addCustom} title="Log active work" type="button"><Plus aria-hidden="true" /></button>
            <button aria-label="Hide active work panel" className="staff-aw__close" onClick={onClose} type="button"><X aria-hidden="true" /></button>
          </div>
        </header>
        <div className="staff-aw__body">
          <section aria-label="Being worked on">
            <p className="staff-aw__section">Being worked on</p>
            {visibleItems.length === 0 ? (
              <p className="staff-aw__empty">Nothing active right now. Items you pick up from clinic work or the + button will appear here.</p>
            ) : (
              <ul className="staff-aw__list">
                {visibleItems.map((entry) => entry.kind === "custom" ? (
                  <li className="staff-aw__item staff-aw__item--custom" key={entry.item.id}>
                    <span className="staff-aw__dot staff-aw__dot--teal is-pulsing" aria-hidden="true" />
                    <span className="staff-aw__item-body">
                      <strong>{entry.item.title}</strong>
                      <small>{entry.item.note} · Custom</small>
                    </span>
                    <button aria-label={`Complete ${entry.item.title}`} className="staff-aw__done" onClick={() => dismiss(entry.item.id, true)} title="Mark complete" type="button"><Check aria-hidden="true" /></button>
                  </li>
                ) : (
                  <li className="staff-aw__item" key={entry.item.id}>
                    <span className={`staff-aw__dot staff-aw__dot--${entry.item.tone === "critical" ? "rose" : entry.item.tone === "warning" ? "amber" : "teal"}`} aria-hidden="true" />
                    <span className="staff-aw__item-body">
                      <strong>{entry.item.title}</strong>
                      <small>{entry.item.patient} · {entry.item.detail}</small>
                      <span className="staff-aw__meta"><em>{moduleTag(entry.item.href)}</em>{entry.item.action}</span>
                    </span>
                    <Link className="staff-aw__open" href={entry.item.href} onClick={onClose} title={entry.item.action}>Open <ArrowUpRight aria-hidden="true" /></Link>
                    <button aria-label={`Complete ${entry.item.title}`} className="staff-aw__done" onClick={() => dismiss(entry.item.id, false)} title="Mark complete" type="button"><Check aria-hidden="true" /></button>
                  </li>
                ))}
              </ul>
            )}
            {workItems.length > 7 ? <Link className="staff-aw__more" href="/staff/clinic-work" onClick={onClose}>View all clinic work <ArrowUpRight aria-hidden="true" /></Link> : null}
          </section>
          <section aria-label="Fast links">
            <p className="staff-aw__section">Fast links</p>
            <div className="staff-aw__links">
              {links.map((link) => <Link href={link.href} key={link.href} onClick={onClose}>{link.label}</Link>)}
            </div>
          </section>
          <section aria-label="Assistant" className="staff-aw__chat-section">
            <p className="staff-aw__section"><Bot aria-hidden="true" />Assistant</p>
            <div className="staff-aw__chat">
              {messages.length === 0 ? (
                <p className="staff-aw__chat-empty">Ask how to do something — e.g. &quot;how do I release a lab result&quot; or &quot;where do I record a payment&quot;.</p>
              ) : messages.map((message, index) => (
                <div className={`staff-aw__msg staff-aw__msg--${message.role}`} key={index}>
                  <p>{message.text}</p>
                  {message.links?.length ? (
                    <span className="staff-aw__msg-links">
                      {message.links.filter((link) => !link.permission || permissions.includes(link.permission)).map((link) => (
                        <Link href={link.href} key={link.href} onClick={onClose}>{link.label} <ArrowUpRight aria-hidden="true" /></Link>
                      ))}
                    </span>
                  ) : null}
                </div>
              ))}
              {chatBusy ? <div className="staff-aw__msg staff-aw__msg--assistant staff-aw__msg--busy"><p>Thinking…</p></div> : null}
              <div ref={chatEndRef} />
            </div>
            <form className="staff-aw__chat-form" onSubmit={(event) => { event.preventDefault(); void sendChat(); }}>
              <input
                aria-label="Ask the assistant"
                onChange={(event) => setChatInput(event.target.value)}
                placeholder="Ask how to do something…"
                type="text"
                value={chatInput}
              />
              <button aria-label="Send message" disabled={chatBusy || !chatInput.trim()} type="submit"><Send aria-hidden="true" /></button>
            </form>
          </section>
        </div>
        <footer className="staff-aw__footer"><kbd>Alt + W</kbd> toggle panel</footer>
      </aside>
    </>
  );
}

const WORK_OPEN_STORAGE_KEY = "ccare-aw-open";
const WORK_OPEN_EVENT = "ccare-aw-open-change";

function readWorkOpenPreference(): boolean {
  try {
    const stored = window.localStorage.getItem(WORK_OPEN_STORAGE_KEY);
    if (stored === "0" || stored === "1") return stored === "1";
  } catch { /* ignore */ }
  // Only auto-open where the panel docks beside content; on narrower screens
  // it is an overlay drawer and starts closed so it never covers actions.
  return window.matchMedia("(min-width: 1500px)").matches;
}

function getWorkOpenServerSnapshot(): boolean {
  return false;
}

function subscribeWorkOpen(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(WORK_OPEN_EVENT, onChange);
  const media = window.matchMedia("(min-width: 1500px)");
  media.addEventListener("change", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(WORK_OPEN_EVENT, onChange);
    media.removeEventListener("change", onChange);
  };
}

export function StaffShell({ children, context, workItems = [], workSummary = [] }: { children: React.ReactNode; context: Context; workItems?: ClinicWorkItem[]; workSummary?: ClinicWorkSummary }) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const workOpen = useSyncExternalStore(subscribeWorkOpen, readWorkOpenPreference, getWorkOpenServerSnapshot);
  const setWorkOpen = (next: boolean) => {
    try { window.localStorage.setItem(WORK_OPEN_STORAGE_KEY, next ? "1" : "0"); } catch { /* ignore */ }
    window.dispatchEvent(new Event(WORK_OPEN_EVENT));
  };
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  const closeDrawer = () => {
    setOpen(false);
    requestAnimationFrame(() => menuButtonRef.current?.focus());
  };

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpen(false);
    setAccountOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDrawer();
        return;
      }
      if (event.key !== "Tab") return;
      const drawer = drawerRef.current;
      if (!drawer) return;
      const items = Array.from(
        drawer.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
      ).filter((el) => el.getClientRects().length > 0);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = active ? drawer.contains(active) : false;
      if (event.shiftKey) {
        if (!inside || active === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!inside || active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  const toggleWorkPanel = () => setWorkOpen(!workOpen);

  useEffect(() => {
    if (!workOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setWorkOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [workOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = typeof event.key === "string" ? event.key.toLowerCase() : "";
      if (key !== "w" || !event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) return;
      event.preventDefault();
      toggleWorkPanel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    if (!accountOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) setAccountOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountOpen(false);
        accountTriggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

  const initials = initialsFromName(context.name);
  const pageMatch = navigation
    .filter((item) => item.href === "/staff" ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
  const pageName = pageMatch?.label ?? "Dashboard";

  return (
    <div
      className={`staff-surface staff-shell${collapsed ? " is-collapsed" : ""}${workOpen ? " is-work-open" : ""}`}
      style={context.brandColor ? ({ "--brand-accent": context.brandColor } as React.CSSProperties) : undefined}
    >
      <aside className="staff-sidebar" data-collapsed={collapsed}>
        <div className="staff-brand-row">
          <Link aria-label={`${context.organization} staff dashboard`} className="staff-brand" href="/staff">
            <span>
              <Building2 aria-hidden="true" />
            </span>
            <span>
              <strong>{context.organization}</strong>
              <small>Staff portal</small>
            </span>
          </Link>
          <button
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="staff-collapse-button"
            onClick={() => setCollapsed((value) => !value)}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            type="button"
          >
            <span aria-hidden="true" className="staff-collapse-icons">
              <span className={`staff-collapse-icon${collapsed ? " is-hidden" : ""}`}><ChevronLeft /></span>
              <span className={`staff-collapse-icon${collapsed ? " is-visible" : " is-hidden"}`}><ChevronRight /></span>
            </span>
          </button>
        </div>
        <div className="staff-sidebar-scroll">
          <Navigation permissions={context.permissions} workSummary={workSummary} />
        </div>
        <div className="staff-sidebar-bottom">
          <AccountSection context={context} />
          <div className="staff-sidebar__footer">
            <Link href="/">
              <Globe2 aria-hidden="true" />
              <span>Return to website</span>
            </Link>
            <SignOut />
          </div>
        </div>
      </aside>
      <div className="staff-workspace">
        <header className="staff-topbar" style={{ backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)" }}>
          <button
            aria-controls="staff-mobile-drawer"
            aria-expanded={open}
            aria-label="Open staff navigation"
            className="staff-menu-button"
            onClick={() => setOpen(true)}
            ref={menuButtonRef}
            type="button"
          >
            <Menu aria-hidden="true" />
          </button>
          <div className="staff-topbar__page">
            <span>Staff portal</span>
            <strong>{pageName}</strong>
          </div>
          <div className="staff-topbar__context" ref={accountRef}>
            <span className="staff-date" suppressHydrationWarning><CalendarDays aria-hidden="true" />{formatTopbarDate(new Date(), context.dateFormat ?? "d mmm yyyy", context.timeFormat ?? "24h", context.locale ?? "en-UG", context.timezone ?? "Africa/Kampala")}</span>
            <button
              aria-expanded={accountOpen}
              className="staff-account-trigger"
              onClick={() => setAccountOpen((value) => !value)}
              ref={accountTriggerRef}
              type="button"
            >
              <span aria-hidden="true" className="staff-account-avatar">
                {initials}
              </span>
              <span>
                <strong>{context.name}</strong>
                <small>{context.role}</small>
              </span>
            </button>
            {accountOpen ? (
              <div className="staff-account-menu">
                <strong>{context.name}</strong>
                <span>{context.role}</span>
                <span>{context.organization}</span>
                <Link href="/staff">Dashboard</Link>
                <Link href="/">Hospital website</Link>
                <SignOut />
              </div>
            ) : null}
          </div>
        </header>
        <div className="staff-content">{children}</div>
      </div>
      <button
        aria-label="Close active work panel"
        className="staff-aw-backdrop"
        onClick={() => setWorkOpen(false)}
        tabIndex={workOpen ? 0 : -1}
        type="button"
      />
      <ActiveWorkPanel
        onClose={() => setWorkOpen(false)}
        onToggle={toggleWorkPanel}
        open={workOpen}
        permissions={context.permissions ?? []}
        workItems={workItems}
      />
      <div className={`staff-drawer-layer${open ? " is-open" : ""}`}>
        <button
          aria-label="Close staff navigation"
          className="staff-drawer-backdrop"
          onClick={closeDrawer}
          tabIndex={open ? 0 : -1}
          type="button"
        />
        <aside
          aria-hidden={!open}
          aria-label="Mobile staff navigation"
          aria-modal={open ? true : undefined}
          className="staff-drawer"
          id="staff-mobile-drawer"
          inert={!open}
          ref={drawerRef}
          role="dialog"
        >
          <div className="staff-drawer__heading">
            <strong>Staff portal</strong>
            <button aria-label="Close staff navigation" onClick={closeDrawer} ref={closeButtonRef} type="button">
              <X aria-hidden="true" />
            </button>
          </div>
          <div className="staff-sidebar-scroll">
            <Navigation close={closeDrawer} permissions={context.permissions} workSummary={workSummary} />
          </div>
          <div className="staff-sidebar-bottom">
            <AccountSection context={context} />
            <div className="staff-sidebar__footer">
              <Link href="/" onClick={closeDrawer}>
                <Globe2 aria-hidden="true" />
                <span>Return to website</span>
              </Link>
              <SignOut />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
