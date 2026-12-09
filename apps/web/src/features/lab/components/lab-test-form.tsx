"use client";

import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { createLabTestAction } from "@/server/actions/lab.actions";
import { useSoftRefresh } from "@/lib/use-soft-refresh";

export function LabTestForm({ departments, canManage }: { departments: { id: string; name: string }[]; canManage: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const refresh = useSoftRefresh();
  if (!canManage) return null;
  if (!open) return <button className="btn lab-add-panel__toggle" onClick={() => setOpen(true)} type="button"><Plus aria-hidden="true" size={15} />New test</button>;
  return (
    <form action={(formData) => startTransition(async () => {
      const result = await createLabTestAction(null, formData);
      setMessage(result.error ?? "Test added.");
      if (!result.error) { refresh(); setOpen(false); setMessage(""); }
    })} className="staff-form-grid lab-test-add-form">
      <label>Code<input name="code" placeholder="e.g. FBC" required /></label>
      <label>Name<input name="name" placeholder="Full blood count" required /></label>
      <label>Specimen<input name="specimen_type" placeholder="e.g. Blood" /></label>
      <label>Unit<input name="default_unit" placeholder="e.g. g/dL" /></label>
      <label>Reference range<input name="reference_range_text" placeholder="e.g. 12–16" /></label>
      <label>Price<input min="0" name="price" placeholder="From Settings catalog" step="0.01" type="number" /></label>
      <label>Department<select name="department_id" defaultValue=""><option value="">General lab</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <div className="staff-form-actions">
        <button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Adding…" : "Add test"}</button>
        <button className="btn btn--secondary btn--compact" onClick={() => setOpen(false)} type="button"><X aria-hidden="true" size={13} />Cancel</button>
        {message ? <span className="staff-form-message staff-form-message--error">{message}</span> : null}
      </div>
    </form>
  );
}
