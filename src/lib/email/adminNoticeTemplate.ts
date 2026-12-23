/** One line of an admin notice: a label and a value, optionally a link (mailto:, tel:). */
export interface NoticeRow {
  label: string;
  value: string;
  href?: string;
}

export interface AdminNoticeParams {
  /** Small coloured tag above the title, such as "New store". */
  badge: string;
  title: string;
  rows: readonly NoticeRow[];
  /** A visitor's own words, shown in a quoted box under the rows. */
  message?: string;
  /** Button under the card, such as "Reply to Samin". */
  action?: { label: string; href: string };
}

export const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Plain-text twin of the notice, for mail apps that do not show HTML. */
export function buildNoticeText({ title, rows, message }: AdminNoticeParams): string {
  return [
    title,
    "",
    ...rows.map((row) => `${row.label}: ${row.value}`),
    message ? `\nMessage:\n${message}` : "",
  ]
    .filter((line, index) => line || index === 1)
    .join("\n");
}

/** The shared look of every "tell the Shei Hoise team" email: green header, tidy rows, one button. */
export function buildNoticeHtml({ badge, title, rows, message, action }: AdminNoticeParams): string {
  const rowHtml = rows
    .map((row) => {
      const value = row.href
        ? `<a href="${escapeHtml(row.href)}" style="color:#047857;text-decoration:none;font-weight:600;">${escapeHtml(row.value)}</a>`
        : `<span style="font-weight:600;color:#111827;">${escapeHtml(row.value)}</span>`;
      return `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em;width:38%;vertical-align:top;">${escapeHtml(row.label)}</td>
        <td style="padding:10px 0;border-bottom:1px solid #f3f4f6;font-size:14px;line-height:1.5;word-break:break-word;">${value}</td>
      </tr>`;
    })
    .join("");

  const messageHtml = message
    ? `<p style="margin:24px 0 8px;font-size:12px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em;">Message</p>
       <div style="background:#f0fdf4;border-left:4px solid #16a34a;border-radius:8px;padding:14px 16px;font-size:14px;line-height:1.6;color:#1f2937;white-space:pre-wrap;">${escapeHtml(message)}</div>`
    : "";

  const actionHtml = action
    ? `<table cellpadding="0" cellspacing="0" style="margin-top:28px;"><tr><td style="border-radius:8px;background:#16a34a;">
         <a href="${escapeHtml(action.href)}" style="display:inline-block;padding:12px 26px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(action.label)}</a>
       </td></tr></table>`
    : "";

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#111827;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px;"><tr><td align="center">
    <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.08);">
      <tr><td style="background:#16a34a;padding:22px 28px;">
        <span style="display:inline-block;background:rgba(255,255,255,.2);color:#ffffff;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;padding:4px 10px;border-radius:999px;">${escapeHtml(badge)}</span>
        <h1 style="margin:12px 0 0;font-size:21px;line-height:1.3;color:#ffffff;">${escapeHtml(title)}</h1>
      </td></tr>
      <tr><td style="padding:12px 28px 30px;">
        <table width="100%" cellpadding="0" cellspacing="0">${rowHtml}</table>
        ${messageHtml}
        ${actionHtml}
      </td></tr>
      <tr><td style="padding:14px 28px;background:#f9fafb;border-top:1px solid #e5e7eb;font-size:12px;color:#9ca3af;">Shei Hoise team notice</td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}
