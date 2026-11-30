import { ArrowUpRight, CalendarPlus, Mail, MapPin, Phone, Siren } from "lucide-react";
import Link from "next/link";

import { PageHero } from "@/components/layout/page-hero";
import { ContactForm } from "@/components/forms/contact-form";
import { site } from "@/config/site";
import { contactLabel, isPlaceholderValue, safeFacilityLocation, safeFacilityName } from "@/lib/public-content";
import { getPublicFacilities } from "@/server/services/facility.service";
import { getPublicOrganizationProfile } from "@/server/services/settings.service";

export const metadata = { title: "Contact" };

export default async function ContactPage() {
  const [facilities, organization] = await Promise.all([getPublicFacilities(), getPublicOrganizationProfile()]);
  const orgAddress = organization
    ? [organization.address_line, organization.city, organization.district, organization.country_code].filter(Boolean).join(", ")
    : "";
  const phone = organization?.phone || site.phone;
  const email = organization?.email || site.email;
  const address = orgAddress || site.address;
  const contactCards = [
    { title: "Call", value: contactLabel(phone, "Phone details are being prepared."), icon: Phone, href: isPlaceholderValue(phone) ? undefined : `tel:${phone.replace(/\s/g, "")}` },
    { title: "Email", value: contactLabel(email, "Email details are being prepared."), icon: Mail, href: isPlaceholderValue(email) ? undefined : `mailto:${email}` },
    { title: "Location", value: contactLabel(address, "Location information is being prepared."), icon: MapPin },
    ...(organization?.emergency_phone ? [{ title: "Emergency", value: organization.emergency_phone, icon: Siren, href: `tel:${organization.emergency_phone.replace(/\s/g, "")}` }] : []),
  ];

  return (
    <main className="contact-page">
      <PageHero eyebrow="Contact" title="Talk with our care team." description="Get in touch with the clinic, find a care location, or send us a message. For appointments, you can also submit a request online." />

      <section aria-labelledby="contact-options-title" className="section contact-page__options">
        <div className="site-container">
          <div className="contact-page__section-heading">
            <div><p className="eyebrow">Reach us directly</p><h2 id="contact-options-title">Choose how to get in touch</h2></div>
            <p>Use the clinic details below to reach the right team.</p>
          </div>
          <div className="contact-grid">
            {contactCards.map((card) => {
              const Icon = card.icon;
              const content = <><span className="contact-page__icon"><Icon aria-hidden="true" /></span><span className="contact-page__card-copy"><strong>{card.title}</strong><span>{card.value}</span></span>{card.href ? <ArrowUpRight aria-hidden="true" className="contact-page__card-arrow" /> : null}</>;
              return card.href
                ? <a className={`contact-card${card.title === "Emergency" ? " contact-card--emergency" : ""}`} href={card.href} key={card.title}>{content}</a>
                : <article className="contact-card" key={card.title}>{content}</article>;
            })}
          </div>
        </div>
      </section>

      <section aria-labelledby="contact-message-title" className="section section--soft contact-page__message">
        <div className="site-container contact-form-layout">
          <div className="contact-page__form-intro">
            <p className="eyebrow">Send a message</p>
            <h2 id="contact-message-title">How can we help?</h2>
            <p>Your message is sent to the clinic contact email. We’ll use the email address you provide to reply.</p>
            <div className="contact-page__privacy"><Siren aria-hidden="true" /><p><strong>Need urgent care?</strong><span>Call the clinic or local emergency services. Do not use this form for urgent concerns or share sensitive medical details.</span></p></div>
            <Link className="contact-page__booking-link" href="/appointments"><CalendarPlus aria-hidden="true" />Request an appointment<ArrowUpRight aria-hidden="true" /></Link>
          </div>
          <ContactForm />
        </div>
      </section>

      <section aria-labelledby="contact-facilities-title" className="section contact-page__locations">
        <div className="site-container">
          <div className="contact-page__section-heading">
            <div><p className="eyebrow">Our locations</p><h2 id="contact-facilities-title">Find a care location</h2></div>
            <p>Choose a facility to start an appointment request.</p>
          </div>
          {facilities.length ? <div className="facility-list">{facilities.map((facility) => <article className="facility-card contact-page__facility" key={facility.id}>
            <span className="contact-page__icon"><MapPin aria-hidden="true" /></span>
            <div className="contact-page__facility-copy"><span className="facility-type">{facility.facility_type}</span><h3>{safeFacilityName(facility.name)}</h3><p className="facility-location">{safeFacilityLocation(facility)}</p></div>
            <Link className="contact-page__facility-link" href={`/appointments?facility=${facility.id}`}>Book here<ArrowUpRight aria-hidden="true" /></Link>
          </article>)}</div> : <div className="empty-state">Public facility information is currently being configured.</div>}
        </div>
      </section>
    </main>
  );
}
