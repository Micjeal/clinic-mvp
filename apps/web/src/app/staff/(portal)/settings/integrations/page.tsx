import { Mail, MessageSquare, HardDrive } from "lucide-react";
import { StaffAccessDenied } from "@/features/staff/components/access-denied";
import { StaffPageHeader, StaffSection } from "@/features/staff/components/staff-content";
import { AuthorizationError } from "@/server/errors";
import { getSettingsContext } from "@/server/services/settings.service";
import { SettingsBackLink } from "@/features/settings/components/settings-back-link";
import { isTransactionalEmailConfigured } from "@/server/services/email-delivery.service";
import { isSmsProviderConfigured } from "@/server/services/notification.service";

export const metadata = { title: "Integrations · Settings" };

export default async function IntegrationsSettingsPage() {
  let context;
  try {
    context = await getSettingsContext();
  } catch (error) {
    if (error instanceof AuthorizationError) return <StaffAccessDenied />;
    throw error;
  }

  const integrations = [
    { icon: Mail, name: "Transactional email", status: isTransactionalEmailConfigured() ? "Configured" : "Not configured", detail: isTransactionalEmailConfigured() ? "Resend credentials and sender are present. Delivery still needs an end-to-end test." : "Set RESEND_API_KEY and RESEND_FROM_EMAIL to send appointment and contact emails." },
    { icon: MessageSquare, name: "SMS delivery", status: isSmsProviderConfigured() ? "Configured" : "Not configured", detail: isSmsProviderConfigured() ? "The selected SMS provider credentials are present. Delivery still needs an end-to-end test." : "Set SMS_PROVIDER and its matching credentials to send SMS notifications." },
    { icon: HardDrive, name: "File storage", status: "Active", detail: "Supabase Storage hosts clinician photos and the organization logo." },
  ];

  return (
    <div className="staff-page">
      <SettingsBackLink />
      <StaffPageHeader
        eyebrow="Settings"
        title="Integrations"
        description="External service connection status. Secrets are never displayed — only whether a provider is configured."
      />
      <div className="staff-settings-integrations">
        {integrations.map((integration) => {
          const Icon = integration.icon;
          return (
            <article className="staff-panel staff-integration-card" key={integration.name}>
              <span className="staff-settings-card__icon"><Icon aria-hidden="true" /></span>
              <div>
                <strong>{integration.name}</strong>
                <p>{integration.detail}</p>
              </div>
              <span className={`staff-member-status ${integration.status === "Active" || integration.status === "Configured" ? "is-active" : "is-inactive"}`}>{integration.status}</span>
            </article>
          );
        })}
      </div>
      <StaffSection title="Data management" eyebrow="Exports & backups">
        <dl className="staff-settings-summary">
          <div><dt>Self-service export</dt><dd>Not available in this workspace</dd></div>
          <div><dt>Backups</dt><dd>Managed by Supabase — see your Supabase project backup settings</dd></div>
        </dl>
      </StaffSection>
    </div>
  );
}
