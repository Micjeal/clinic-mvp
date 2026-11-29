import Link from "next/link";
import { Search } from "lucide-react";
import { getPublicFacilities } from "@/server/services/facility.service";
import { getPublicDepartments } from "@/server/services/department.service";
import { getPublicServices } from "@/server/services/service.service";
import { listPublicClinicians } from "@/server/services/public-clinician.service";

export const metadata = { title: "Search" };

const faqEntries = [
  { title: "How do I request an appointment?", href: "/#faq", text: "Choose a facility, department and optional service, then provide your preferred date and time." },
  { title: "Is my requested time automatically confirmed?", href: "/#faq", text: "No. Clinic staff review appointment requests before confirming." },
  { title: "Can I cancel an appointment?", href: "/#faq", text: "Eligible appointment requests can be cancelled from the patient portal." },
  { title: "Where can I view my appointment status?", href: "/#faq", text: "Sign in to the patient portal and open Appointments." },
];

function matches(query: string, ...values: unknown[]) { return values.join(" ").toLowerCase().includes(query.toLowerCase()); }

export default async function PublicSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const query = (await searchParams).q?.trim().slice(0, 100) ?? "";
  const [facilities, departments, services, clinicians] = await Promise.all([getPublicFacilities(), getPublicDepartments(), getPublicServices(), listPublicClinicians()]);
  const results = query ? [
    ...facilities.filter((row) => matches(query, row.name, row.city, row.district)).map((row) => ({ title: row.name, detail: [row.city, row.district].filter(Boolean).join(", ") || "Care location", href: `/facilities` })),
    ...departments.filter((row) => matches(query, row.name, row.description)).map((row) => ({ title: row.name, detail: row.description || "Department", href: "/departments" })),
    ...services.filter((row) => matches(query, row.name, row.description)).map((row) => ({ title: row.name, detail: row.description || "Clinic service", href: "/services" })),
    ...clinicians.filter((row) => matches(query, row.displayName, row.professionalTitle, row.departments.map((item) => item.name).join(" "))).map((row) => ({ title: row.displayName, detail: [row.professionalTitle, row.departments.map((item) => item.name).join(", ")].filter(Boolean).join(" · "), href: `/doctors/${row.slug}` })),
    ...faqEntries.filter((row) => matches(query, row.title, row.text)).map((row) => ({ title: row.title, detail: row.text, href: row.href })),
  ] : [];
  return <main className="site-container public-search-page"><header className="section-heading"><p className="eyebrow">Website search</p><h1>Find clinic information</h1><p>Search doctors, facilities, departments, services and common questions.</p></header><form action="/search" className="public-search-form" role="search"><Search aria-hidden="true" /><label className="sr-only" htmlFor="site-search">Search clinic information</label><input autoFocus id="site-search" maxLength={100} name="q" placeholder="Try a doctor, service or question" type="search" defaultValue={query} /><button className="btn" type="submit">Search</button></form>{query ? <section aria-live="polite" className="public-search-results"><h2>{results.length} result{results.length === 1 ? "" : "s"} for “{query}”</h2>{results.length ? results.map((result, index) => <Link href={result.href} key={`${result.title}-${index}`}><strong>{result.title}</strong><span>{result.detail}</span></Link>) : <p>No matching public information was found. Try a shorter or different search.</p>}</section> : null}</main>;
}
