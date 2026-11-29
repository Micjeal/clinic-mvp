import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { StaffPageHeader, StaffSection } from "@/features/staff/components/staff-content";
import { SettingsForm } from "@/features/settings/components/settings-form";
import { AuthorizationError } from "@/server/errors";
import { getSettingsContext } from "@/server/services/settings.service";
import { updateNotificationSettingsAction } from "@/server/actions/settings.actions";
import { SettingsBackLink } from "@/features/settings/components/settings-back-link";
import { isTransactionalEmailConfigured } from "@/server/services/email-delivery.service";
import { isSmsProviderConfigured } from "@/server/services/notification.service";

export const metadata = { title: "Notifications · Settings" };

export default async function NotificationSettingsPage() {
  let context;
  try {
    context = await getSettingsContext();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }
  const s = context.effective;

  return (
    <div className="staff-page">
      <SettingsBackLink />
      <StaffPageHeader
        eyebrow="Settings"
        title="Notifications"
        description="Control which delivery channels patients and staff can receive. Toggles take effect immediately for new notifications."
      />
      <StaffSection title="Delivery providers" eyebrow="Channels">
        <dl className="staff-settings-summary">
          <div><dt>In-app inbox</dt><dd>Available — stored in the patient portal</dd></div>
          <div><dt>Email provider</dt><dd>{isTransactionalEmailConfigured() ? "Resend configured; delivery still requires an end-to-end check" : "Not configured — set RESEND_API_KEY and RESEND_FROM_EMAIL"}</dd></div>
          <div><dt>SMS provider</dt><dd>{isSmsProviderConfigured() ? "Provider credentials present; delivery still requires an end-to-end check" : "Not configured — set SMS_PROVIDER and provider credentials"}</dd></div>
          <div><dt>Reminder scheduler</dt><dd>{process.env.CRON_SECRET ? "CRON_SECRET is present; confirm the Vercel cron is deployed and invokes successfully" : "CRON_SECRET is missing; scheduled reminder requests will be rejected"}</dd></div>
        </dl>
      </StaffSection>
      <div className="staff-form-page">
        <SettingsForm
          action={updateNotificationSettingsAction}
          cancelHref="/staff/settings"
          sections={[
            {
              eyebrow: "Channels",
              title: "Delivery channels",
              fields: [
                { name: "in_app_notifications_enabled", label: "In-app notifications", type: "checkbox", defaultValue: s.in_app_notifications_enabled, hint: "Patient portal inbox messages for appointment events." },
                { name: "email_notifications_enabled", label: "Email notifications", type: "checkbox", defaultValue: s.email_notifications_enabled, hint: "Queues email delivery. Requires a configured email provider to actually send." },
                { name: "sms_notifications_enabled", label: "SMS notifications", type: "checkbox", defaultValue: s.sms_notifications_enabled, hint: "Text messages for appointment events. Requires SMS_PROVIDER credentials in the environment." },
              ],
            },
            {
              eyebrow: "Reminders",
              title: "Appointment reminders",
              description: "The scheduled reminder job records patient inbox notices and independently retries configured email/SMS channels. Confirm the cron deployment and delivery in production.",
              fields: [
                { name: "appointment_reminders_enabled", label: "Send appointment reminders", type: "checkbox", defaultValue: s.appointment_reminders_enabled },
                { name: "reminder_hours_before", label: "Remind hours before appointment", type: "number", min: 1, max: 168, defaultValue: s.reminder_hours_before, hint: "Each appointment is reminded once, inside this window." },
              ],
            },
          ]}
        />
      </div>
    </div>
  );
}
