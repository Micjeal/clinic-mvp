import { CookieConsent } from "@/components/layout/cookie-consent";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <main id="main-content">{children}</main>
      <CookieConsent />
    </>
  );
}
