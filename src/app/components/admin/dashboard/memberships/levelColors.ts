/** Colours given to membership levels, in the order the store's levels are listed, so a level keeps its colour everywhere. */
export interface LevelColor {
  /** Soft pill, for a level's name in a table. */
  pill: string;
  /** Solid bar and dot, for charts. */
  solid: string;
}

const LEVEL_COLORS: readonly LevelColor[] = [
  { pill: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300", solid: "bg-indigo-500" },
  { pill: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300", solid: "bg-amber-500" },
  { pill: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300", solid: "bg-emerald-500" },
  { pill: "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300", solid: "bg-rose-500" },
  { pill: "bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300", solid: "bg-sky-500" },
  { pill: "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300", solid: "bg-violet-500" },
];

/** @returns the colour for the level at this position in the store's list (wraps round after six) */
export function levelColor(index: number): LevelColor {
  return LEVEL_COLORS[Math.max(index, 0) % LEVEL_COLORS.length];
}
