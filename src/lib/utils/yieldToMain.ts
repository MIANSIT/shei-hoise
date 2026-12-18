interface SchedulerWithYield {
  yield?: () => Promise<void>;
}

/**
 * Hands the main thread back to the browser so it can paint and handle input,
 * then resumes. Use it to split a long task, or inside an event handler to
 * let the visible response (state update, toast) paint before secondary work
 * such as analytics runs.
 *
 * Prefers `scheduler.yield()` (Chrome/Edge 129+, Firefox 142+): the
 * continuation keeps its place at the front of the task queue. Falls back to
 * `setTimeout(0)` elsewhere (Safari), which still yields.
 * @returns a promise that resolves once the browser has had a chance to run other work
 */
export function yieldToMain(): Promise<void> {
  const scheduler = (globalThis as { scheduler?: SchedulerWithYield }).scheduler;
  if (typeof scheduler?.yield === "function") return scheduler.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}
