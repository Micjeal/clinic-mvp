import type { MetadataRoute } from "next";
import { getPublicOrganizationProfile } from "@/server/services/settings.service";
import { clinicName } from "@/lib/public-content";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const organization = await getPublicOrganizationProfile().catch(() => null);
  const name = organization?.name || clinicName();
  return {
    name: `${name} Patient Portal`,
    short_name: name,
    description: organization?.description || "Book appointments, view results and pay bills.",
    start_url: "/portal",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#0a6e70",
    icons: [
      { src: "/icons/hospica-logo.jpeg", sizes: "any", type: "image/jpeg", purpose: "any" },
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
