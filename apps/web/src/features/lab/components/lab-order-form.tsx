"use client";

import { type ChangeEvent, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createLabOrderAction, getOutstandingLabTestsAction, requestLabTestAction } from "@/server/actions/lab.actions";

type Encounter = { id: string; patient_id: string; started_at: string | null; status: string | null; patients?: { first_name?: string; last_name?: string; patient_number?: string } | null };
type Test = { id: string; code: string; name: string; specimen_type: string | null; price: number; currency_code: string };
type OutstandingTest = { id: string; code: string; name: string };

export function LabOrderForm({ encounters, tests, initialEncounterId = "" }: { encounters: Encounter[]; tests: Test[]; initialEncounterId?: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const autoSelectedRef = useRef<string[]>([]);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [encQuery, setEncQuery] = useState("");
  const [encounterId, setEncounterId] = useState(initialEncounterId);
  const [encOpen, setEncOpen] = useState(false);
  const [priority, setPriority] = useState("routine");
  const [outstanding, setOutstanding] = useState<Map<string, OutstandingTest>>(new Map());
  const lastFetchedRef = useRef("");

  const filteredTests = tests.filter((test) => `${test.code} ${test.name}`.toLowerCase().includes(query.toLowerCase()));

  useEffect(() => {
    if (!encounterId || lastFetchedRef.current === encounterId) return;
    lastFetchedRef.current = encounterId;
    let cancelled = false;
    getOutstandingLabTestsAction(encounterId).then((result) => {
      if (cancelled) return;
      const map = result.error ? new Map<string, OutstandingTest>() : new Map((result.tests ?? []).map((test) => [test.id, test]));
      setOutstanding(map);
      const catalogIds = new Set(tests.map((test) => test.id));
      const nextAuto = [...map.keys()].filter((id) => catalogIds.has(id));
      const previousAuto = new Set(autoSelectedRef.current);
      autoSelectedRef.current = nextAuto;
      // Swap the previous patient's auto-selected tests for this patient's,
      // while keeping anything the clinician picked by hand.
      setSelected((prev) => [...new Set([...prev.filter((id) => !previousAuto.has(id)), ...nextAuto])]);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encounterId]);

  const resetForm = () => {
    formRef.current?.reset();
    setSelected([]);
    setQuery("");
    setEncQuery("");
    setEncounterId("");
    setEncOpen(false);
    setPriority("routine");
    setOutstanding(new Map());
    setError("");
    autoSelectedRef.current = [];
    lastFetchedRef.current = "";
  };

  return (
    <form action={(formData) => startTransition(async () => {
      selected.forEach((id) => formData.append("test_ids", id));
      const result = await createLabOrderAction(null, formData);
      if (result.error) { setError(result.error); return; }
      resetForm();
      if (result.orderId) router.push(`/staff/lab/orders/${result.orderId}`);
    })} className="staff-editor-sections lab-order-form" ref={formRef}>
      <section className="staff-editor-section">
        <p className="eyebrow">Order</p>
        <h2>New lab order</h2>
        <div className="staff-form-grid">
          <div className="staff-form-grid__wide encounter-picker" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setEncOpen(false); }}>
            <span className="encounter-picker__label">Encounter</span>
            <button aria-expanded={encOpen} className="encounter-picker__toggle" onClick={() => setEncOpen((v) => !v)} type="button">
              {encounterId ? (() => { const e = encounters.find((x) => x.id === encounterId); const p = e?.patients; return p ? `${p.first_name} ${p.last_name}${p.patient_number ? ` (${p.patient_number})` : ""}` : "Encounter selected"; })() : "Choose a patient encounter…"}
              <span className="encounter-picker__chevron" aria-hidden="true">▾</span>
            </button>
            {encOpen ? <>
              <div className="encounter-picker__search">
                <input autoFocus onChange={(event) => setEncQuery(event.target.value)} placeholder="Search patient name or number…" value={encQuery} />
              </div>
              {(() => { const filtered = encounters.filter((encounter) => { const p = encounter.patients; return `${p?.first_name ?? ""} ${p?.last_name ?? ""} ${p?.patient_number ?? ""}`.toLowerCase().includes(encQuery.toLowerCase()); }); return <p className="encounter-picker__count">{filtered.length} encounter{filtered.length === 1 ? "" : "s"}{filtered.length > 30 ? ` — showing first 30, refine your search` : ""}</p>; })()}
              <div className="encounter-picker__list">
                {encounters.filter((encounter) => { const p = encounter.patients; return `${p?.first_name ?? ""} ${p?.last_name ?? ""} ${p?.patient_number ?? ""}`.toLowerCase().includes(encQuery.toLowerCase()); }).slice(0, 30).map((encounter) => {
                  const patient = encounter.patients;
                  const active = encounterId === encounter.id;
                  return (
                    <button className={`encounter-picker__item${active ? " is-active" : ""}`} key={encounter.id} onClick={() => {
                      if (encounter.id !== encounterId) {
                        setEncounterId(encounter.id);
                        setOutstanding(new Map());
                      }
                      setEncQuery("");
                      setEncOpen(false);
                    }} type="button">
                      <span className="encounter-picker__avatar" aria-hidden="true">{(patient?.first_name?.[0] ?? "P")}{(patient?.last_name?.[0] ?? "")}</span>
                      <span className="encounter-picker__info">
                        <strong>{patient ? `${patient.first_name} ${patient.last_name}` : "Patient"}</strong>
                        <small>{patient?.patient_number ?? ""}{encounter.started_at ? ` · ${new Date(encounter.started_at).toLocaleDateString("en-UG")}` : ""}</small>
                      </span>
                      {active ? <span className="encounter-picker__check" aria-hidden="true">✓</span> : null}
                    </button>
                  );
                })}
                {encounters.filter((encounter) => { const p = encounter.patients; return `${p?.first_name ?? ""} ${p?.last_name ?? ""} ${p?.patient_number ?? ""}`.toLowerCase().includes(encQuery.toLowerCase()); }).length === 0 ? <p className="encounter-picker__empty">No encounters match.</p> : null}
              </div>
            </> : null}
            <input name="encounter_id" type="hidden" value={encounterId} required />
          </div>
          <div className="staff-form-grid__wide priority-picker">
            <span className="encounter-picker__label">Priority</span>
            <div className="priority-picker__options">
              {([["routine","Routine"],["urgent","Urgent"],["stat","STAT"]] as const).map(([value,label]) => (
                <button className={`priority-picker__option${priority === value ? " is-active" : ""}${value === "stat" ? " priority-picker__option--stat" : value === "urgent" ? " priority-picker__option--urgent" : ""}`} key={value} onClick={() => setPriority(value)} type="button">{label}</button>
              ))}
            </div>
            <input name="priority" type="hidden" value={priority} />
          </div>
          <label className="staff-form-grid__wide">Clinical notes<textarea name="clinical_notes" rows={3} placeholder="Reason for testing, relevant history…" /></label>
        </div>
      </section>
      <section className="staff-editor-section">
        <p className="eyebrow">Tests</p>
        <h2>Select tests <span className="lab-order-count">{selected.length} selected</span></h2>
        {outstanding.size > 0 ? (
          <p className="lab-order-outstanding" role="status">
            <strong>{outstanding.size} test{outstanding.size === 1 ? "" : "s"} auto-selected</strong> — this patient has missing results: {[...outstanding.values()].slice(0, 4).map((t) => t.name).join(", ")}{outstanding.size > 4 ? ` +${outstanding.size - 4} more` : ""}.
          </p>
        ) : null}
        <div className="lab-order-tests-toolbar">
          <div className="lab-order-search lab-order-search--grow"><input onChange={(event) => setQuery(event.target.value)} placeholder="Search tests by name or code…" value={query} /></div>
          <RequestTestButton />
        </div>
        <div className="lab-order-tests-count-row">
          <p className="lab-order-tests-count">{filteredTests.length} test{filteredTests.length === 1 ? "" : "s"} available</p>
          {selected.length > 0 ? <button className="lab-order-clear" onClick={() => { setSelected([]); autoSelectedRef.current = []; }} type="button">Clear selection</button> : null}
        </div>
        <div className="lab-order-test-grid" role="group" aria-label="Available tests">
          {filteredTests.map((test) => {
            const isSelected = selected.includes(test.id);
            return (
              <label className={`lab-order-test-card${isSelected ? " is-selected" : ""}`} key={test.id}>
                <input
                  checked={isSelected}
                  className="lab-order-test-card__check"
                  onChange={(event) => {
                    if (event.target.checked) {
                      setSelected((prev) => (prev.includes(test.id) ? prev : [...prev, test.id]));
                    } else {
                      autoSelectedRef.current = autoSelectedRef.current.filter((id) => id !== test.id);
                      setSelected((prev) => prev.filter((id) => id !== test.id));
                    }
                  }}
                  type="checkbox"
                />
                <span className="lab-order-test-card__body">
                  <span className="lab-order-test-card__top">
                    <span className="lab-order-code">{test.code}</span>
                    <span className="lab-order-test-card__price">{Number(test.price).toLocaleString()} {test.currency_code}</span>
                  </span>
                  <strong>{test.name}</strong>
                  <small>{test.specimen_type ?? "Specimen not specified"}</small>
                  {outstanding.has(test.id) ? <em className="lab-order-test-card__missing">Missing result</em> : null}
                </span>
              </label>
            );
          })}
          {filteredTests.length === 0 ? <p className="lab-order-test-grid__empty">No tests match — try another search or request a new test.</p> : null}
        </div>
      </section>
      {error ? <p className="staff-form-message staff-form-message--error" role="alert">{error}</p> : null}
      <div className="staff-form-actions lab-order-actions"><span className="lab-order-actions__hint">{selected.length === 0 ? "Select at least one test to continue" : `${selected.length} test${selected.length === 1 ? "" : "s"} ready to order`}</span><button className="btn" disabled={pending || selected.length === 0} type="submit">{pending ? "Creating…" : "Create lab order"}</button></div>
    </form>
  );
}


function RequestTestButton() {
  const [open, setOpen] = useState(false);
  const [reqState, setReqState] = useState<{ error?: string; success?: string } | null>(null);
  const [fields, setFields] = useState({ name: "", code: "", price: "", specimen_type: "" });
  const [pending, startTransition] = useTransition();
  const setField = (key: keyof typeof fields) => (event: ChangeEvent<HTMLInputElement>) => {
    setFields((prev) => ({ ...prev, [key]: event.target.value }));
    if (reqState) setReqState(null);
  };
  const submit = () => {
    if (!fields.name.trim() || !fields.code.trim()) {
      setReqState({ error: "Test name and code are required." });
      return;
    }
    startTransition(async () => {
      const fd = new FormData();
      fd.set("name", fields.name.trim());
      fd.set("code", fields.code.trim());
      if (fields.price.trim()) fd.set("price", fields.price);
      if (fields.specimen_type.trim()) fd.set("specimen_type", fields.specimen_type.trim());
      const r = await requestLabTestAction(null, fd);
      setReqState(r);
      // Keep the confirmation visible for the user, but clear the inputs so
      // the form is ready for the next request.
      if (r?.success) setFields({ name: "", code: "", price: "", specimen_type: "" });
    });
  };
  if (!open) return <button className="btn lab-order-request-btn" onClick={() => { setReqState(null); setOpen(true); }} type="button">+ Request new test</button>;
  return (
    <div aria-label="Request a new lab test" className="staff-form-grid" role="group" style={{ flex: 2 }}>
      <input aria-label="Test name" name="name" onChange={setField("name")} placeholder="Test name" required value={fields.name} />
      <input aria-label="Test code" name="code" onChange={setField("code")} placeholder="Code (e.g. FBC)" required value={fields.code} />
      <input aria-label="Price in UGX" name="price" onChange={setField("price")} placeholder="Price UGX" step="0.01" type="number" value={fields.price} />
      <input aria-label="Specimen type" name="specimen_type" onChange={setField("specimen_type")} placeholder="Specimen (blood, urine…)" value={fields.specimen_type} />
      <div style={{ display: "flex", gap: ".5rem", alignItems: "center" }}>
        <button className="btn" disabled={pending} onClick={submit} type="button">{pending ? "Sending…" : "Request"}</button>
        <button className="btn btn--secondary" onClick={() => { setOpen(false); setReqState(null); }} type="button">Close</button>
        {reqState?.error ? <p className="staff-form-message staff-form-message--error" role="alert">{reqState.error}</p> : null}
        {reqState?.success ? <p className="staff-form-message staff-form-message--success" role="status">{reqState.success}</p> : null}
      </div>
    </div>
  );
}
