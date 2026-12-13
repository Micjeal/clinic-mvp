import type { Tables } from "@clinic/database";
import Link from "next/link";
import { CalendarCheck } from "lucide-react";

import { DepartmentIcon } from "@/components/ui/department-icon";
import { safePublicCopy } from "@/lib/public-content";

const FALLBACK_DESCRIPTIONS: [RegExp, string][] = [
  [/general|medicine|physician|family practice/i, "Comprehensive primary care, routine check-ups, and chronic condition management."],
  [/pediatric|child|neo|infant/i, "Dedicated outpatient and preventive healthcare for infants, children, and adolescents."],
  [/women|gyne|maternal|obstet/i, "Maternal care, gynecological consultations, and reproductive wellness services."],
  [/dental|oral|teeth/i, "Preventive cleanings, restorative treatments, and oral health consultations."],
  [/physio|rehab/i, "Targeted rehabilitation, pain management, and mobility recovery programs."],
  [/cardio|heart/i, "Heart health screening, diagnostics, and ongoing cardiovascular care."],
  [/ortho/i, "Bone, joint, and sports injury assessment with guided treatment plans."],
];

const FALLBACK_BADGES: [RegExp, string][] = [
  [/general|medicine|physician|family practice|pediatric|child/i, "Primary Care"],
  [/women|gyne|maternal|obstet/i, "Women's Health"],
  [/dental|oral|teeth/i, "Dental Care"],
  [/physio|rehab/i, "Rehabilitation"],
];

function departmentDescription(name: string, description: string | null | undefined) {
  const safe = safePublicCopy(description, "");
  if (safe) return safe;
  return FALLBACK_DESCRIPTIONS.find(([pattern]) => pattern.test(name))?.[1]
    ?? "Specialist outpatient care, diagnosis, and treatment coordinated by our clinical team.";
}

function departmentBadge(name: string) {
  return FALLBACK_BADGES.find(([pattern]) => pattern.test(name))?.[1] ?? "Specialist Care";
}

export function DepartmentSection({ departments }: { departments: Tables<"departments">[] }) {
  const highlighted = departments.slice(0, 6);
  const pairMode = highlighted.length > 0 && highlighted.length <= 4;
  const showHelper = highlighted.length > 0 && highlighted.length < 6 && (!pairMode || highlighted.length % 2 === 1);
  const gridClass = pairMode ? "department-grid department-grid--pair" : "department-grid";
  return (
    <section className="section section--soft" aria-labelledby="departments-title">
      <div className="site-container">
        <div className="section-heading section-heading--row">
          <div><p className="eyebrow">Clinical departments</p><h2 id="departments-title">Find the right starting point for care.</h2></div>
          <Link className="btn btn--secondary" href="/departments">View all departments <span aria-hidden="true">→</span></Link>
        </div>
        {highlighted.length ? (
          <div className={gridClass}>
            {highlighted.map((department) => (
              <article className="department-card" key={department.id}>
                <Link className="department-card__hit" href={`/departments/${department.id}`}>
                  <span className="department-card__head">
                    <span className="icon-box"><DepartmentIcon name={department.name} /></span>
                    <span className="department-badge">{departmentBadge(department.name)}</span>
                  </span>
                  <h3>{department.name}</h3>
                  <p>{departmentDescription(department.name, department.description)}</p>
                  <span className="card-link department-card__cta">Explore department <span aria-hidden="true">→</span></span>
                </Link>
              </article>
            ))}
            {showHelper ? (
              <article className="department-card department-card--helper">
                <Link className="department-card__hit" href="/appointments">
                  <span className="department-card__head">
                    <span className="icon-box"><CalendarCheck aria-hidden="true" /></span>
                    <span className="department-badge">Guided Care</span>
                  </span>
                  <h3>Not sure where to start?</h3>
                  <p>Book a general consultation and our care team will guide you to the right specialist.</p>
                  <span className="card-link department-card__cta">Book a consultation <span aria-hidden="true">→</span></span>
                </Link>
              </article>
            ) : null}
          </div>
        ) : <div className="empty-state">Public department information is currently being configured.</div>}
      </div>
    </section>
  );
}
