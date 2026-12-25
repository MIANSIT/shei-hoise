import nodemailer from "nodemailer";
import { getNoticeRecipient } from "@/lib/email/noticeRecipient";
import { buildNoticeHtml, buildNoticeText, type AdminNoticeParams } from "@/lib/email/adminNoticeTemplate";

export interface ContactNoticeParams {
  fullName: string;
  email: string;
  companyName: string;
  phoneNumber: string;
  message: string;
  source: string;
}

/**
 * Tells the Shei Hoise team that someone filled in the contact or demo form.
 * Sent to the team's notice address; replying goes to the visitor.
 */
export async function sendContactAdminNotice(params: ContactNoticeParams): Promise<void> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    console.warn("⚠️ Contact notice skipped: GMAIL_USER or GMAIL_APP_PASSWORD not set.");
    return;
  }

  const notice: AdminNoticeParams = {
    badge: params.source === "demo_request" ? "Demo request" : "Contact form",
    title: `${params.fullName} wrote to you`,
    rows: [
      { label: "Name", value: params.fullName },
      { label: "Email", value: params.email, href: `mailto:${params.email}` },
      { label: "Phone", value: params.phoneNumber, href: `tel:${params.phoneNumber}` },
      { label: "Company", value: params.companyName },
    ],
    message: params.message || undefined,
    action: { label: `Reply to ${params.fullName}`, href: `mailto:${params.email}` },
  };

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"Shei Hoise" <${user}>`,
    to: getNoticeRecipient(),
    replyTo: params.email,
    subject: `New contact message — ${params.fullName} (${params.companyName})`,
    text: buildNoticeText(notice),
    html: buildNoticeHtml(notice),
  });
}
