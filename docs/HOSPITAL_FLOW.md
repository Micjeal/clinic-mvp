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
| Doctor / clinician | `triage.write`, `queue.clinical`, `lab.read`, `lab.order`, `radiology.read`, `radiology.order`, `prescription.write`, `clinical_note.write`, `diagnosis.write`, `admission.manage` |
| Lab technician | `lab.read`, `lab.result.write`, `lab.result.approve` |
| Radiologist | `radiology.read`, `radiology.report.write`, `radiology.report.approve` |
| Pharmacist | `prescription.read`, `pharmacy.dispense` |
| Billing officer | `billing.read`, `billing.invoice.create`, `billing.payment.record` |
| Admin / manager | everything incl. `reports.read`, `settings.manage`, `staff.manage` |

The **Active Work** drawer (right edge of every staff page) mirrors `clinic-work` — the live task feed sorted critical → warning → info. It is docked open only on wide screens (≥1500px), and acts as an overlay drawer closed by default below that so it never covers forms or action buttons; the user's open/closed choice is remembered, and links inside it close the drawer on navigation.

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

**Item stages** (displayed from `lab_order_items.status` + the item's `lab_results` row):
`ordered → sample_collected → processing → completed` (+ `cancelled`), with the result record carrying `resulted_at → approved_at → patient_visible` (the UI calls these `collect → process → result → approve → release → done`).

**Rules:**
- Collect/process actions are **order-scoped** (any item on the order).
- Result entry requires a **value or text** — blank results are rejected.
- Result entry is only allowed after `sample_collected`/`processing`; editing is locked once approved.
- Approval requires a real result; only `lab.result.approve` holders can approve.
- **Order `completed` only when every live item has an approved result** — not merely entered.
- **Patient notification fires on release**, not approval.
- `patient_visible` controls portal visibility; **Approve & release** approves and releases in one action, **Approve, release later** approves only, and the **Release to patient / Hide from patient** toggle releases or retracts an approved result (notifies on release).
- The in-page **Send to doctor** button is only shown to lab staff (`lab.result.write`) once a result is entered; it flags the order as `clinician_notified_at` for the clinician's queue/encounter view.
- Lab charges post to `encounter_charges` once per `(org, source_type, source_id)` — idempotent.

UI: `/staff/lab` worklist (All/Active/STAT/To release/Completed filters, per-order progress "x/y approved · n released", next-step hints; **New order** only appears for roles with `lab.order`) → `/staff/lab/orders/new` (encounter picker auto-selects outstanding tests for that patient and resets after creating an order) → `/staff/lab/orders/[id]` journey stepper with stage-gated forms. Inline stage feedback is scoped to the stage that produced it, so an old "Sample is now processing" notice never lingers next to approval controls.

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
- **Results review** lists every lab order and imaging order for the encounter with per-test values, flags, approval and release state (`Open lab order →` / `Open imaging order →`).
- **Send home & complete visit** completes the queue entry and encounter. It stays **disabled until every live lab item has an approved result and every imaging order has an approved final report**; the panel states how many investigations are still pending. A clinician completing on behalf of another clinician supplies an override reason.
- **Admit patient** links to the admission form pre-filled with the encounter, and remains available even while results are pending (inpatient workup can continue on the ward).
- Completing the visit triggers the completion guard (`requireInvestigationResultsBeforeCompletion`) as a server-side backstop, plus automatic charge capture/invoicing.

### 3.8a Inpatient stay (admission → ward → discharge)
- **Admission from a clinic visit** keeps the linked encounter open and converts it to `encounter_type = inpatient`; the outpatient queue entry moves to `completed` so the patient leaves the active queue without prematurely closing the encounter. The consultation charge and the first bed-day charge are captured at admission.
- **Direct admission** (Wards → New admission, no linked visit) creates an open inpatient encounter in the ward/facility department so ward vitals, notes, charges and discharge always have an encounter to attach to. If the facility has no active department, admission is rejected with a clear message.
- Only one active admission (`admitted` / `on_leave`) is allowed per encounter, and an encounter must belong to the same patient and not already be completed/cancelled.
- **Ward stay** (`/staff/wards/admissions/[id]`): active admissions show ward vitals (`triage.write`) and progress/admission notes (`clinical_note.write`) linked to the inpatient encounter, with recent entries listed. The bed stays `occupied` until discharge.
- **Discharge** (`admission.manage`): marks the admission `discharged` with `discharged_at`, frees the bed, charges any extra complete bed-days as one quantity-based `bed_day` charge (idempotent `source_id = admission id`), writes the discharge summary as a patient-visible `discharge` clinical note, completes the linked encounter (`ended_at` set, linked appointment moved to `completed`), and triggers auto-invoicing so the final invoice is issued and the patient notified. The visit then appears in the patient's `/portal/visits` summary with the discharge instructions.
- Ward completion at discharge does **not** apply the outpatient investigation guard — admitted patients can be discharged while final results are still pending.

### 3.9 Billing
- Charges accrue from encounters, lab orders, pharmacy dispensing.
- **Auto-invoicing** (Settings → Billing toggle, default ON): on encounter completion (including inpatient discharge) and nightly cron, pending charges group into an `issued` invoice per patient, an insurance claim is auto-created if a policy exists, and the patient is notified on all channels.
- Patient sees invoices + balance on `/portal/billing`, pays via configured mobile money, staff record payment → `partially_paid → paid`.
- **Payment methods** are enforced server-side: methods disabled in Settings → Billing are rejected even if posted directly, and MoMo initiation is blocked when `mobile_money` is disabled.
- **Refunds**: invoice detail lists completed payments with a **Refund** action (`billing.payment.create`). Refunding marks the payment `refunded`, restores the invoice balance and moves the invoice back to `partially_paid` / `issued` (or `paid` if still settled); refunding twice is blocked atomically and logged to `audit_logs`. Invoices with completed payments cannot be voided until those payments are refunded.
- **Receipts**: `/staff/billing/[id]/receipt` renders a printable receipt (organization/facility header, line items, totals, payments with status, balance, and the configured `receipt_footer`) from the invoice detail page.
- **MoMo settlement** is atomic (pending row claimed before posting) so browser polling and the cron reconciler cannot double-credit; the nightly auto-invoicing cron also reconciles pending MoMo requests older than 60s (`SUCCESSFUL → settle`, `FAILED/EXPIRED/REJECTED → failed`) for abandoned checkouts.
- **Insurance claims**: an issued invoice with an active, in-date policy auto-creates a claim for the policy/scheme coverage percentage of the invoice total. Approving validates the approved amount (defaults to claimed); recording an insurer payout validates against the approved outstanding, posts a completed `insurance` payment to the linked invoice (provider = scheme, reference = claim number), updates the invoice balance/status, and marks the claim `partially_paid` or `paid`. Invalid transitions (e.g. paying a denied claim twice) are rejected.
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
