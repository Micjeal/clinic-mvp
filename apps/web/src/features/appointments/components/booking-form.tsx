"use client";

import type { Tables } from "@clinic/database";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { createAppointmentAction, getUpcomingAppointmentSlots } from "@/server/actions/appointment.actions";
import {
  clinicianIsCompatible,
  filterPortalServices,
  portalBookingSteps,
} from "@/features/appointments/utils/portal-booking";
import type { PublicClinician } from "@/server/repositories/clinician.repository";

type PortalPatient = { name: string; patientNumber: string; phone: string; email: string };
type Slot = { startsAt: string; endsAt: string };
type BookingFormProps = {
  facilities: Tables<"facilities">[];
  departments: Tables<"departments">[];
  services: Tables<"services">[];
  clinicians?: PublicClinician[];
  initialSelection?: {
    facility?: string;
    department?: string;
    service?: string;
    date?: string;
    scheduledStart?: string;
  };
  initialClinician?: string;
  initialSlots?: Slot[];
  initialError?: string;
  variant?: "public" | "portal";
  patient?: PortalPatient;
};

function Submit({ isPublic }: { isPublic: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn booking-submit" disabled={pending} type="submit">
      {pending ? "Submitting…" : isPublic ? "Continue securely" : "Submit appointment request"}
    </button>
  );
}

function displayTime(value: string, timeZone?: string | null) {
  return new Intl.DateTimeFormat("en-UG", { timeStyle: "short", timeZone: timeZone || undefined })
    .format(new Date(value));
}

function todayInTimeZone(timeZone?: string | null) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return "";
  }
}

export function BookingForm({
  facilities,
  departments,
  services,
  clinicians = [],
  initialSelection = {},
  initialClinician,
  initialSlots = [],
  initialError = "",
  variant = "public",
  patient,
}: BookingFormProps) {
  const [state, action] = useActionState(createAppointmentAction, null);
  const [step, setStep] = useState(1);
  const [facilityId, setFacilityId] = useState(initialSelection.facility || "");
  const [departmentId, setDepartmentId] = useState(initialSelection.department || "");
  const [serviceId, setServiceId] = useState(initialSelection.service || "");
  const [clinicianId, setClinicianId] = useState(initialClinician || "");
  const [date, setDate] = useState(initialSelection.date || "");
  const [scheduledStart, setScheduledStart] = useState(
    initialSelection.scheduledStart
      && initialSlots.some((slot) => slot.startsAt === initialSelection.scheduledStart)
      ? initialSelection.scheduledStart
      : "",
  );
  const [slots, setSlots] = useState<Slot[]>(initialSlots);
  const [dayGroups, setDayGroups] = useState<{ date: string; slots: Slot[] }[]>([]);
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState(initialError);
  const [loading, startLoading] = useTransition();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isPublic = variant === "public";
  const facility = facilities.find((item) => item.id === facilityId);
  const minDate = todayInTimeZone(facility?.timezone);
  const department = departments.find((item) => item.id === departmentId);
  const service = services.find((item) => item.id === serviceId);
  const clinician = clinicians.find((item) => item.key === clinicianId);
  const availableDepartments = useMemo(
    () => departments.filter((item) => !facilityId || item.facility_id === facilityId),
    [departments, facilityId],
  );
  const availableServices = useMemo(
    () => filterPortalServices(services, facilityId, departmentId),
    [services, facilityId, departmentId],
  );
  const availableClinicians = useMemo(
    () => clinicians.filter((item) => clinicianIsCompatible(item, { facilityId, departmentId, serviceId })),
    [clinicians, departmentId, facilityId, serviceId],
  );

  useEffect(() => { headingRef.current?.focus(); }, [step]);

  function resetDate() {
    setDate("");
    setScheduledStart("");
    setSlots([]);
  }

  function retainClinician(selection: { facilityId?: string; departmentId?: string; serviceId?: string }) {
    if (!clinician || clinicianIsCompatible(clinician, selection)) return;
    setClinicianId("");
    setError(`${clinician.displayName} is not available for that selection. Choose another Doctor.`);
  }

  function loadUpcoming() {
    if (!facilityId || !departmentId || !serviceId) {
      setError("Choose a location, department and service first.");
      return;
    }
    setError("");
    startLoading(async () => {
      const result = await getUpcomingAppointmentSlots({
        facilityId,
        departmentId,
        serviceId: serviceId || undefined,
        clinicianSlug: clinicianId || undefined,
      });
      setDayGroups(result.days ?? []);
      setScheduledStart("");
      if (result.error) setError(result.error);
    });
  }

  useEffect(() => {
    if (step === 5 && !dayGroups.length && !loading) loadUpcoming();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  function next() {
    const valid = step === 1 ? Boolean(facilityId)
      : step === 2 ? Boolean(departmentId)
      : step === 3 ? Boolean(serviceId)
      : step === 5 ? Boolean(scheduledStart)
      : true;
    if (!valid) {
      setError(step === 1 ? "Select a care location to continue."
        : step === 2 ? "Select a department to continue."
        : step === 3 ? "Select a service to continue."
        : "Choose an available appointment time to continue.");
      return;
    }
    setError("");
    setSearch("");
    setStep((value) => Math.min(6, value + 1));
  }

  const nameParts = patient?.name.split(" ").filter(Boolean) ?? [];
  const q = search.trim().toLowerCase();
  const matches = (...fields: (string | null | undefined)[]) => !q || fields.some((f) => (f ?? "").toLowerCase().includes(q));
  const visibleFacilities = facilities.filter((f) => matches(f.name, f.city, f.district));
  const visibleDepartments = availableDepartments.filter((d) => matches(d.name, d.description));
  const visibleServices = availableServices.filter((v) => matches(v.name, v.description));
  const visibleClinicians = availableClinicians.filter((c) => matches(c.displayName, c.professionalTitle));

  return (
    <form action={action} className="portal-booking-form">
      <div className="portal-booking-progress" aria-live="polite">
        <p className="portal-booking-progress__label">Step {step} of {portalBookingSteps.length} — {portalBookingSteps[step - 1]}</p>
        <div className="portal-booking-progress__bar" role="progressbar" aria-valuemin={1} aria-valuemax={portalBookingSteps.length} aria-valuenow={step}>
          <span style={{ width: `${(step / portalBookingSteps.length) * 100}%` }} />
        </div>
      </div>
      <div className="portal-booking-panel">
        <h2 className="sr-only" ref={headingRef} tabIndex={-1}>{portalBookingSteps[step - 1]}</h2>

        {step === 1 ? <fieldset><legend>Choose a care location</legend><input className="portal-booking-search" onChange={(e) => setSearch(e.target.value)} placeholder="Search locations…" type="search" value={search} /><div className="portal-choice-grid">{visibleFacilities.map((item) => <label className={`portal-choice ${facilityId === item.id ? "is-selected" : ""}`} key={item.id}><input checked={facilityId === item.id} onChange={() => { setFacilityId(item.id); setDepartmentId(""); setServiceId(""); retainClinician({ facilityId: item.id }); resetDate(); }} type="radio" name="facility_choice" /><span><strong>{item.name}</strong><small>{item.city || item.district || "Care location"}</small></span></label>)}</div></fieldset> : null}

        {step === 2 ? <fieldset><legend>Choose a department</legend><input className="portal-booking-search" onChange={(e) => setSearch(e.target.value)} placeholder="Search departments…" type="search" value={search} /><div className="portal-choice-grid">{visibleDepartments.map((item) => <label className={`portal-choice ${departmentId === item.id ? "is-selected" : ""}`} key={item.id}><input checked={departmentId === item.id} onChange={() => { setDepartmentId(item.id); setServiceId(""); retainClinician({ facilityId, departmentId: item.id }); resetDate(); }} type="radio" name="department_choice" /><span><strong>{item.name}</strong><small>{item.description || "Available clinic department"}</small></span></label>)}</div></fieldset> : null}

        {step === 3 ? <fieldset><legend>Choose a service</legend><input className="portal-booking-search" onChange={(e) => setSearch(e.target.value)} placeholder="Search services…" type="search" value={search} /><div className="portal-choice-grid">{visibleServices.map((item) => <label className={`portal-choice ${serviceId === item.id ? "is-selected" : ""}`} key={item.id}><input checked={serviceId === item.id} onChange={() => { setServiceId(item.id); retainClinician({ facilityId, departmentId, serviceId: item.id }); resetDate(); }} type="radio" name="service_choice" /><span><strong>{item.name}</strong><small>{item.duration_minutes ? `${item.duration_minutes} minutes` : department?.name || "Available service"}</small></span></label>)}</div></fieldset> : null}

        {step === 4 ? <fieldset><legend>Choose your doctor</legend><input className="portal-booking-search" onChange={(e) => setSearch(e.target.value)} placeholder="Search doctors…" type="search" value={search} /><div className="portal-choice-grid"><label className={`portal-choice ${!clinicianId ? "is-selected" : ""}`}><input checked={!clinicianId} onChange={() => { setClinicianId(""); resetDate(); }} type="radio" name="doctor_choice" /><span><strong>Any available doctor</strong><small>Get the earliest eligible appointment.</small></span></label>{visibleClinicians.map((item) => <label className={`portal-choice ${clinicianId === item.key ? "is-selected" : ""}`} key={item.key}><input checked={clinicianId === item.key} onChange={() => { setClinicianId(item.key); resetDate(); }} type="radio" name="doctor_choice" /><span><strong>{item.displayName}</strong><small>{item.professionalTitle || "Eligible clinician"}</small></span></label>)}</div></fieldset> : null}

        {step === 5 ? <fieldset><legend>Choose an available time</legend>{loading ? <p className="portal-booking-empty">Checking availability…</p> : null}{!loading && !dayGroups.length ? <p className="portal-booking-empty">No appointment times are available in the next two weeks. Try another doctor or check back later.</p> : null}{dayGroups.map((group) => <div className="portal-slot-day" key={group.date}><p className="portal-slot-day__label">{new Intl.DateTimeFormat("en-UG", { weekday: "long", day: "numeric", month: "long", timeZone: facility?.timezone || undefined }).format(new Date(`${group.date}T12:00:00Z`))}</p><div aria-label="Available appointment times" className="portal-slot-grid" role="radiogroup">{group.slots.map((slot) => <label className={`portal-slot ${scheduledStart === slot.startsAt ? "is-selected" : ""}`} key={slot.startsAt}><input checked={scheduledStart === slot.startsAt} name="slot_choice" onChange={() => { setScheduledStart(slot.startsAt); setDate(group.date); }} type="radio" /><span>{displayTime(slot.startsAt, facility?.timezone)}</span></label>)}</div></div>)}<label>Reason for your request<textarea maxLength={500} onChange={(event) => setReason(event.target.value)} rows={4} value={reason} /></label><p className="portal-booking-notice">Only currently generated appointment times can be submitted. The clinic will review your request.</p></fieldset> : null}

        {step === 6 ? <fieldset><legend>Review appointment request</legend><dl className="portal-booking-review"><div><dt>Location</dt><dd>{facility?.name}</dd></div><div><dt>Department</dt><dd>{department?.name}</dd></div><div><dt>Service</dt><dd>{service?.name}</dd></div><div><dt>Doctor</dt><dd>{clinician?.displayName || "Any available doctor"}</dd></div><div><dt>Date and time</dt><dd>{scheduledStart ? new Intl.DateTimeFormat("en-UG", { dateStyle: "medium", timeStyle: "short", timeZone: facility?.timezone || undefined }).format(new Date(scheduledStart)) : "Not selected"}</dd></div>{patient ? <div><dt>Patient</dt><dd>{patient.name}{patient.patientNumber ? ` · ${patient.patientNumber}` : ""}</dd></div> : null}</dl><p className="portal-booking-notice">{isPublic ? "Sign in or create a patient account to submit this selected time securely." : "Submitting creates a requested appointment. It is not confirmed until the clinic responds."}</p></fieldset> : null}

        <input name="facility_id" type="hidden" value={facilityId} />
        <input name="department_id" type="hidden" value={departmentId} />
        <input name="service_id" type="hidden" value={serviceId} />
        <input name="clinician_slug" type="hidden" value={clinicianId} />
        <input name="booking_date" type="hidden" value={date} />
        <input name="scheduled_start" type="hidden" value={scheduledStart} />
        <input name="reason" type="hidden" value={reason} />
        <input name="first_name" type="hidden" value={nameParts[0] || ""} />
        <input name="last_name" type="hidden" value={nameParts.slice(1).join(" ")} />
        <input name="phone" type="hidden" value={patient?.phone || ""} />
        <input name="email" type="hidden" value={patient?.email || ""} />
        <input name="booking_context" type="hidden" value={isPublic ? "public" : "portal"} />

        {error || state?.error ? <p className="error" role="alert">{error || state?.error}</p> : null}
        <div className="portal-booking-actions">
          {step > 1 ? <button className="btn btn--secondary" onClick={() => { setError(""); setSearch(""); setStep((value) => Math.max(1, value - 1)); }} type="button"><ChevronLeft aria-hidden="true" />Back</button> : <span />}
          {step < 6 ? <button className="btn" onClick={next} type="button">Continue<ChevronRight aria-hidden="true" /></button> : <Submit isPublic={isPublic} />}
        </div>
      </div>
    </form>
  );
}
