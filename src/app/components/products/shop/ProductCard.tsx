"use client";
import { storeBase } from "@/lib/utils/storePath";

import React, { useState } from "react";
import { HoverPrefetchLink } from "@/app/components/common/HoverPrefetchLink";
import { ShoppingCart, Check, Eye, Tag } from "lucide-react";
import { ProductImage } from "@/app/components/products/ProductImage";
import { Product } from "@/lib/types/product";
import type { CartItem } from "@/lib/types/cart";
import useCartStore from "@/lib/store/cartStore";
import { useUserCurrencyIcon } from "@/lib/hook/currecncyStore/useUserCurrencyIcon";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { RatingSummary } from "@/lib/queries/reviews/getProductRatingSummaries";
import { StarRating } from "@/app/components/products/reviews/StarRating";
import { getEffectivePrice } from "@/lib/utils/getEffectivePrice";
import { computeCouponDiscount } from "@/lib/utils/couponDiscount";
import { CouponDiscountType } from "@/lib/types/enums";
import type { Coupon } from "@/lib/types/coupon";

interface ProductCardProps {
  store_slug: string;
  product: Product;
  isLoading?: boolean;
  onAddToCart: () => Promise<void>;
  /** Undefined while the batched ratings fetch for the grid is still loading. */
  rating?: RatingSummary;
  /** Live auto-apply coupons — the best one for this price shows as an "Extra X% off" badge. */
  autoCoupons?: Coupon[];
}

export default function ProductCard({
  store_slug,
  product,
  onAddToCart,
  rating,
  autoCoupons = [],
}: ProductCardProps) {
  const [adding, setAdding] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const { icon: currencyIcon, loading: currencyLoading } = useUserCurrencyIcon();
  const t = useTranslation();
  const n = useLocalNum();

  const variant = product.variants?.[0];
  const hasVariants = product.variants && product.variants.length > 0;
  // Bundles with a customer-selectable slot (option_group_id) need the same
  // "don't guess for them" treatment as variants — see bundle_has_options.
  const needsConfiguration =
    hasVariants || (product.product_type === "bundle" && product.bundle_has_options === true);

  const effective = variant
    ? getEffectivePrice({
        base_price: variant.base_price,
        discounted_price: variant.discounted_price,
        sale_starts_at: variant.sale_starts_at,
        sale_ends_at: variant.sale_ends_at,
      })
    : getEffectivePrice({
        base_price: product.base_price,
        discounted_price: product.discounted_price,
        sale_starts_at: product.sale_starts_at,
        sale_ends_at: product.sale_ends_at,
      });

  const displayPrice = effective.price;
  // What a bundle's contents would cost bought one by one, minus the bundle's price.
  const bundleSavings =
    product.product_type === "bundle" && (product.component_value ?? 0) > displayPrice
      ? product.component_value! - displayPrice
      : 0;

  // Original (pre-discount) price: use variant's base_price when variants exist
  const originalPrice = variant?.base_price ?? product.base_price;
  // No recipe saving, but the bundle's own crossed-out price is higher: still say how much is saved.
  const listSavings =
    product.product_type === "bundle" && bundleSavings === 0 && originalPrice > displayPrice
      ? originalPrice - displayPrice
      : 0;

  const displayImage =
    variant?.primary_image?.image_url ||
    variant?.product_images?.[0]?.image_url ||
    product.primary_image?.image_url ||
    product.images?.[0] ||
    null;

  const calculatedDiscount =
    originalPrice > displayPrice
      ? Math.round(((originalPrice - displayPrice) / originalPrice) * 100)
      : 0;

  // Best auto-apply coupon at this card's price, chosen like the product page does:
  // one usable on this item alone comes before one that needs a bigger order.
  const couponOffer = autoCoupons
    .map((c) => ({
      coupon: c,
      saving: computeCouponDiscount(c, displayPrice, product.category_ids ?? (product.category?.id ? [product.category.id] : [])),
      minOrder: c.min_order_amount !== null && displayPrice < c.min_order_amount ? c.min_order_amount : null,
    }))
    .filter((x) => x.saving > 0)
    .sort((a, b) => Number(a.minOrder !== null) - Number(b.minOrder !== null) || b.saving - a.saving)[0];
  const couponBadge = couponOffer?.coupon;

  const isInStock = (): boolean => {
    if (product.variants && product.variants.length > 0) {
      return product.variants.some((v) => {
        const inv = v.product_inventory?.[0];
        if (inv && inv.quantity_available > 0) return true;
        if (v.stock && v.stock.quantity_available > 0) return true;
        return false;
      });
    }
    const inv = product.product_inventory?.[0];
    if (inv && inv.quantity_available > 0) return true;
    if (product.stock && product.stock.quantity_available > 0) return true;
    return false;
  };

  const getTotalAvailableStock = (): number => {
    if (product.variants && product.variants.length > 0) {
      return product.variants.reduce((total, v) => {
        const inv = v.product_inventory?.[0];
        if (inv) return total + inv.quantity_available;
        if (v.stock) return total + v.stock.quantity_available;
        return total;
      }, 0);
    }
    const inv = product.product_inventory?.[0];
    if (inv) return inv.quantity_available;
    if (product.stock) return product.stock.quantity_available;
    return 0;
  };

  const getTotalCartQuantity = (cart: CartItem[]): number => {
    if (hasVariants) {
      return cart
        .filter(
          (item) =>
            item.productId === product.id && item.storeSlug === store_slug,
        )
        .reduce((total, item) => total + item.quantity, 0);
    }
    const cartItem = cart.find((item) => {
      const productMatch = item.productId === product.id;
      const storeMatch = item.storeSlug === store_slug;
      let variantMatch = false;
      if (item.variantId === null && !variant?.id) variantMatch = true;
      else if (item.variantId === variant?.id) variantMatch = true;
      return productMatch && storeMatch && variantMatch;
    });
    return cartItem?.quantity || 0;
  };

  const totalAvailableStock = getTotalAvailableStock();
  // Select this card's quantity, not the whole cart: with `useCartStore()`
  // every card in the grid re-rendered on every add-to-cart.
  const totalCartQuantity = useCartStore((s) => getTotalCartQuantity(s.cart));
  const isMaxInCart = !needsConfiguration && totalCartQuantity >= totalAvailableStock;

  const handleAddToCart = async () => {
    if (adding || !isInStock() || isMaxInCart) return;
    setAdding(true);
    try {
      await onAddToCart();
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 2000);
    } catch (err) {
      console.error(err);
    } finally {
      setAdding(false);
    }
  };

  const productInStock = isInStock();
  const displayCurrencyIconSafe =
    (currencyLoading ? null : (currencyIcon ?? null)) || "৳";

  const formatName = (name: string) => {
    if (!name) return "";
    return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
  };

  const categoryName = product.category?.name || "General";
  const truncatedCategory =
    categoryName.length > 10 ? categoryName.slice(0, 9) + "…" : categoryName;

  return (
    <div
      className={`
        group relative flex flex-col h-full
        bg-white dark:bg-gray-900
        rounded-2xl overflow-hidden
        border border-gray-100 dark:border-gray-800
        hover:border-gray-200 dark:hover:border-gray-700
        shadow-[0_2px_8px_rgba(0,0,0,0.04)] dark:shadow-[0_2px_8px_rgba(0,0,0,0.3)]
        hover:shadow-[0_8px_32px_rgba(0,0,0,0.10)] dark:hover:shadow-[0_8px_32px_rgba(0,0,0,0.4)]
        transition-all duration-300 ease-out
        ${!productInStock ? "opacity-70" : ""}
      `}
    >
      {/* ── Image ── */}
      <HoverPrefetchLink
        href={`${storeBase(store_slug)}/product/${product.slug}`}
        className="block relative overflow-hidden bg-gray-50 dark:bg-gray-800 shrink-0"
        style={{ aspectRatio: "1/1" }}
      >
        <ProductImage
          src={displayImage}
          alt={product.name}
          className={`object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04] ${!productInStock ? "grayscale-30" : ""}`}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
        />

        {/* Badges */}
        <div className="absolute top-2 left-2 right-2 flex items-start justify-between z-10 pointer-events-none">
          <span className="inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm text-gray-600 dark:text-gray-300 px-2 py-1 rounded-full border border-gray-200/60 dark:border-gray-700/60 shadow-sm whitespace-nowrap">
            <Tag className="w-2.5 h-2.5 shrink-0" />
            <span>{truncatedCategory}</span>
          </span>

          <div className="flex flex-col items-end gap-1">
            {product.featured && productInStock && (
              <span className="text-[9px] font-bold uppercase tracking-wider bg-amber-400 text-amber-950 px-2 py-1 rounded-full shadow-sm whitespace-nowrap">
                {t.card.featured}
              </span>
            )}
            {!productInStock && (
              <span className="text-[9px] font-bold uppercase tracking-wider bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-2 py-1 rounded-full whitespace-nowrap">
                {t.card.soldOut}
              </span>
            )}
            {productInStock && calculatedDiscount > 0 && (
              <span className="text-[9px] font-bold bg-rose-500 text-white px-2 py-1 rounded-full shadow-sm whitespace-nowrap">
                -{n(calculatedDiscount)}%
              </span>
            )}
            {productInStock && !needsConfiguration && isMaxInCart && (
              <span className="text-[9px] font-bold bg-blue-500 text-white px-2 py-1 rounded-full whitespace-nowrap">
                {t.card.max}
              </span>
            )}
          </div>
        </div>

        {couponBadge && productInStock && (
          <span className="absolute bottom-2 left-2 z-10 pointer-events-none inline-flex items-center gap-1 text-[10px] font-bold bg-primary text-primary-foreground px-2 py-1 rounded-full shadow-md whitespace-nowrap">
            {t.card.couponExtra}{" "}
            {couponBadge.discount_type === CouponDiscountType.PERCENTAGE
              ? `${n(couponBadge.discount_value)}%`
              : `${displayCurrencyIconSafe}${n(couponBadge.discount_value)}`}{" "}
            {t.checkout.couponOffSuffix} · {couponBadge.code}
          </span>
        )}

        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 dark:group-hover:bg-black/20 transition-colors duration-300" />
      </HoverPrefetchLink>

      {/* ── Info Block ── */}
      <div className="flex flex-col p-3 sm:p-4 gap-2 flex-1">
        {/* Row 1 — Name */}
        <HoverPrefetchLink
          href={`${storeBase(store_slug)}/product/${product.slug}`}
          className="block h-15 sm:h-16.5 overflow-hidden"
        >
          <h3
            className={`font-semibold text-xs sm:text-sm leading-5 sm:leading-5.5 line-clamp-3 transition-colors duration-200 ${
              productInStock
                ? "text-gray-900 dark:text-gray-100 group-hover:text-black dark:group-hover:text-white"
                : "text-gray-400 dark:text-gray-600"
            }`}
          >
            {formatName(product.name)}
          </h3>
        </HoverPrefetchLink>

        {/* Row 1.5 — Rating. Nothing until there is a review; the row keeps cards level. */}
        <div className="flex items-center gap-1 h-4">
          {!!rating?.total && (
            <>
              <StarRating value={rating.average} size="sm" />
              <span className="text-[10px] text-gray-400 dark:text-gray-500 font-medium">
                ({n(rating.total)})
              </span>
            </>
          )}
        </div>

        {/* Row 2 — Price block */}
        <div className="h-18 sm:h-20 flex flex-col justify-center gap-1">
          <div className="flex items-baseline gap-1.5">
            <span
              className={`text-base sm:text-xl font-bold tracking-tight leading-none ${
                productInStock
                  ? "text-gray-900 dark:text-gray-100"
                  : "text-gray-400 dark:text-gray-600"
              }`}
            >
              {displayCurrencyIconSafe}
              {n(displayPrice.toFixed(2))}
            </span>
            {calculatedDiscount > 0 && productInStock && (
              <span className="text-[11px] sm:text-sm text-gray-400 dark:text-gray-500 line-through font-normal leading-none">
                {displayCurrencyIconSafe}
                {n(originalPrice.toFixed(2))}
              </span>
            )}
          </div>
          <div className="h-12 sm:h-11 flex items-center min-w-0">
            {couponOffer && productInStock ? (
              // The price with the code; the minimum order sits on a second line from tablet width up (a phone card is too narrow for it).
              <span className="flex min-w-0 max-w-full flex-col rounded-lg bg-primary/10 px-2 py-1 leading-tight">
                {/* Wraps on a narrow phone card (price, then the code) so the code is never cut off. */}
                <span className="flex flex-wrap items-baseline gap-x-1.5 font-extrabold text-primary">
                  <span className="text-sm sm:text-[15px]">
                    {displayCurrencyIconSafe}
                    {n(Math.round(displayPrice - couponOffer.saving).toFixed(2))}
                  </span>
                  <span className="text-xs sm:text-[13px] break-all">
                    {t.card.couponWith.replace("{code}", couponOffer.coupon.code)}
                  </span>
                </span>
                {couponOffer.minOrder !== null && (
                  <span className="hidden truncate text-[11px] font-medium text-foreground/70 sm:block">
                    {t.product.couponOnOrdersOver} {displayCurrencyIconSafe}
                    {n(couponOffer.minOrder)}
                  </span>
                )}
              </span>
            ) : (bundleSavings > 0 || listSavings > 0) && productInStock ? (
              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] sm:text-xs font-bold text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400">
                {t.home.save} {displayCurrencyIconSafe}
                {n(Math.round(bundleSavings || listSavings).toLocaleString())}
                {bundleSavings > 0 ? ` ${t.home.vsSeparately}` : ""}
              </span>
            ) : hasVariants ? (
              <span className="inline-flex items-center gap-1 text-[9px] font-semibold tracking-widest uppercase text-gray-400 dark:text-gray-500 whitespace-nowrap">
                <span className="flex gap-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-300 dark:bg-gray-600" />
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400 dark:bg-gray-500" />
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-500 dark:bg-gray-400" />
                </span>
                {t.card.selectVariant}
              </span>
            ) : (
              <span className="opacity-0 text-[9px]">-</span>
            )}
          </div>
        </div>

        {/* Row 3 — Buttons */}
        <div className="flex gap-1.5 mt-auto">
          {needsConfiguration ? (
            <HoverPrefetchLink
              href={`${storeBase(store_slug)}/product/${product.slug}`}
              className="flex-1"
            >
              <button className="w-full flex items-center justify-center gap-1.5 h-9 rounded-xl bg-primary text-primary-foreground text-xs font-semibold tracking-wide hover:bg-primary-hover active:scale-[0.98] transition-all duration-200">
                <Eye className="w-3.5 h-3.5" />
                {t.card.viewOptions}
              </button>
            </HoverPrefetchLink>
          ) : (
            <>
              {productInStock && !isMaxInCart && (
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleAddToCart();
                  }}
                  disabled={adding}
                  className={`
                    flex-1 flex items-center justify-center gap-1.5 h-9 rounded-xl text-xs font-semibold tracking-wide
                    active:scale-[0.98] transition-all duration-200 overflow-hidden relative
                    ${
                      showSuccess
                        ? "bg-emerald-500 text-white"
                        : "bg-primary text-primary-foreground hover:bg-primary-hover"
                    }
                  `}
                >
                  <span
                    className={`flex items-center gap-1.5 transition-all duration-200 ${adding || showSuccess ? "opacity-0 scale-75" : "opacity-100 scale-100"} absolute`}
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.card.addToCart}</span>
                    <span className="sm:hidden">{t.card.add}</span>
                  </span>
                  <span
                    className={`flex items-center gap-1.5 transition-all duration-200 ${adding && !showSuccess ? "opacity-100 scale-100" : "opacity-0 scale-75"} absolute`}
                  >
                    <div className="w-3 h-3 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                  </span>
                  <span
                    className={`flex items-center gap-1.5 transition-all duration-200 ${showSuccess ? "opacity-100 scale-100" : "opacity-0 scale-75"} absolute`}
                  >
                    <Check className="w-3.5 h-3.5" /> {t.card.added}
                  </span>
                </button>
              )}
              <HoverPrefetchLink
                href={`${storeBase(store_slug)}/product/${product.slug}`}
                className={productInStock && !isMaxInCart ? "" : "flex-1"}
              >
                <button
                  className={`
                    flex items-center justify-center gap-1.5 h-9 rounded-xl text-xs font-semibold tracking-wide
                    border border-gray-200 dark:border-gray-700
                    text-gray-600 dark:text-gray-300
                    bg-white dark:bg-gray-900
                    hover:bg-gray-50 dark:hover:bg-gray-800
                    hover:border-gray-300 dark:hover:border-gray-600
                    active:scale-[0.98] transition-all duration-200
                    ${productInStock && !isMaxInCart ? "w-9 px-0" : "w-full px-3"}
                  `}
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  {(!productInStock || isMaxInCart) && (
                    <span>{t.card.viewDetails}</span>
                  )}
                </button>
              </HoverPrefetchLink>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
