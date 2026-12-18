/**
 * The social platforms a store can link to. Adding one is a single entry here
 * plus its icon in SocialIcon.tsx — no database change, because links are
 * stored as a list (store_social_media.links).
 */

export const SOCIAL_PLATFORM_KEYS = [
  "facebook",
  "instagram",
  "tiktok",
  "youtube",
  "x",
  "linkedin",
  "pinterest",
  "telegram",
  "whatsapp",
  "website",
  "other",
] as const;

export type SocialPlatformKey = (typeof SOCIAL_PLATFORM_KEYS)[number];

export interface SocialPlatformInfo {
  readonly key: SocialPlatformKey;
  readonly label: string;
  /** Brand colour, used for the icon tile and on hover. */
  readonly color: string;
  readonly placeholder: string;
}

export const SOCIAL_PLATFORMS: readonly SocialPlatformInfo[] = [
  { key: "facebook", label: "Facebook", color: "#1877F2", placeholder: "https://facebook.com/your-page" },
  { key: "instagram", label: "Instagram", color: "#E4405F", placeholder: "https://instagram.com/your-handle" },
  { key: "tiktok", label: "TikTok", color: "#111111", placeholder: "https://tiktok.com/@your-handle" },
  { key: "youtube", label: "YouTube", color: "#FF0000", placeholder: "https://youtube.com/@your-channel" },
  { key: "x", label: "X / Twitter", color: "#111111", placeholder: "https://x.com/your-handle" },
  { key: "linkedin", label: "LinkedIn", color: "#0A66C2", placeholder: "https://linkedin.com/company/your-name" },
  { key: "pinterest", label: "Pinterest", color: "#E60023", placeholder: "https://pinterest.com/your-name" },
  { key: "telegram", label: "Telegram", color: "#26A5E4", placeholder: "https://t.me/your-channel" },
  { key: "whatsapp", label: "WhatsApp channel", color: "#25D366", placeholder: "https://whatsapp.com/channel/..." },
  { key: "website", label: "Website", color: "#475569", placeholder: "https://your-website.com" },
  { key: "other", label: "Other link", color: "#64748B", placeholder: "https://..." },
];

const PLATFORM_BY_KEY: ReadonlyMap<SocialPlatformKey, SocialPlatformInfo> = new Map(
  SOCIAL_PLATFORMS.map((p) => [p.key, p]),
);

export function getPlatform(key: SocialPlatformKey): SocialPlatformInfo {
  return PLATFORM_BY_KEY.get(key) ?? SOCIAL_PLATFORMS[SOCIAL_PLATFORMS.length - 1];
}

export interface SocialLink {
  platform: SocialPlatformKey;
  url: string;
  /** Only used for "other": the name the owner gave the link, e.g. "Daraz shop". */
  label?: string;
}

/** What to show next to the icon: the platform name, or the owner's own name for "other". */
export function socialLinkName(link: SocialLink): string {
  if (link.platform === "other" && link.label?.trim()) return link.label.trim();
  return getPlatform(link.platform).label;
}

export const MAX_SOCIAL_LINKS = 15;
const MAX_LABEL_LENGTH = 30;
const MAX_URL_LENGTH = 500;

function isPlatformKey(value: unknown): value is SocialPlatformKey {
  return typeof value === "string" && (SOCIAL_PLATFORM_KEYS as readonly string[]).includes(value);
}

/** Accepts only http(s) links; anything else (javascript:, data:, ...) is dropped. */
export function normalizeSocialUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value || value.length > MAX_URL_LENGTH) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Cleans a list coming from the database or a form: known platforms, safe URLs, no empties, capped. */
export function cleanSocialLinks(input: unknown): SocialLink[] {
  if (!Array.isArray(input)) return [];
  const out: SocialLink[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (!isPlatformKey(row.platform) || typeof row.url !== "string") continue;
    const url = normalizeSocialUrl(row.url);
    if (!url) continue;
    const label =
      row.platform === "other" && typeof row.label === "string"
        ? row.label.trim().slice(0, MAX_LABEL_LENGTH)
        : undefined;
    out.push({ platform: row.platform, url, ...(label ? { label } : {}) });
    if (out.length >= MAX_SOCIAL_LINKS) break;
  }
  return out;
}

/** The row as stored: the new list plus the four old columns. */
export interface SocialRow {
  links?: unknown;
  facebook_link?: string | null;
  instagram_link?: string | null;
  twitter_link?: string | null;
  youtube_link?: string | null;
}

/** The list to show: the saved list, or — for stores that never saved one — what the old columns hold. */
export function socialLinksFromRow(row: SocialRow | null | undefined): SocialLink[] {
  if (!row) return [];
  if (Array.isArray(row.links)) return cleanSocialLinks(row.links);
  const legacy: Array<[SocialPlatformKey, string | null | undefined]> = [
    ["facebook", row.facebook_link],
    ["instagram", row.instagram_link],
    ["x", row.twitter_link],
    ["youtube", row.youtube_link],
  ];
  return cleanSocialLinks(
    legacy.filter(([, url]) => !!url?.trim()).map(([platform, url]) => ({ platform, url })),
  );
}

/** The four old columns, kept in step with the list so older code paths still see them. */
export function legacyColumnsFromLinks(links: SocialLink[]): {
  facebook_link: string | null;
  instagram_link: string | null;
  twitter_link: string | null;
  youtube_link: string | null;
} {
  const first = (platform: SocialPlatformKey) => links.find((l) => l.platform === platform)?.url ?? null;
  return {
    facebook_link: first("facebook"),
    instagram_link: first("instagram"),
    twitter_link: first("x"),
    youtube_link: first("youtube"),
  };
}
