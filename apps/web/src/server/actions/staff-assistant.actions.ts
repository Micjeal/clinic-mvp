"use server";

import { requireStaff } from "@/server/auth/require-staff";

export type AssistantLink = { href: string; label: string; permission?: string };
export type AssistantReply = { reply: string; links: AssistantLink[] };

type Topic = { match: RegExp; reply: string; links: AssistantLink[] };

const topics: Topic[] = [
  {
    match: /\b(hi|hello|hey|good morning|good afternoon)\b/i,
    reply: "Hello! I'm the C-care assistant. Ask me how to do something — check in a patient, record vitals, release a lab result, raise an invoice, or find a report.",
    links: [],
  },
  {
    match: /appoint|book|schedule|reschedul/i,
    reply: "Appointments live under Daily operations. Reception handles front-desk check-in and walk-ins; Appointments lists every booking where you can confirm, assign a clinician, or update status.",
    links: [
      { href: "/staff/reception", label: "Reception", permission: "reception.checkin" },
      { href: "/staff/appointments", label: "Appointments", permission: "appointment.read" },
    ],
  },
  {
    match: /queue|waiting|patient flow|next patient/i,
    reply: "The Queue board shows every patient moving through care: Waiting for triage → In triage → Ready for clinician → With clinician, with wait times and stage actions.",
    links: [{ href: "/staff/queue", label: "Open queue", permission: "queue.read" }],
  },
  {
    match: /triage|vitals|chief complaint|acuity|priority|pain score|glucose|muac/i,
    reply: "Triage is where nursing records vitals (including pain score, blood glucose and MUAC), chief complaint and priority, then routes the patient to a clinician. Notes support SOAP format (Subjective/Objective/Assessment/Plan).",
    links: [{ href: "/staff/triage", label: "Open triage", permission: "triage.write" }],
  },
  {
    match: /lab|laboratory|test result|specimen|patholog/i,
    reply: "Laboratory orders flow: collect sample → process → enter result → approve → release to patient. The orders list shows live progress per test; releasing makes results visible on the patient portal.",
    links: [{ href: "/staff/lab", label: "Open laboratory", permission: "lab.read" }],
  },
  {
    match: /radio|imaging|x-?ray|scan|ultrasound|ct\b/i,
    reply: "Radiology orders are managed under Clinical → Radiology: schedule the scan, capture findings, write the report, then approve and release it to the patient.",
    links: [{ href: "/staff/radiology", label: "Open radiology", permission: "radiology.read" }],
  },
  {
    match: /pharm|prescription|dispens|drug|medication/i,
    reply: "Pharmacy shows active prescriptions awaiting dispensing. Open a prescription to dispense items — stock is deducted automatically and the patient is notified.",
    links: [{ href: "/staff/pharmacy", label: "Open pharmacy", permission: "prescription.read" }],
  },
  {
    match: /bill|invoice|payment|collect|revenue|money|ugx|receipt|mobile money/i,
    reply: "Billing lists all invoices with balances. Open one to record a payment (cash, mobile money, card or insurance). Invoices are generated automatically when encounters complete if auto-invoicing is enabled in Settings → Billing.",
    links: [
      { href: "/staff/billing", label: "Open billing", permission: "billing.read" },
      { href: "/staff/expenses", label: "Expenses", permission: "expenses.read" },
    ],
  },
  {
    match: /expense|supplies|utility|vendor|petty/i,
    reply: "Expenses is the operational ledger: record supplier bills, utilities, maintenance and stipends by category, then approve or mark paid. Totals feed the Summary cash position.",
    links: [{ href: "/staff/expenses", label: "Open expenses", permission: "expenses.read" }],
  },
  {
    match: /insur|claim|nhif|policy|cover/i,
    reply: "Insurance tracks patient policies and claims. Open a claim to submit, follow up with the insurer, or record approval/payment. Open claims also appear on the Reports dashboard.",
    links: [{ href: "/staff/insurance", label: "Open insurance", permission: "insurance.read" }],
  },
  {
    match: /patient|register|find patient|demographic|allerg/i,
    reply: "Patients is the master register — search by name, phone or patient number to open a record with demographics, vitals trends, encounters, prescriptions and documents.",
    links: [{ href: "/staff/patients", label: "Open patients", permission: "patient.read" }],
  },
  {
    match: /report|analytics|dashboard|summary|export|chart|aging/i,
    reply: "Reports is the executive dashboard: KPIs, volume charts, appointment status, live queue pipeline and AR aging for 7/30/90-day periods, with CSV export. Summary is the quicker daily digest.",
    links: [
      { href: "/staff/reports", label: "Open reports", permission: "reports.read" },
      { href: "/staff/summary", label: "Open summary" },
    ],
  },
  {
    match: /clinic work|task|worklist|follow.?up|to ?do/i,
    reply: "Clinic work is your live task feed — unassigned appointments, patients needing the next care step, lab/imaging items, prescriptions to dispense, unpaid invoices and open claims. Work top-down; the Active Work panel on the right mirrors it.",
    links: [{ href: "/staff/clinic-work", label: "Open clinic work" }],
  },
  {
    match: /ward|admission|inpatient|admit|bed|discharge/i,
    reply: "Wards manages admissions: admit a patient to a bed, record ward vitals and progress, then discharge — which can trigger the discharge summary and final invoice.",
    links: [{ href: "/staff/wards", label: "Open wards", permission: "ward.read" }],
  },
  {
    match: /inventory|stock|suppl|reorder|pharmacy stock/i,
    reply: "Inventory tracks stock levels by item and location. Low-stock items surface for reordering; movements are recorded automatically when pharmacy dispenses or procurement receives goods.",
    links: [{ href: "/staff/inventory", label: "Open inventory", permission: "inventory.read" }],
  },
  {
    match: /hr|staff schedule|roster|leave|shift|employee/i,
    reply: "Staff scheduling under People covers rosters, shifts and leave. Staff profiles (registration numbers, roles, specialisations) are managed under Administration → Staff.",
    links: [
      { href: "/staff/hr", label: "Staff scheduling", permission: "hr.read" },
      { href: "/staff/users", label: "Staff admin", permission: "staff.manage" },
    ],
  },
  {
    match: /theatre|surgery|theater|operation/i,
    reply: "Theatre manages surgical cases: schedule into a theatre slot, run the pre-op checklist, record the operation and post-op notes.",
    links: [{ href: "/staff/theatre", label: "Open theatre", permission: "theatre.read" }],
  },
  {
    match: /blood|transfusion|donor/i,
    reply: "Blood bank tracks donations, cross-matches and issue of blood products to patients, with compatibility checks before release.",
    links: [{ href: "/staff/bloodbank", label: "Open blood bank", permission: "bloodbank.read" }],
  },
  {
    match: /mortuary|death|deceased/i,
    reply: "Mortuary registers deaths, manages releases and keeps custody records for the facility.",
    links: [{ href: "/staff/mortuary", label: "Open mortuary", permission: "mortuary.read" }],
  },
  {
    match: /equipment|device|maintenance|calibrat/i,
    reply: "Equipment logs medical devices with service schedules, breakdowns and calibration due dates.",
    links: [{ href: "/staff/equipment", label: "Open equipment", permission: "equipment.read" }],
  },
  {
    match: /transport|ambulance|transfer/i,
    reply: "Transport coordinates ambulance and patient transfers between facilities with trip status tracking.",
    links: [{ href: "/staff/transport", label: "Open transport", permission: "transport.read" }],
  },
  {
    match: /procure|purchase|supplier|po\b|order supplies/i,
    reply: "Procurement handles purchase orders to suppliers: raise an order, receive goods into inventory, and track supplier invoices for payment.",
    links: [{ href: "/staff/procurement", label: "Open procurement", permission: "procurement.read" }],
  },
  {
    match: /setting|config|facility|department|service catalog|profile|password|account/i,
    reply: "Settings → Administration covers organization profile, facilities, departments, service catalog, staff roles and billing preferences (including auto-invoicing and mobile-money instructions). Change your password under Account → Change password.",
    links: [
      { href: "/staff/settings", label: "Open settings", permission: "settings.manage" },
      { href: "/staff/facilities", label: "Facilities", permission: "facility.manage" },
      { href: "/staff/change-password", label: "Change password" },
    ],
  },
  {
    match: /help|support|contact|problem|error|bug|not working|stuck/i,
    reply: "For anything broken, note the page you were on and what you clicked, then raise it with your administrator. You can also visit the public Help & Contact page for support channels.",
    links: [{ href: "/", label: "Help & contact" }],
  },
];

const fallback: AssistantReply = {
  reply: "I can help with day-to-day clinic work — try asking about appointments, the queue, triage vitals, lab or imaging orders, pharmacy dispensing, billing and payments, insurance claims, patients, wards, inventory, staff scheduling, or reports.",
  links: [
    { href: "/staff/clinic-work", label: "Clinic work" },
    { href: "/staff/reports", label: "Reports", permission: "reports.read" },
    { href: "/staff/queue", label: "Queue", permission: "queue.read" },
  ],
};

const llmConfig = () => {
  const apiKey = process.env.AI_API_KEY ?? process.env.OPENAI_API_KEY ?? "";
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (process.env.AI_BASE_URL ?? "https://api.openai.com/v1").replace(/\/+$/, ""),
    model: process.env.AI_MODEL ?? "gpt-4o-mini",
  };
};

const systemPrompt = `You are the C-care clinic staff portal assistant. Answer staff questions about using the system in plain text only — no markdown, no bold, no headers, no bullet symbols. Keep answers to 2-4 short sentences.

Be precise about where things live — only describe steps you are confident about from the module facts below; if unsure of exact clicks, point to the module instead of inventing UI steps.

Modules and paths: Dashboard /staff, Summary /staff/summary, Clinic work /staff/clinic-work, Reception /staff/reception, Queue /staff/queue, Triage /staff/triage, Appointments /staff/appointments, Billing /staff/billing, Expenses /staff/expenses, Insurance /staff/insurance, Laboratory /staff/lab, Radiology /staff/radiology, Pharmacy /staff/pharmacy, Inventory /staff/inventory, Wards /staff/wards, Patients /staff/patients, Staff scheduling /staff/hr, Theatre /staff/theatre, Blood bank /staff/bloodbank, Mortuary /staff/mortuary, Equipment /staff/equipment, Transport /staff/transport, Procurement /staff/procurement, Reports /staff/reports, Staff admin /staff/users, Facilities /staff/facilities, Departments /staff/departments, Services /staff/services, Settings /staff/settings.

Key facts: invoices auto-generate when encounters complete (if enabled in Settings > Billing); lab orders are worked on the lab order page — collect sample, process, enter result, approve, then use Release to patient to make results visible on the patient portal; vitals include pain score, blood glucose and MUAC; clinical notes support SOAP format; mobile-money instructions are configured in Settings > Billing; the right-side Active Work panel tracks clinic work items.

If the question is off-topic or you don't know, say so briefly and suggest what you can help with. Never invent policies, dosages or clinical advice — direct clinical questions to the care team.`;

async function llmReply(message: string): Promise<AssistantReply | null> {
  const config = llmConfig();
  if (!config) return null;
  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${config.apiKey}` },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.3,
        max_tokens: 350,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: message },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return null;
    const data = await response.json() as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return null;
    const plain = text
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/^#{1,6}\s*/gm, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    return plain ? { reply: plain, links: [] } : null;
  } catch {
    return null;
  }
}

export async function staffAssistantAction(message: string): Promise<AssistantReply> {
  await requireStaff();
  const text = message.trim();
  if (!text) return { reply: "Ask me how to do something — e.g. \"how do I release a lab result\" or \"where do I record a payment\".", links: [] };
  const llm = await llmReply(text);
  if (llm) return llm;
  for (const topic of topics) {
    if (topic.match.test(text)) return { reply: topic.reply, links: topic.links };
  }
  return fallback;
}
