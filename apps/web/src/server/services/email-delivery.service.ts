import "server-only";

export function isTransactionalEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
}

export async function sendTransactionalEmail(input: { to: string; subject: string; text: string; replyTo?: string | null }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error("Transactional email is not configured.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [input.to], subject: input.subject, text: input.text, ...(input.replyTo ? { reply_to: input.replyTo } : {}) }),
  });
  if (!response.ok) throw new Error(`Email provider rejected the message (${response.status}).`);
  return response.json() as Promise<{ id?: string }>;
}
