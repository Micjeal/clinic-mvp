"use client";

import { ChevronDown, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

const groups = [
  { label: "About", links: [
    { label: "About us", href: "/about", description: "Our approach to patient care" },
    { label: "Our facilities", href: "/facilities", description: "Find a care location" },
  ] },
  { label: "Care & services", links: [
    { label: "Departments", href: "/departments", description: "Explore clinical departments" },
    { label: "Services", href: "/services", description: "Browse available services" },
  ] },
  { label: "Patients & visitors", links: [
    { label: "Book an appointment", href: "/appointments", description: "Submit an appointment request" },
    { label: "Patient portal", href: "/portal", description: "Track and manage requests" },
    { label: "Frequently asked questions", href: "/#faq", description: "Understand how requests work" },
  ] },
] as const;

function isRouteActive(pathname: string, href: string) {
  if (href === "/") return pathname === href;
  if (href.startsWith("/#")) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

const HOVER_CLOSE_DELAY = 120;

export function DesktopNavigation() {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setDropdownOpen = (details: HTMLDetailsElement | null, open: boolean) => {
    document.querySelectorAll<HTMLDetailsElement>(".nav-dropdown[open]").forEach((el) => {
      if (el !== details) el.open = false;
    });
    if (details) details.open = open;
  };

  const closeAll = () => {
    navRef.current?.querySelectorAll<HTMLDetailsElement>(".nav-dropdown[open]").forEach((el) => { el.open = false; });
  };

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) closeAll();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeAll();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const handleMouseEnter = (event: React.MouseEvent<HTMLElement>) => {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    const details = event.currentTarget as HTMLDetailsElement;
    if (window.matchMedia("(hover: hover)").matches) setDropdownOpen(details, true);
  };

  const handleMouseLeave = (event: React.MouseEvent<HTMLElement>) => {
    const details = event.currentTarget as HTMLDetailsElement;
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => { details.open = false; }, HOVER_CLOSE_DELAY);
  };

  return (
    <nav className="desktop-nav" aria-label="Primary navigation" ref={navRef}>
      <Link className={isRouteActive(pathname, "/") ? "nav-link is-active" : "nav-link"} href="/">Home</Link>
      <Link className={isRouteActive(pathname, "/doctors") ? "nav-link is-active" : "nav-link"} href="/doctors">Our doctors</Link>
      {groups.map((group) => {
        const active = group.links.some((link) => isRouteActive(pathname, link.href));
        return (
          <details className="nav-dropdown" key={group.label}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}>
            <summary className={active ? "nav-link is-active" : "nav-link"}>
              {group.label}<ChevronDown aria-hidden="true" />
            </summary>
            <div className="nav-dropdown__panel">
              {group.links.map((link) => (
                <Link className={isRouteActive(pathname, link.href) ? "is-active" : ""} href={link.href} key={link.label}>
                  <strong>{link.label}</strong><span>{link.description}</span>
                </Link>
              ))}
              <Link className="nav-dropdown__footer" href="/appointments">Need help choosing? Book a visit <span aria-hidden="true">→</span></Link>
            </div>
          </details>
        );
      })}
      <Link className={isRouteActive(pathname, "/contact") ? "nav-link is-active" : "nav-link"} href="/contact">Contact</Link>
      <Link aria-label="Search clinic information" className="nav-link desktop-nav__search" href="/search"><Search aria-hidden="true" /><span>Search</span></Link>
    </nav>
  );
}
