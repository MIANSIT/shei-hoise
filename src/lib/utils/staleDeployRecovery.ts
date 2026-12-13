// A tab opened before a deploy still holds the old build's JS, so it calls
// Server Actions by IDs the new server no longer has. Next.js then throws
// 'Server Action "<id>" was not found on the server'. The only cure is
// loading the new build. Cart and checkout form are persisted, so a reload
// loses nothing.

const RELOAD_FLAG_KEY = "shei-stale-deploy-reload-at";
const RELOAD_COOLDOWN_MS = 60_000;

/**
 * True when the message is Next.js's "Server Action not found" error,
 * which means this tab is running an outdated build.
 */
export function isStaleDeployError(message: string | null | undefined): boolean {
  if (!message) return false;
  return /Server Action .* was not found on the server/i.test(message);
}

/**
 * When the error comes from an outdated build, reloads the page to fetch the
 * current one and returns true. A sessionStorage cooldown stops it from
 * reloading again and again if the error comes back after the reload.
 */
export function recoverFromStaleDeploy(message: string | null | undefined): boolean {
  if (!isStaleDeployError(message) || typeof window === "undefined") return false;

  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_FLAG_KEY) ?? 0);
    if (Date.now() - last < RELOAD_COOLDOWN_MS) return false;
    window.sessionStorage.setItem(RELOAD_FLAG_KEY, String(Date.now()));
  } catch {
    // Storage blocked (private mode, some in-app browsers): reload anyway.
  }

  window.location.reload();
  return true;
}
