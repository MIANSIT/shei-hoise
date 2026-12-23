import nodemailer from "nodemailer";

export interface ContactNoticeParams {
  fullName: string;
  email: string;
  companyName: string;
  phoneNumber: string;
  message: string;
  source: string;
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * Tells the Shei Hoise team (the same Gmail account that sends our mail) that someone
 * filled in the contact or demo form. Sent to ourselves; replying goes to the visitor.
 */
export async function sendContactAdminNotice(params: ContactNoticeParams): Promise<void> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass) {
    console.warn("⚠️ Contact notice skipped: GMAIL_USER or GMAIL_APP_PASSWORD not set.");
    return;
  }

  const lines = [
    `Name: ${params.fullName}`,
    `Email: ${params.email}`,
    `Phone: ${params.phoneNumber}`,
    `Company: ${params.companyName}`,
    `Form: ${params.source}`,
    "",
    params.message ? `Message: ${params.message}` : "",
  ].filter((line, index, all) => line || index < all.length - 1);

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"Shei Hoise" <${user}>`,
    to: user,
    replyTo: params.email,
    subject: `New contact message — ${params.fullName} (${params.companyName})`,
    text: ["Someone filled in the contact form.", "", ...lines].join("\n"),
    html: `<p>Someone filled in the contact form.</p><p>${lines
      .map((line) => escapeHtml(line))
      .join("<br />")}</p>`,
  });
}
