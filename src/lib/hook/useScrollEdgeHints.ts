import { useEffect, type RefObject } from "react";

/**
 * Fallback for `.scroll-fade-x` in browsers without scroll-driven animations:
 * toggles `more-start` / `more-end` on the scroller while its first / last
 * child is not fully in view. Does nothing where CSS handles the fades itself.
 * @param ref - The horizontally scrolling element
 * @param itemCount - Number of children; re-observes when it changes
 * @returns void
 */
export function useScrollEdgeHints(ref: RefObject<HTMLElement | null>, itemCount: number): void {
  useEffect(() => {
    const scroller = ref.current;
    if (!scroller || CSS.supports("animation-timeline", "scroll()")) return;
    const first = scroller.firstElementChild;
    const last = scroller.lastElementChild;
    if (!first || !last) return;

    // rootMargin: sub-pixel widths can leave an edge child a fraction short of fully visible.
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, intersectionRatio } of entries) {
          scroller.classList.toggle(target === first ? "more-start" : "more-end", intersectionRatio < 1);
        }
      },
      { root: scroller, threshold: 1, rootMargin: "1px" },
    );
    observer.observe(first);
    observer.observe(last);
    return () => observer.disconnect();
  }, [ref, itemCount]);
}
