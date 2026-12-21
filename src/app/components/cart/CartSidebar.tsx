"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { X } from "lucide-react";
import { useCartItems } from "@/lib/hook/useCartItems";
import { Button } from "@/components/ui/button";
import { useRouter, useParams } from "next/navigation";
import useCartStore from "@/lib/store/cartStore";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { useFreeShippingThreshold } from "@/lib/hook/useFreeShippingThreshold";
import { CartDrawerItems } from "./CartDrawerItems";
import { CartDrawerFooter } from "./CartDrawerFooter";
import { CartUpsell } from "./CartUpsell";

type CartSidebarProps = {
  isOpen: boolean;
  onClose: () => void;
};

/**
 * The cart drawer, same on desktop and phones: slides in from the right
 * (full width on a narrow phone, 410px otherwise), lists the lines with a
 * − qty + stepper, suggests one "Add this too?" product, and ends with the
 * free-delivery progress and a "Checkout · total" button.
 *
 * It is always mounted so it can slide, and whether it is shown is decided by
 * inline styles, not utility classes, so a stale stylesheet can never leave it
 * open over the page.
 */
export default function CartSidebar({ isOpen, onClose }: CartSidebarProps) {
  const params = useParams();
  const store_slug = params.store_slug as string;
  const router = useRouter();

  const { items: cartItems, calculations, loading: cartLoading, error } = useCartItems(store_slug);
  // The saved cart is read from the phone before the first paint, so "loading" would differ from the
  // server HTML (an empty cart). Show it only after hydration.
  const hydrated = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const loading = hydrated && cartLoading;
  const { removeItem, updateQuantity } = useCartStore();
  const t = useTranslation();
  const { icon: currencyIcon, loading: currencyLoading } = useUserCurrencyIcon();
  const currency = currencyLoading ? "৳" : currencyIcon || "৳";
  const freeShippingThreshold = useFreeShippingThreshold(store_slug, isOpen);
  const cartProductIds = useMemo(() => new Set(cartItems.map((i) => i.productId)), [cartItems]);

  // Prevent background scrolling while the drawer is open.
  useEffect(() => {
    document.body.style.overflow = isOpen ? "hidden" : "auto";
    return () => {
      document.body.style.overflow = "auto";
    };
  }, [isOpen]);

  // Escape closes it.
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const handleCheckout = () => {
    onClose();
    router.push(`/${store_slug}/checkout`);
  };

  const handleContinueShopping = () => {
    onClose();
    router.push(`/${store_slug}/shop`);
  };

  const handleQuantityChange = (
    productId: string,
    variantId: string | null,
    newQuantity: number,
    bundleSelections?: Record<string, string> | null,
  ) => {
    updateQuantity(productId, variantId, newQuantity, bundleSelections);
  };

  const handleRemoveItem = (
    productId: string,
    variantId: string | null,
    bundleSelections?: Record<string, string> | null,
  ) => {
    removeItem(productId, variantId, bundleSelections);
  };

  return (
    <>
      <div
        // Above the header (z-50) and the announcement bar (z-60).
        className="bg-black/45"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 70,
          opacity: isOpen ? 1 : 0,
          visibility: isOpen ? "visible" : "hidden",
          pointerEvents: isOpen ? "auto" : "none",
          transition: "opacity 250ms, visibility 250ms",
        }}
        onClick={onClose}
        aria-hidden
      />
      <aside
        role="dialog"
        aria-label={t.cart.yourCart}
        aria-hidden={!isOpen}
        inert={!isOpen}
        className="text-foreground bg-background shadow-[-20px_0_40px_rgba(0,0,0,0.2)]"
        style={{
          position: "fixed",
          top: 0,
          right: 0,
          bottom: 0,
          width: "100%",
          maxWidth: 410,
          zIndex: 80,
          transform: isOpen ? "translateX(0)" : "translateX(105%)",
          visibility: isOpen ? "visible" : "hidden",
          transition: "transform 350ms cubic-bezier(0.2,0.9,0.3,1), visibility 350ms",
        }}
      >
        <div className="flex h-full flex-col">
          <header className="flex items-center justify-between border-b border-border p-4">
            <h2 className="text-lg font-bold">🛍️ {t.cart.yourCart}</h2>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9.5 w-9.5 cursor-pointer items-center justify-center rounded-full bg-muted transition-colors hover:bg-accent"
              aria-label="Close cart"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </header>

          <div className="flex-1 overflow-y-auto px-4 py-2">
            {loading ? (
              <p className="py-10 text-center text-muted-foreground">{t.cart.loadingCart}</p>
            ) : error ? (
              <div className="py-8 text-center">
                <p className="text-destructive">
                  {t.cart.errorPrefix} {error}
                </p>
                <Button className="mt-4 w-full" onClick={() => window.location.reload()}>
                  {t.cart.retry}
                </Button>
              </div>
            ) : cartItems.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-center">
                <span className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-4xl" aria-hidden>
                  🛒
                </span>
                <p className="mt-4 text-lg font-bold">{t.cart.cartEmpty}</p>
                <p className="mt-1 text-sm text-muted-foreground">{t.cart.addProductsPrompt}</p>
                <Button
                  className="mt-6 w-full cursor-pointer rounded-full bg-linear-to-r from-primary to-primary-hover text-primary-foreground"
                  onClick={handleContinueShopping}
                >
                  {t.cart.continueShoppingAt} {store_slug}
                </Button>
              </div>
            ) : (
              <>
                <CartDrawerItems
                  items={cartItems}
                  currency={currency}
                  onQuantityChange={handleQuantityChange}
                  onRemove={handleRemoveItem}
                />
                {isOpen && (
                  <CartUpsell
                    storeSlug={store_slug}
                    cartProductIds={cartProductIds}
                    subtotal={calculations.totalPrice}
                    threshold={freeShippingThreshold}
                    currency={currency}
                  />
                )}
              </>
            )}
          </div>

          {!loading && !error && cartItems.length > 0 && (
            <CartDrawerFooter
              storeSlug={store_slug}
              subtotal={calculations.totalPrice}
              lines={cartItems.map((i) => ({ productId: i.productId, amount: i.displayPrice * i.quantity, quantity: i.quantity }))}
              threshold={freeShippingThreshold}
              currency={currency}
              onCheckout={handleCheckout}
            />
          )}
        </div>
      </aside>
    </>
  );
}
