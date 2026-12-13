import {
  MONEY_KEYS,
  YES_NO,
  fieldLabel,
  isDateKey,
  valueWord,
  type ActivityLang,
} from "@/lib/activity/activityText";

/** One readable line of an entry's details; lines can nest (before / after, payments, ...). */
export interface DetailLine {
  label: string;
  value?: string;
  children?: DetailLine[];
}

/** Names for the ids an entry mentions, looked up on the server. */
export interface ActivityRefNames {
  suppliers: Readonly<Record<string, string>>;
  customers: Readonly<Record<string, string>>;
  plans: Readonly<Record<string, string>>;
}

export const NO_REF_NAMES: ActivityRefNames = { suppliers: {}, customers: {}, plans: {} };

export interface RefIds {
  suppliers: string[];
  customers: string[];
  plans: string[];
}

export interface DetailContext {
  lang: ActivityLang;
  /** Currency symbol shown before amounts. */
  currency: string;
  /** Names for ids that appear in details. */
  names: ActivityRefNames;
  branchName: (branchId: string) => string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_DEPTH = 3;
const MAX_ITEMS = 12;
const MAX_TEXT = 200;

/** Every supplier, customer and plan id in an entry's details, so their names can be looked up together. */
export function collectRefIds(details: Record<string, unknown> | null): RefIds {
  const found = { suppliers: new Set<string>(), customers: new Set<string>(), plans: new Set<string>() };
  const walk = (value: unknown, depth: number) => {
    if (depth > MAX_DEPTH || !value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      value.forEach((v) => walk(v, depth + 1));
      return;
    }
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      if (typeof v === "string" && UUID.test(v)) {
        if (key === "supplier_id") found.suppliers.add(v);
        else if (key === "customer_id") found.customers.add(v);
        else if (key === "plan_id") found.plans.add(v);
      } else {
        walk(v, depth + 1);
      }
    }
  };
  walk(details, 0);
  return { suppliers: [...found.suppliers], customers: [...found.customers], plans: [...found.plans] };
}

/** Fields that mean nothing to an owner, wherever they appear. */
const HIDDEN_KEYS: ReadonlySet<string> = new Set([
  "id",
  "store_id",
  "user_id",
  "entity_id",
  "created_at",
  "updated_at",
  "assigned_by",
  "auth_user_id",
  "profile_id",
]);

/**
 * For a deleted or edited record, only these fields are worth showing; the rest of the
 * row (internal columns) stays in the folded "Technical info".
 */
const RECORD_KEYS: ReadonlySet<string> = new Set([
  "name",
  "title",
  "amount",
  "refund_amount",
  "total",
  "paid_amount",
  "kind",
  "type",
  "method",
  "payment_method",
  "payment_date",
  "expense_date",
  "date",
  "due_date",
  "notes",
  "note",
  "status",
  "quantity",
  "price",
  "username",
  "phone",
  "email",
  "membership_number",
  "order_number",
  "invoice_number",
  "bill_no",
  "category",
  "supplier_id",
  "customer_id",
  "plan_id",
]);

/** Details keys that hold a whole record (deleted, or the old/new version of an edit). */
const RECORD_CONTAINERS: ReadonlySet<string> = new Set([
  "deleted_record",
  "deleted_records",
  "before",
  "after",
  "changed",
]);

function formatDate(iso: string, lang: ActivityLang): string {
  const parts = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(iso);
  if (!parts) return iso;
  const date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3] ?? 1));
  const locale = lang === "bn" ? "bn-BD" : "en-GB";
  return date.toLocaleDateString(
    locale,
    parts[3] ? { day: "numeric", month: "short", year: "numeric" } : { month: "long", year: "numeric" },
  );
}

function formatNumber(value: number, lang: ActivityLang): string {
  return value.toLocaleString(lang === "bn" ? "bn-BD" : "en-US", { maximumFractionDigits: 2 });
}

/** A single value as plain text, or null when it should not be shown (empty, or an id nobody can read). */
function formatPrimitive(key: string, value: unknown, ctx: DetailContext): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return ctx.lang === "bn" ? (value ? YES_NO.yes.bn : YES_NO.no.bn) : value ? YES_NO.yes.en : YES_NO.no.en;
  if (typeof value === "number") {
    const formatted = formatNumber(value, ctx.lang);
    return MONEY_KEYS.has(key) ? `${ctx.currency}${formatted}` : formatted;
  }
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  if (!trimmed) return null;
  if (key === "supplier_id") return ctx.names.suppliers[trimmed] ?? null;
  if (key === "customer_id") return ctx.names.customers[trimmed] ?? null;
  if (key === "plan_id") return ctx.names.plans[trimmed] ?? null;
  if (key === "branch_id" || key === "to_branch_id" || key === "from_branch_id") {
    return UUID.test(trimmed) ? ctx.branchName(trimmed) || null : null;
  }
  if (UUID.test(trimmed) || key.endsWith("_id")) return null;
  if (isDateKey(key) && /^\d{4}-\d{2}/.test(trimmed)) return formatDate(trimmed, ctx.lang);
  return valueWord(trimmed, ctx.lang) ?? trimmed.slice(0, MAX_TEXT);
}

function buildLines(value: unknown, ctx: DetailContext, depth: number, restrict: boolean): DetailLine[] {
  if (!value || typeof value !== "object" || depth > MAX_DEPTH) return [];
  const lines: DetailLine[] = [];

  const entries: Array<[string, unknown]> = Array.isArray(value)
    ? value.slice(0, MAX_ITEMS).map((v, i): [string, unknown] => [String(i + 1), v])
    : Object.entries(value as Record<string, unknown>);

  for (const [key, raw] of entries) {
    if (HIDDEN_KEYS.has(key)) continue;
    if (restrict && !Array.isArray(value) && !RECORD_KEYS.has(key) && !RECORD_CONTAINERS.has(key)) continue;
    const label = Array.isArray(value) ? `#${key}` : fieldLabel(key, ctx.lang);

    if (Array.isArray(raw)) {
      if (raw.every((v) => v === null || typeof v !== "object")) {
        const joined = raw
          .map((v) => formatPrimitive(key, v, ctx))
          .filter((v): v is string => !!v)
          .join(", ");
        if (joined) lines.push({ label, value: joined });
      } else {
        const children = buildLines(raw, ctx, depth + 1, restrict || RECORD_CONTAINERS.has(key));
        if (children.length) lines.push({ label, children });
      }
      continue;
    }

    if (raw && typeof raw === "object") {
      const children = buildLines(raw, ctx, depth + 1, restrict || RECORD_CONTAINERS.has(key));
      if (children.length) lines.push({ label, children });
      continue;
    }

    const text = formatPrimitive(key, raw, ctx);
    if (text) lines.push({ label, value: text });
  }
  return lines;
}

/** An entry's details as readable lines: no ids, no code, dates and amounts in plain form. */
export function describeDetails(
  details: Record<string, unknown> | null,
  ctx: DetailContext,
  action = "",
): DetailLine[] {
  // A delete entry stores the whole removed row at the top level: show only its useful fields.
  return buildLines(details, ctx, 0, action.endsWith("delete") || action.endsWith("_delete"));
}
