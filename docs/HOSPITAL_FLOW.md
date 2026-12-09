# C-care Hospital Flow

End-to-end patient journey through the C-care staff portal — from first contact to billing and follow-up. This document describes the intended production flow, the status machines behind it, and how the modules connect.

## 1. The big picture

```
Patient registers / books ──► Appointment ──► Reception check-in
        │                                          │
        │                                    Walk-in also enters here
        ▼                                          ▼
   Patient portal                          Queue entry created
   (self-service)                                  │
                                          ┌───────┴────────┐
                                          ▼                ▼
                                    Triage nurse      (waiting_triage)
                                    vitals + SOAP           │
                                          │           priority set
                                          ▼                │
                                    Ready for clinician     │
                                          │                ▼
                                          └────► With clinician (encounter)
                                                        │
                              ┌──────────┬──────────────┼──────────────┐
                              ▼          ▼              ▼              ▼
                           Lab order  Imaging order  Prescription   Admission
                              │          │              │              │
                              ▼          ▼              ▼              ▼
                    collect→process→  schedule→     dispense     ward stay
                    result→approve→   report→       (stock ↓)    vitals/notes
                    release           approve→                      │
                              │       release                        ▼
                              └──────────┴──────────► Disposition
                                                        │
                                              ┌─────────┴─────────┐
                                              ▼                   ▼
                                        Send home            Admit to ward
                                              │                   │
                                              └─────────┬─────────┘
                                                        ▼
                                              Encounter completed
                                              → auto-invoice → notify patient
```

## 2. Roles and permissions

| Role | Typical permissions |
|---|---|
| Receptionist | `reception.checkin`, `appointment.read`, `patient.read` |
| Triage nurse | `triage.write`, `queue.read`, `patient.read` |
| Doctor / clinician | `triage.write`, `lab.order`, `radiology.order`, `prescription.create`, `encounter.*` |
| Lab technician | `lab.read`, `lab.result.write`, `lab.result.approve` |
| Radiologist | `radiology.read`, `radiology.report.write`, `radiology.report.approve` |
| Pharmacist | `prescription.read`, `pharmacy.dispense` |
| Billing officer | `billing.read`, `billing.invoice.create`, `billing.payment.record` |
| Admin / manager | everything incl. `reports.read`, `settings.manage`, `staff.manage` |

The Active Work panel (right side of every staff page) mirrors `clinic-work` — the live task feed sorted critical → warning → info.

## 3. Stage-by-stage

### 3.1 Registration & booking
- **Patient self-service** (`/portal`): register, book appointments into clinician availability slots.
- **Staff walk-in / phone booking** (`/staff/reception`, `/staff/appointments`): reception creates the patient record or picks an existing one, books against a clinician slot, or converts a request.
- Appointments carry `status`: `requested → confirmed → checked_in → completed` (+ `cancelled`, `no_show`).

### 3.2 Reception → Queue
- Check-in (appointment or walk-in) creates a **queue entry** and an **encounter** shell.
- Queue stages: `waiting_triage → in_triage → waiting_clinician → with_clinician` (+ `completed`, `cancelled`).
- Priority (`emergency/urgent/priority/routine`) drives ordering in queue and clinic-work.

### 3.3 Triage
- Nurse opens the queue entry → records **vitals** (BP, temp, pulse, SpO₂, RR, weight, height, **pain score, blood glucose, MUAC**), **chief complaint**, acuity.
- Clinical notes use **SOAP** structure (Subjective / Objective / Assessment / Plan) — `content` may be null when SOAP fields are used.
- On completion the patient becomes **Ready for clinician** (`waiting_clinician`).

### 3.4 Clinician encounter
- Doctor takes the patient (`with_clinician`), reviews history/vitals/labs, writes assessment/plan (SOAP note), orders investigations, prescribes, decides disposition.
- **Completion guard**: `requireInvestigationResultsBeforeCompletion` blocks completing the visit until every live lab item has an **approved** result and every imaging order has an approved report. Overrides require a reason.

### 3.5 Laboratory flow
Order status and per-item status are separate state machines:

**Item stages** (`lab_order_items.status`):
`ordered → sample_collected → processing → result_entered → approved` (+ `cancelled`)

**Rules:**
- Collect/process actions are **order-scoped** (any item on the order).
- Result entry requires a **value or text** — blank results are rejected.
- Result entry is only allowed after `sample_collected`/`processing`.
- Approval requires a real result; only `lab.result.approve` holders can approve.
- **Order `completed` only when every live item has an approved result** — not merely entered.
- **Patient notification fires on release**, not approval.
- `patient_visible` controls portal visibility; the **Release to patient** button sets it and notifies (in-app + SMS).
- Lab charges post to `encounter_charges` once per `(org, source_type, source_id)` — idempotent.

UI: `/staff/lab` worklist (All/Active/STAT/Completed filters, per-order progress "x/y done · n released", next-step hints) → `/staff/lab/orders/[id]` journey stepper with stage-gated forms.

### 3.6 Radiology flow
- Order: `ordered → scheduled → in_progress → completed` (+ `cancelled`).
- Report: draft → final → **approved**.
- Order completes only after the **final report is approved** — the UI no longer offers premature "Complete".
- Same release-to-patient visibility semantics as lab.

### 3.7 Pharmacy
- Prescriptions `active / partially_dispensed / dispensed / cancelled`.
- Dispensing decrements inventory stock and notifies the patient.

### 3.8 Disposition (admit / send home)
On the encounter page (`/staff/triage/[id]` → visit workspace):
- **Send home**: discharge instructions + follow-up; completes the visit.
- **Admit**: creates an **admission** → ward bed assignment → inpatient stay.
- **Investigational gating**: if live lab/imaging work is unfinished, disposition prompts review; clinician can override with a recorded reason.
- Ward stay continues with ward vitals/notes until discharge → visit summary + final invoice.

### 3.9 Billing
- Charges accrue from encounters, lab orders, pharmacy dispensing.
- **Auto-invoicing** (Settings → Billing toggle, default ON): on encounter completion and nightly cron, pending charges group into an `issued` invoice per patient, an insurance claim is auto-created if a policy exists, and the patient is notified on all channels.
- Patient sees invoices + balance on `/portal/billing`, pays via configured mobile money, staff record payment → `partially_paid → paid`.
- AR aging (0–30 / 31–60 / 61–90 / >90) on Reports and Billing.

### 3.10 Patient-facing visibility
- `/portal/visits`: completed-encounter summaries — diagnoses, medications, `patient_visible` notes only.
- `/portal/billing`: invoices, balances, mobile-money instructions, released lab results.
- Nothing reaches the portal until staff explicitly release it (`patient_visible`) or complete the encounter.

## 4. Cross-module rules

- **Clinic work** aggregates pending items across appointments, queue, lab, radiology, pharmacy, billing, insurance — sorted by severity, linked to the exact workspace.
- **Reports** (`/staff/reports`) is read-only analytics over the same data: KPIs, volume, status breakdowns, queue pipeline, AR aging.
- **Summary** (`/staff/summary`) is the shift digest: cash position, operations counters, recent payments.
- Every mutation writes an audit log entry; every list is org-scoped via `organization_id`.

## 5. Edge cases & known data issues

- **Corrupt legacy orders** can exist where order status and item state disagree (e.g. order `completed` while an item is `processing`, or a `result_value=null` unapproved result). The state machine now prevents *new* occurrences; old rows need manual correction.
- **Re-charging is safe**: `encounter_charges` unique on `(organization_id, source_type, source_id)`.
- **Relation shapes**: one-to-one embeds (`lab_results`, `imaging_reports`) return objects, not arrays — always normalize before `.some()/.every()`.
- **Soft navigation**: all staff mutations use `router.refresh()` — no full reloads.

## 6. Module map

| Area | Routes |
|---|---|
| Overview | `/staff` (dashboard), `/staff/summary`, `/staff/reports`, `/staff/clinic-work` |
| Daily ops | `/staff/reception`, `/staff/queue`, `/staff/triage`, `/staff/triage/[id]` |
| Finance | `/staff/billing`, `/staff/expenses`, `/staff/insurance` |
| Clinical | `/staff/lab`, `/staff/lab/orders/[id]`, `/staff/radiology`, `/staff/pharmacy`, `/staff/wards`, `/staff/theatre`, `/staff/bloodbank`, `/staff/mortuary` |
| Records | `/staff/patients`, `/staff/patients/[id]` |
| Operations | `/staff/inventory`, `/staff/equipment`, `/staff/transport`, `/staff/procurement` |
| People | `/staff/hr`, `/staff/users` |
| Admin | `/staff/facilities`, `/staff/departments`, `/staff/services`, `/staff/settings` |
