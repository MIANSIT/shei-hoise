/** Marks the element a product picture flies to (the header cart button, the floating cart bar). */
export const CART_TARGET_ATTR = "data-cart-target";

const SIZE_PX = 56;
const DURATION_MS = 700;

/** The first marked element that is on screen (the page mounts a desktop and a phone header; one is hidden). */
function findVisibleTarget(): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(`[${CART_TARGET_ATTR}]`);
  for (const el of candidates) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight) return el;
  }
  return null;
}

/**
 * Sends a small round copy of the product picture from where the shopper
 * tapped to the cart. Purely decorative: skipped under reduced motion, when
 * no cart button is on screen, or when the browser cannot animate. Call it
 * after the add has been painted, never before.
 * @param from - the element the picture starts from (the card's image or button)
 * @param imageUrl - the product picture; a plain dot is used when there is none
 */
export function flyToCart(from: Element | null, imageUrl: string | null): void {
  if (!from || typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = findVisibleTarget();
  if (!target || typeof Element.prototype.animate !== "function") return;

  const a = from.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const x0 = a.left + a.width / 2 - SIZE_PX / 2;
  const y0 = Math.min(Math.max(10, a.top + a.height / 2 - SIZE_PX / 2), window.innerHeight - SIZE_PX - 10);
  const dx = b.left + b.width / 2 - SIZE_PX / 2 - x0;
  const dy = b.top + b.height / 2 - SIZE_PX / 2 - y0;

  const flyer = document.createElement("div");
  flyer.setAttribute("aria-hidden", "true");
  Object.assign(flyer.style, {
    position: "fixed",
    left: `${x0}px`,
    top: `${y0}px`,
    width: `${SIZE_PX}px`,
    height: `${SIZE_PX}px`,
    borderRadius: "50%",
    zIndex: "120",
    pointerEvents: "none",
    background: imageUrl ? `center / cover no-repeat url("${imageUrl.replace(/"/g, "%22")}")` : "var(--primary)",
    boxShadow: "0 10px 24px -8px rgba(0,0,0,.45)",
    border: "2px solid #fff",
  });
  document.body.appendChild(flyer);

  const animation = flyer.animate(
    [
      { transform: "translate(0,0) scale(1)", opacity: 1 },
      { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 70}px) scale(.85)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px,${dy}px) scale(.25)`, opacity: 0.35 },
    ],
    { duration: DURATION_MS, easing: "cubic-bezier(.5,0,.6,1)" },
  );
  animation.onfinish = () => flyer.remove();
  animation.oncancel = () => flyer.remove();
}
