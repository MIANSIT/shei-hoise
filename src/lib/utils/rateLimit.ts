/**
 * Fixed-window, in-memory rate limiter for public API routes.
 *
 * Production runs as a single app container (docker/docker-compose.yml), so a
 * per-process map is enough to stop a script hammering an endpoint. If the app
 * is ever scaled to several instances, each keeps its own count and this
 * should move to a shared store (Redis or a Postgres table).
 */

interface Window {
  count: number;
  resetAt: number;
}

const windows = new Map<string, Window>();
const MAX_TRACKED_KEYS = 10_000;

export interface RateLimitResult {
  ok: boolean;
  /** Seconds until the caller may try again (only meaningful when !ok). */
  retryAfter: number;
}

/**
 * Counts one hit against `key` and reports whether it is within `limit` per
 * `windowMs`.
 * @returns ok=false once the limit is exceeded for the current window.
 */
export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();

  // Keep memory bounded: drop expired windows when the map grows large.
  if (windows.size > MAX_TRACKED_KEYS) {
    for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
  }

  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfter: 0 };
  }

  current.count += 1;
  return {
    ok: current.count <= limit,
    retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  };
}

/** The caller's IP as forwarded by Caddy, falling back to a shared bucket. */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

/** A 429 response with Retry-After set. */
export function tooManyRequests(retryAfter: number): Response {
  return Response.json(
    { error: "Too many requests. Wait a minute and try again." },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}
