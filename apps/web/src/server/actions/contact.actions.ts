"use server";

import { z } from "zod";
import { sendTransactionalEmail } from "@/server/services/email-delivery.service";
import { getPublicOrganizationProfile } from "@/server/services/settings.service";
import { site } from "@/config/site";

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  subject: z.string().trim().min(3).max(140),
  message: z.string().trim().min(10).max(5000),
});

export async function submitContactAction(_previous: unknown, formData: FormData) {
  // Low-friction honeypot. Real submissions should leave this field empty.
  if (String(formData.get("website") ?? "").trim()) return { success: "Your message has been received." };
  const parsed = contactSchema.safeParse({ name: formData.get("name"), email: formData.get("email"), subject: formData.get("subject"), message: formData.get("message") });
  if (!parsed.success) return { error: "Check your details and message, then try again." };
  try {
    const organization = await getPublicOrganizationProfile();
    const recipient = organization?.email || site.email;
    if (!recipient || recipient.includes("example.com")) return { error: "The clinic has not configured a contact inbox yet. Please call the clinic using the number above." };
    await sendTransactionalEmail({ to: recipient, replyTo: parsed.data.email, subject: `Website contact: ${parsed.data.subject}`, text: `From: ${parsed.data.name} <${parsed.data.email}>\n\n${parsed.data.message}` });
    return { success: "Your message was sent to the clinic. We will respond using the email address you provided." };
  } catch {
    return { error: "We could not send your message right now. Please use the clinic phone or email shown above." };
  }
}
