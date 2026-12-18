---
name: web-performance
description: Keep Shei Hoise fast — Core Web Vitals (LCP, INP, CLS), long tasks, image priority, link prefetching, third-party scripts. Use whenever a task adds or changes storefront UI, a click/tap handler, an above-the-fold image, a Zustand subscription, analytics/tracking calls, code that measures the DOM, a <Script>, or navigation links — and whenever someone reports the app feeling slow or a page scoring badly. Covers the patterns already measured in production builds and the profiler that measures them.
---

# Web performance conventions

The storefront runs on one VPS with no CDN and is mostly used on mid-range
Android phones. Every rule below came from a measured problem (headless
Chrome, 4x CPU throttle, production build). Follow them in new code; when
you touch old code that breaks one, fix it in passing only if it's on a hot
path (home, shop, category, product, cart, checkout).

## INP — keep interactions under 200ms

### 1. Subscribe to slices of Zustand stores, never the whole store

```tsx
// ❌ Re-renders this component on EVERY cart change
const { addToCart } = useCartStore();
const { cart } = useCartStore();

// ✅ Actions are stable — this never re-renders on cart changes
const addToCart = useCartStore((s) => s.addToCart);
// ✅ Derive the one value you show, so it re-renders only when that changes
const qty = useCartStore((s) => s.cart.find((i) => i.productId === id)?.quantity ?? 0);
```

`useCartStore()` with no selector in the home page, shop grid and every
product card meant one add-to-cart re-rendered the whole page plus all 24
cards. Exception: components that call a getter during render
(`getCartByStore()`, `totalItems()`) depend on the whole-store subscription
to refresh — switch those to a selector that returns the data, don't just
drop the subscription.

### 2. Paint the response first, then do secondary work

Analytics, logging and anything the shopper doesn't see go *after* a yield:

```ts
import { yieldToMain } from "@/lib/utils/yieldToMain";

const handleClick = async () => {
  setAdded(true);           // visible response
  await yieldToMain();      // let it paint
  sendAnalytics();          // then the rest
};
```

`fbq()` in `src/lib/utils/fbPixel.ts` already yields internally — call it
directly, don't wrap it. Any new tracking helper must do the same. Before
this, Meta's synchronous `track` ran inside add-to-cart: 200ms → 40ms on the
product page after the fix.

Only defer work whose page survives: every current call site navigates
client-side. If one ever triggers a full unload (`window.location = …`),
send that event before navigating.

### 3. Split long loops with `yieldToMain()`

Processing that can exceed 50ms (bulk imports, report building, large list
transforms) yields on a time budget:

```ts
let deadline = performance.now() + 50;
for (const item of items) {
  process(item);
  if (performance.now() >= deadline) { await yieldToMain(); deadline = performance.now() + 50; }
}
```

### 4. Measure the DOM with ResizeObserver, not in effects

```tsx
// ❌ Forces a synchronous layout of the whole page inside the React task
useEffect(() => { setOverflows(el.scrollHeight > el.clientHeight); }, [deps]);
useLayoutEffect(() => { setW(el.getBoundingClientRect().width); }, []);
window.addEventListener("resize", measure);

// ✅ Called after the browser's own layout pass; also covers resizes
useEffect(() => {
  const el = ref.current; if (!el) return;
  const ro = new ResizeObserver(() => setOverflows(el.scrollHeight > el.clientHeight + 1));
  ro.observe(el);
  return () => ro.disconnect();
}, [deps]);
```

Disconnect inside the callback for a one-shot measurement (see the product
description "Read more" check). Never read `offsetWidth`/`scrollHeight`/
`getBoundingClientRect()` right after a state change in the same handler.

### 5. Third-party scripts load after hydration

Analytics `<Script>`s use `strategy="lazyOnload"` (gtag does). The Meta
pixel stays `afterInteractive` on purpose: `trackPageView` waits at most 2s
for `window.fbq`, and loading it later would drop browser-side PageViews.
Don't add a new third-party script without deciding which of the two it is.

## LCP — the hero must be in the server HTML

- The LCP image gets `priority` **and** `fetchPriority="high"` —
  in Next 16 `priority` alone adds a preload but no fetch priority.
- At most one or two high-priority images per page. Hidden carousel slides:
  `fetchPriority="low"` (and lazy).
- Never two `<Image>`s toggled with `sm:hidden` / `max-sm:hidden` for
  art direction — both download. Use one `<picture>` built with
  `getImageProps` (see `ArtDirectedSlideImage` in `HeroSlider.tsx`), with
  media-scoped `preload()` calls for the first slide.
- No `opacity: 0` initial state on the LCP element or its text. framer
  `initial={{ opacity: 0 }}` ships as inline `opacity:0` in the server HTML
  and hides the element from LCP until hydration. Slide (`y`) only, or
  `AnimatePresence initial={false}` for galleries.

## Navigation — prefetch on intent

Links a shopper is likely to follow (product cards, main nav, "Shop all",
category links) use `HoverPrefetchLink` from
`src/app/components/common/HoverPrefetchLink.tsx`, not plain `next/link`.
Storefront routes are dynamic with no `loading.tsx`, so the default
viewport prefetch fetches almost nothing. Don't use it for every link: each
hover renders the target on the server (~18KB, 70–100ms per product page).
Never prefetch state-changing URLs. Speculation Rules don't apply: Next
navigates client-side.

## Known debt (don't build on it)

`src/app/[store_slug]/product/[slug]/page.tsx` is a `"use client"` page that
fetches its data in the browser. Its image isn't in the server HTML (LCP)
and its first layout (~215ms at 4x throttle) lands in one long task when the
data arrives (input delay). The fix is server-side data loading as in
`getStoreHomeData`. New storefront pages must load their data on the server.

## Measuring

Prefetching and `next/image` behave differently in `pnpm dev`. Measure a
production build:

```bash
pnpm build && pnpm start -p 3100      # reads whatever .env.local points at
node .claude/skills/web-performance/inp-profile.mjs http://localhost:3100 out.json 4
```

The profiler drives local headless Chrome over CDP (no dependencies), with
4x CPU throttle and a phone viewport. It records long animation frames
(with the scripts and forced layout in them) and every interaction over
16ms, split into input delay / processing / presentation. Edit the
`scenarios` list for the pages and taps you changed. Compare before/after
on the same build machine; load-time numbers vary run to run, interaction
numbers are steadier.
