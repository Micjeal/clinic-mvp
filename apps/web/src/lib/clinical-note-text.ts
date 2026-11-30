export type SoapNoteFields = {
  content?: string | null;
  subjective?: string | null;
  objective?: string | null;
  assessment?: string | null;
  plan?: string | null;
};

const SOAP_LABELS = [
  ["Subjective", "subjective"],
  ["Objective", "objective"],
  ["Assessment", "assessment"],
  ["Plan", "plan"],
] as const;

export function clinicalNoteText(note: SoapNoteFields): string {
  const soap = SOAP_LABELS
    .map(([label, key]): readonly [string, string | undefined] => [label, note[key]?.trim()])
    .filter((entry): entry is readonly [string, string] => Boolean(entry[1]));
  const parts: string[] = [];
  if (soap.length) parts.push(soap.map(([label, value]) => `${label}: ${value}`).join("\n"));
  const content = note.content?.trim();
  if (content) parts.push(content);
  return parts.join("\n\n");
}
