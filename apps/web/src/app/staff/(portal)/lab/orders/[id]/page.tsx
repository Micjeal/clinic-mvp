import { notFound } from "next/navigation";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { getLabOrder } from "@/server/services/lab.service";
import { requirePermission } from "@/server/permissions/require-permission";
import { Permissions } from "@clinic/permissions";
import { AuthorizationError, NotFoundError } from "@/server/errors";
import { ApproveAndReleaseButton, ApproveResultButton, LabItemActions, LabResultForm, ReleaseResultButton } from "@/features/lab/components/lab-workspace";
import { NotifyDoctorButton } from "@/features/lab/components/notify-doctor-button";
import {
  ITEM_STAGE_LABEL,
  firstResult,
  hasResultValue,
  itemStage,
  orderProgress,
  orderStage,
  orderStatusLabel,
  resultDisplayValue,
  type LabItemStage,
} from "@/lib/lab-workflow";
import Link from "next/link";
import { CalendarClock, FlaskConical, StickyNote } from "lucide-react";

export const metadata = { title: "Lab order" };

const STAGE_STATUS: Record<LabItemStage, string> = {
  collect: "Awaiting sample",
  process: "Sample collected",
  result: "Processing",
  approve: "Result entered",
  release: "Awaiting release",
  done: "Released",
  cancelled: "Cancelled",
};

type ResultRow = {
  id: string;
  result_value: string | null;
  unit: string | null;
  reference_range: string | null;
  abnormal_flag: string | null;
  result_text: string | null;
  resulted_at: string | null;
  approved_at: string | null;
  patient_visible: boolean;
};

type OrderItem = {
  id: string;
  status: string;
  specimen_id: string | null;
  lab_tests: { id: string; code: string; name: string; specimen_type: string | null; default_unit: string | null; reference_range_text: string | null } | null;
  lab_results: ResultRow | ResultRow[] | null;
};

const JOURNEY = ["Ordered", "Sample", "Result", "Approved", "Released"] as const;

function journeyState(progress: ReturnType<typeof orderProgress>) {
  return [
    true,
    progress.stage !== "collect",
    progress.total > 0 && progress.entered >= progress.total,
    progress.complete,
    progress.fullyReleased,
  ];
}

function stageClass(stage: LabItemStage) {
  if (stage === "done") return "is-done";
  if (stage === "cancelled") return "is-cancelled";
  return "is-active";
}

export default async function LabOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let order;
  try {
    order = await getLabOrder(id);
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const patient = order.patients as { first_name?: string; last_name?: string; patient_number?: string } | null;
  const items = (order.lab_order_items ?? []) as unknown as OrderItem[];
  const canWrite = await requirePermission(Permissions.LAB_RESULT_WRITE).then(() => true).catch(() => false);
  const canApprove = await requirePermission(Permissions.LAB_RESULT_APPROVE).then(() => true).catch(() => false);

  const progress = orderProgress(order);
  const stage = orderStage(order);
  const statusLabel = orderStatusLabel(order);
  const journey = journeyState(progress);
  const currentStep = Math.max(0, journey.findIndex((done) => !done) === -1 ? JOURNEY.length - 1 : journey.findIndex((done) => !done));
  const notified = Boolean((order as { clinician_notified_at?: string | null }).clinician_notified_at);

  return (
    <div className="staff-page lab-order-detail-page">
      <div className="staff-page-heading staff-page-heading--doctor lab-order-heading">
        <div className="staff-doctor-avatar lab-order-heading__icon" aria-hidden="true"><FlaskConical size={26} /></div>
        <div className="doctor-identity-copy">
          <p className="eyebrow">Clinical · Laboratory · Order</p>
          <h1>{patient ? `${patient.first_name} ${patient.last_name}` : "Lab order"}</h1>
          <div className="doctor-identity-meta lab-order-meta">
            <span className="lab-order-meta__chip">{patient?.patient_number ?? "—"}</span>
            <span className={`lab-order-meta__chip lab-order-meta__chip--${order.priority}`}>{order.priority.toUpperCase()}</span>
            <span className={`lab-order-meta__chip lab-order-status-chip lab-order-status-chip--${stage === "cancelled" ? "cancelled" : progress.fullyReleased ? "released" : progress.complete ? "approved" : "active"}`}>{statusLabel}</span>
            <span className="lab-order-meta__chip"><CalendarClock size={12} aria-hidden="true" /> {new Date(order.ordered_at).toLocaleString("en-UG")}</span>
          </div>
        </div>
        <div className="staff-page-heading__actions">
          <div className="lab-order-heading__buttons">
            {canWrite && (notified || progress.entered > 0) ? <NotifyDoctorButton kind="lab" notified={notified} orderId={order.id} /> : null}
            <Link className="btn btn--secondary" href="/staff/lab">← Back</Link>
          </div>
        </div>
      </div>

      {order.clinical_notes ? <div className="lab-order-notes"><StickyNote size={15} aria-hidden="true" /><p>{order.clinical_notes}</p></div> : null}

      <section className="staff-panel lab-order-progress-panel">
        <div className="lab-order-progress-panel__row">
          <ol className="lab-order-journey" aria-label="Order journey">
            {JOURNEY.map((label, index) => (
              <li className={`${journey[index] ? "is-done" : ""}${index === currentStep && !journey[index] ? " is-current" : ""}${index === currentStep && journey[index] ? " is-current" : ""}`} key={label}>
                <span aria-hidden="true">{journey[index] ? "✓" : index + 1}</span>
                <em>{label}</em>
              </li>
            ))}
          </ol>
          <div className="lab-order-progress">
            <span className="lab-order-progress__bar" aria-hidden="true"><i style={{ width: `${progress.percent}%` }} /></span>
            <em>{progress.approved} of {progress.total} result{progress.total === 1 ? "" : "s"} approved · {progress.released} released</em>
          </div>
        </div>
        <div className="lab-order-next-step">
          <span>Next step</span>
          <strong>{stage === "cancelled" ? "Order cancelled" : stage === "done" ? "All results released" : ITEM_STAGE_LABEL[stage]}</strong>
          <p>
            {stage === "collect" ? "Collect each sample, then start processing." : null}
            {stage === "process" ? "Mark the sample as processing, then enter the result." : null}
            {stage === "result" ? "Enter a value or comment for every test. Blank results cannot be saved." : null}
            {stage === "approve" ? "Results are entered and waiting for a reviewer to approve them." : null}
            {stage === "release" ? "Approved results can now be released to the patient portal." : null}
            {stage === "done" ? "Nothing further is required for this order." : null}
            {stage === "cancelled" ? "This order is no longer active." : null}
          </p>
        </div>
      </section>

      <section className="staff-panel lab-order-panel">
        <div className="staff-panel__header"><h2>Ordered tests</h2><span className="staff-table-sub">{items.length} item{items.length === 1 ? "" : "s"}</span></div>
        {items.length === 0 ? <p className="staff-table-empty">No tests on this order.</p> : (
          <div className="lab-test-list">
            {items.map((item) => {
              const test = item.lab_tests;
              const result = firstResult(item);
              const itemStageValue = itemStage(item);
              const approved = Boolean(result?.approved_at);
              const resultVisible = Boolean(result?.patient_visible);
              const cancelled = item.status === "cancelled";
              const showForm = !cancelled && canWrite && (itemStageValue === "result" || itemStageValue === "approve");
              const meta = [test?.specimen_type, test?.default_unit, test?.reference_range_text ? `Ref: ${test.reference_range_text}` : null].filter(Boolean).join(" · ");
              const displayValue = resultDisplayValue(result);
              return (
                <article className={`lab-test-card${cancelled ? " is-cancelled" : ""} ${stageClass(itemStageValue)}`} key={item.id}>
                  <header className="lab-test-card__head">
                    <div className="lab-test-card__title">
                      <span className="lab-order-code">{test?.code ?? "—"}</span>
                      <div className="lab-test-card__name">
                        <strong>{test?.name ?? "Test"}</strong>
                        {meta ? <small>{meta}</small> : null}
                      </div>
                    </div>
                    <span className={`lab-test-status lab-test-status--${item.status}`}>{STAGE_STATUS[itemStageValue]}</span>
                  </header>

                  {result ? (
                    <div className="lab-result-summary">
                      <div className="lab-result-summary__value">
                        {displayValue ? <strong>{displayValue}</strong> : <strong className="lab-result-summary__empty">No value</strong>}
                        {result.reference_range ? <span className="lab-result-summary__meta">Ref: {result.reference_range}</span> : null}
                        {result.abnormal_flag ? <span className={`lab-flag lab-flag--${result.abnormal_flag.toLowerCase()}`}>{result.abnormal_flag}</span> : hasResultValue(result) ? <span className="lab-flag lab-flag--normal">Normal</span> : null}
                      </div>
                      <div className="lab-result-summary__badges">
                        {approved ? <span className="lab-flag lab-flag--normal lab-flag--approved">Approved</span> : <span className="lab-flag lab-flag--pending">Pending approval</span>}
                        {approved ? (resultVisible ? <span className="lab-flag lab-flag--released">Visible to patient</span> : <span className="lab-flag lab-flag--hidden">Hidden from patient</span>) : null}
                      </div>
                      {result.result_text ? <p className="lab-result-summary__notes">{result.result_text}</p> : null}
                    </div>
                  ) : !cancelled ? <p className="lab-test-card__pending">{ITEM_STAGE_LABEL[itemStageValue]} — no result entered yet.</p> : null}

                  {showForm ? (
                    <LabResultForm
                      itemId={item.id}
                      orderId={order.id}
                      patientId={order.patient_id}
                      referenceRange={test?.reference_range_text ?? null}
                      result={result as never}
                      stage={itemStageValue}
                      unit={test?.default_unit ?? null}
                    />
                  ) : null}

                  <footer className="lab-test-card__actions">
                    <LabItemActions canWrite={canWrite} itemId={item.id} orderId={order.id} stage={itemStageValue} />
                    {canApprove && itemStageValue === "approve" && result?.id ? (
                      <>
                        <ApproveAndReleaseButton orderId={order.id} resultId={result.id} />
                        <ApproveResultButton orderId={order.id} resultId={result.id} />
                      </>
                    ) : null}
                    {canApprove && result?.id && result.approved_at && (itemStageValue === "release" || itemStageValue === "done") ? (
                      <ReleaseResultButton orderId={order.id} resultId={result.id} visible={itemStageValue === "done" || resultVisible} />
                    ) : null}
                    <span className="lab-test-card__hint">{ITEM_STAGE_LABEL[itemStageValue]}</span>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
