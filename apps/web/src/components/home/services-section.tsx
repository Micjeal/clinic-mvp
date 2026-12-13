import type { Tables } from "@clinic/database";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { safePublicCopy } from "@/lib/public-content";

const FALLBACK_SERVICE_DESCRIPTIONS: [RegExp, string][] = [
  [/dental|oral|teeth|orthodont/i, "Comprehensive oral exam, digital diagnostics, and personalized dental treatment planning."],
  [/general|consultation|check.?up|primary/i, "Thorough primary medical evaluation, vitals assessment, and tailored care guidance."],
  [/follow.?up|review|revisit/i, "Progress review, lab result discussion, and ongoing treatment plan adjustments."],
  [/pediatric|child|infant|well baby/i, "Gentle child-focused health assessments, growth tracking, and parent guidance."],
  [/antenatal|maternal|women|gyne|obstet/i, "Maternal health monitoring, prenatal consultations, and wellness support."],
  [/physio|rehab/i, "Targeted rehabilitation, pain management, and mobility recovery programs."],
  [/lab|test|investigation|diagnostic|blood/i, "Sample collection and laboratory diagnostics processed by our certified team."],
  [/imaging|x.?ray|ultrasound|scan|radiolog/i, "Diagnostic imaging coordinated with specialist review and reporting."],
  [/vaccin|immuni/i, "Vaccination and immunization services following national health guidelines."],
  [/minor|procedure|suture|wound|injury/i, "Minor procedure care with sterile technique and post-care guidance."],
];

function serviceDescription(name: string, description: string | null | undefined) {
  const safe = safePublicCopy(description, "");
  if (safe) return safe;
  return FALLBACK_SERVICE_DESCRIPTIONS.find(([pattern]) => pattern.test(name))?.[1]
    ?? "Professional care coordinated by our clinical team — request an appointment to confirm availability.";
}

export function ServicesSection({ services, departments }: { services: Tables<"services">[]; departments: Tables<"departments">[] }) {
  const departmentNames = new Map(departments.map((department) => [department.id, department.name]));
  const highlighted = services.slice(0, 6);
  return (
    <section className="section" aria-labelledby="services-title">
      <div className="site-container">
        <div className="section-heading section-heading--row">
          <div><p className="eyebrow">Care services</p><h2 id="services-title">Services designed around the next step you need.</h2></div>
          <Link className="text-link" href="/services">View all services <span aria-hidden="true">→</span></Link>
        </div>
        {highlighted.length ? (
          <div className="service-grid">
            {highlighted.map((service) => (
              <article className="service-card" key={service.id}>
                <Link className="service-card__hit" href={`/appointments?service=${service.id}`}>
                  <span className="service-card__head">
                    {service.department_id ? <span className="service-card__meta">{departmentNames.get(service.department_id) || "Clinical service"}</span> : <span className="service-card__meta">Clinical service</span>}
                    <span className="service-card__badge">Appointment</span>
                  </span>
                  <div className="service-card__body">
                    <h3>{service.name}</h3>
                    <p>{serviceDescription(service.name, service.description)}</p>
                  </div>
                  <span className="card-link service-card__cta">Request this service <ArrowUpRight aria-hidden="true" /></span>
                </Link>
              </article>
            ))}
          </div>
        ) : <div className="empty-state">Public service information is currently being configured.</div>}
      </div>
    </section>
  );
}
