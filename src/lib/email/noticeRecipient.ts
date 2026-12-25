import { CONTACT_INFO } from "@/lib/store/contact";

/**
 * Where the Shei Hoise team's own notices go (new store, contact and demo forms).
 * Set NOTICE_EMAIL_TO to send them elsewhere; otherwise they go to the team's public contact address,
 * not to the Gmail account that sends the mail, which may be a different mailbox.
 */
export function getNoticeRecipient(): string {
  return process.env.NOTICE_EMAIL_TO?.trim() || CONTACT_INFO.email;
}
