import type { Metadata, Viewport } from "next";

import { clinicDescription, clinicName } from "@/lib/public-content";
import { getPublicOrganizationProfile } from "@/server/services/settings.service";
import "@/styles/globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const organization = await getPublicOrganizationProfile();
  const name = organization?.name || clinicName();
  return {
    title: {
      default: name,
      template: `%s | ${name}`,
    },
    description: organization?.description || clinicDescription(),
    icons: { icon: "/icons/icon-192.png", apple: "/icons/icon-192.png" },
    appleWebApp: { capable: true, statusBarStyle: "default", title: name },
  };
}

export const viewport: Viewport = {
  themeColor: "#0a6e70",
};

export default function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{if(window.localStorage.getItem('hospica.theme')==='dark'){document.documentElement.dataset.theme='dark';}}catch(e){}" }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
