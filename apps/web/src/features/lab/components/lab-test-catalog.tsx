"use client";

import { useMemo, useState, useTransition } from "react";
import { Pencil, Search, X, CheckCircle2, FlaskConical } from "lucide-react";
import { updateLabTestAction } from "@/server/actions/lab.actions";

type Test = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  specimen_type: string | null;
  default_unit: string | null;
  reference_range_text: string | null;
  price: number;
  currency_code: string;
  is_active: boolean;
  department_id: string | null;
  departments?: { name?: string | null } | null;
};

const STATUSES = [
  { key: "all", label: "All" },
  { key: "active", label: "Orderable" },
  { key: "pending", label: "Pending" },
] as const;

export function LabTestCatalog({ tests, departments, canManage }: { tests: Test[]; departments: { id: string; name: string }[]; canManage: boolean }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]["key"]>("all");
  const [specimen, setSpecimen] = useState("all");

  const specimens = useMemo(() => [...new Set(tests.map((t) => t.specimen_type).filter((s): s is string => Boolean(s)))].sort(), [tests]);
  const activeCount = tests.filter((t) => t.is_active).length;
  const avgPrice = tests.length ? Math.round(tests.reduce((sum, t) => sum + Number(t.price ?? 0), 0) / tests.length) : 0;

  const filtered = tests.filter((test) => {
    if (status === "active" && !test.is_active) return false;
    if (status === "pending" && test.is_active) return false;
    if (specimen !== "all" && test.specimen_type !== specimen) return false;
    const haystack = `${test.code} ${test.name} ${test.specimen_type ?? ""} ${test.departments?.name ?? ""}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  return (
    <div className="lab-catalog">
      <div className="lab-catalog__stats">
        <div className="lab-catalog__stat"><strong>{tests.length}</strong><span>Total tests</span></div>
        <div className="lab-catalog__stat lab-catalog__stat--ok"><strong>{activeCount}</strong><span>Orderable</span></div>
        <div className="lab-catalog__stat lab-catalog__stat--warn"><strong>{tests.length - activeCount}</strong><span>Pending</span></div>
        <div className="lab-catalog__stat"><strong>{avgPrice ? `${avgPrice.toLocaleString()} UGX` : "—"}</strong><span>Avg price</span></div>
      </div>

      <div className="lab-catalog__toolbar">
        <div className="lab-order-search lab-catalog__search">
          <Search aria-hidden="true" size={16} />
          <input onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, code, specimen or department…" value={query} />
        </div>
        <div className="lab-catalog__chips" role="tablist" aria-label="Filter by status">
          {STATUSES.map((tab) => (
            <button className={`lab-catalog__chip${status === tab.key ? " is-active" : ""}`} key={tab.key} onClick={() => setStatus(tab.key)} type="button">{tab.label}</button>
          ))}
        </div>
        {specimens.length > 1 ? (
          <select className="lab-catalog__specimen" onChange={(event) => setSpecimen(event.target.value)} value={specimen}>
            <option value="all">All specimens</option>
            {specimens.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        ) : null}
      </div>

      <p className="lab-catalog__count" role="status">{filtered.length} of {tests.length} test{tests.length === 1 ? "" : "s"}</p>

      {filtered.length === 0 ? (
        <div className="lab-catalog__empty">
          <FlaskConical aria-hidden="true" size={28} />
          <p>{tests.length === 0 ? "No tests configured yet." : "No tests match your filters."}</p>
        </div>
      ) : (
        <div className="lab-catalog__grid">
          {filtered.map((test) => <LabTestCard canManage={canManage} departments={departments} key={test.id} test={test} />)}
        </div>
      )}
    </div>
  );
}

function LabTestCard({ test, departments, canManage }: { test: Test; departments: { id: string; name: string }[]; canManage: boolean }) {
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [saved, setSaved] = useState(false);

  return (
    <article className={`lab-catalog-card${test.is_active ? "" : " lab-catalog-card--pending"}`}>
      <header className="lab-catalog-card__head">
        <span className="lab-order-code">{test.code}</span>
        <span className={`lab-catalog-card__status${test.is_active ? " lab-catalog-card__status--active" : ""}`}>{test.is_active ? "Orderable" : "Pending"}</span>
      </header>
      <h3>{test.name}</h3>
      {test.description ? <p className="lab-catalog-card__desc">{test.description}</p> : null}
      <dl className="lab-catalog-card__meta">
        <div><dt>Specimen</dt><dd>{test.specimen_type ?? "—"}</dd></div>
        <div><dt>Unit</dt><dd>{test.default_unit ?? "—"}</dd></div>
        <div><dt>Reference</dt><dd>{test.reference_range_text ?? "—"}</dd></div>
        <div><dt>Department</dt><dd>{test.departments?.name ?? "General lab"}</dd></div>
      </dl>
      <footer className="lab-catalog-card__foot">
        <strong className="lab-catalog-card__price">{Number(test.price).toLocaleString()} <small>{test.currency_code}</small></strong>
        {canManage ? <button className="btn btn--secondary btn--compact" onClick={() => { setEditing((v) => !v); setMessage(""); setSaved(false); }} type="button"><Pencil aria-hidden="true" size={13} />{editing ? "Close" : "Edit"}</button> : null}
      </footer>
      {editing ? (
        <form action={(fd) => startTransition(async () => {
          if (!fd.get("is_active")) fd.set("is_active", "false");
          const result = await updateLabTestAction(null, fd);
          setMessage(result.error ?? "");
          setSaved(!result.error);
          if (!result.error) setTimeout(() => setEditing(false), 600);
        })} className="lab-catalog-card__edit">
          <input name="id" type="hidden" value={test.id} />
          <div className="lab-test-edit__grid">
            <label>Code<input defaultValue={test.code} name="code" required /></label>
            <label>Name<input defaultValue={test.name} name="name" required /></label>
            <label>Specimen<input defaultValue={test.specimen_type ?? ""} name="specimen_type" /></label>
            <label>Unit<input defaultValue={test.default_unit ?? ""} name="default_unit" /></label>
            <label>Reference<input defaultValue={test.reference_range_text ?? ""} name="reference_range_text" /></label>
            <label>Price<input defaultValue={Number(test.price)} min="0" name="price" step="0.01" type="number" required /></label>
            <label>Department<select defaultValue={test.department_id ?? ""} name="department_id"><option value="">General lab</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
            <label className="lab-test-edit__active"><input defaultChecked={test.is_active} name="is_active" type="checkbox" value="true" /> Active (orderable)</label>
          </div>
          <div className="lab-test-edit__actions">
            <button className="btn btn--compact" disabled={pending} type="submit">{pending ? "Saving…" : "Save"}</button>
            <button className="btn btn--secondary btn--compact" onClick={() => setEditing(false)} type="button"><X aria-hidden="true" size={13} />Cancel</button>
            {message ? <span className="staff-form-message staff-form-message--error">{message}</span> : null}
            {saved ? <span className="staff-form-message staff-form-message--success"><CheckCircle2 aria-hidden="true" size={13} />Saved</span> : null}
          </div>
        </form>
      ) : null}
    </article>
  );
}
