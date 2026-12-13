import { Baby, Bone, HeartPulse, PersonStanding, Sparkles, Stethoscope, Venus } from "lucide-react";

function ToothIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="24" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24" width="24">
      <path d="M7.5 3.5c-1.9.2-3 1.4-3 3.4 0 1.9.5 3.7 1.1 5.4.7 2.1 1 5.4 1 7.6 0 1.3.8 2.1 2 2.1s1.9-.8 1.9-2.1c0-2.2.3-5.5 1-7.7.6-1.7 1.1-3.5 1.1-5.4 0-2-1.1-3.2-3-3.4-.8 0-1.2.4-2.1.4s-1.3-.4-2.1-.4Z" />
      <path d="M9.6 9.2v3M14.4 9.2v3" />
    </svg>
  );
}

export function DepartmentIcon({ name }: { name: string }) {
  const normalizedName = name.toLowerCase();
  if (normalizedName.includes("pediatric")) return <Baby aria-hidden="true" />;
  if (normalizedName.includes("women")) return <Venus aria-hidden="true" />;
  if (normalizedName.includes("dental") || normalizedName.includes("oral") || normalizedName.includes("teeth")) return <ToothIcon />;
  if (normalizedName.includes("physio") || normalizedName.includes("rehab")) return <PersonStanding aria-hidden="true" />;
  if (normalizedName.includes("ortho")) return <Bone aria-hidden="true" />;
  if (normalizedName.includes("card")) return <HeartPulse aria-hidden="true" />;
  if (normalizedName.includes("lab") || normalizedName.includes("diagnos")) return <Sparkles aria-hidden="true" />;
  return <Stethoscope aria-hidden="true" />;
}
