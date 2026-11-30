"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { getRescheduleDaysAction, rescheduleAppointmentAction } from "@/server/actions/appointment.actions";

type DayGroup = { date: string; slots: { startsAt: string; endsAt: string }[] };

export function RescheduleAppointment({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState<DayGroup[]>([]);
  const [selected, setSelected] = useState("");
  const [loading, startLoading] = useTransition();
  const [state, action] = useActionState(rescheduleAppointmentAction.bind(null, id), null);

  useEffect(() => {
    if (!open || days.length) return;
    startLoading(async () => {
      const result = await getRescheduleDaysAction(id);
      setDays(result.days ?? []);
    });
  }, [open, days.length, id]);

  if (!open) {
    return <button className="btn btn--secondary" onClick={() => setOpen(true)} type="button">Reschedule</button>;
  }

  return (
    <div className="reschedule-panel">
      <form action={action}>
        {loading ? <p className="portal-booking-empty">Checking availability…</p> : null}
        {!loading && !days.length ? <p className="portal-booking-empty">No available times in the next two weeks.</p> : null}
        {days.map((group) => (
          <div className="portal-slot-day" key={group.date}>
            <p className="portal-slot-day__label">{new Intl.DateTimeFormat("en-UG", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${group.date}T12:00:00Z`))}</p>
            <div className="portal-slot-grid" role="radiogroup">
              {group.slots.map((slot) => (
                <label className={`portal-slot ${selected === slot.startsAt ? "is-selected" : ""}`} key={slot.startsAt}>
                  <input checked={selected === slot.startsAt} name="scheduled_start" onChange={() => setSelected(slot.startsAt)} type="radio" value={slot.startsAt} />
                  <span>{new Intl.DateTimeFormat("en-UG", { hour: "numeric", minute: "2-digit" }).format(new Date(slot.startsAt))}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
        {state?.error ? <p className="error" role="alert">{state.error}</p> : null}
        {state?.success ? <p className="success" role="status">{state.success}</p> : null}
        <div className="patient-cancel-form" style={{ marginTop: ".75rem" }}>
          <button className="btn" disabled={!selected || loading} type="submit">Confirm new time</button>
          <button className="btn btn--secondary" onClick={() => setOpen(false)} type="button">Keep current time</button>
        </div>
      </form>
    </div>
  );
}
