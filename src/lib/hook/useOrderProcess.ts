/* eslint-disable @typescript-eslint/no-explicit-any */
// lib/hook/useOrderProcess.ts - FIXED VERSION
import { useState } from 'react';
import { createCustomerOrder } from '../queries/orders/orderService';
import { generateCustomerOrderNumber } from '../utils/generateCustomerOrderNumber';
import { CustomerCheckoutFormValues } from '../schema/checkoutSchema';
import { getStoreIdBySlug } from '../queries/stores/getStoreIdBySlug';
import useCartStore from '../store/cartStore';
import { CartProductWithDetails, CartCalculations } from '../types/cart';
import { OrderStatus, PaymentStatus } from '../types/enums';
import type { OnlineMethod, PayPart } from '../queries/onlinePayment/types';

export function useOrderProcess(store_slug: string) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { clearStoreCart } = useCartStore();

  const processOrder = async (
    formData: CustomerCheckoutFormValues,
    storeCustomerId?: string,
    paymentMethod: string = 'cod',
    deliveryOption: string = 'standard',
    shippingFee: number = 0,
    cartItems?: CartProductWithDetails[],
    calculations?: CartCalculations,
    taxAmount: number = 0,
    couponCode?: string,
    discountAmount: number = 0,
    /** A membership number typed at checkout; only counts server-side when the phone number matches it. */
    membershipNumber?: string,
    /** Set when the shopper pays by bKash or Bangla QR; the server decides the amount. */
    onlinePayment?: { method: OnlineMethod; part: PayPart },
    /** The shared order link this order came from, when it did. */
    orderLinkToken?: string
  ) => {
    setLoading(true);
    setError(null);

    try {
     

      // Validate store slug first
      if (!store_slug || store_slug === "undefined") {
        throw new Error('Store slug is invalid or undefined');
      }

      // Get store ID first
      const storeId = await getStoreIdBySlug(store_slug);
      if (!storeId) {
        throw new Error(`Store not found for slug: ${store_slug}`);
      }

      // Check if cart has items
      if (!cartItems || cartItems.length === 0) throw new Error('Cart is empty');

      // Check for out of stock items
      const outOfStockItems = cartItems.filter(item => item.isOutOfStock);
      if (outOfStockItems.length > 0) {
        const itemNames = outOfStockItems.map(item => item.productName).join(', ');
        throw new Error(`Some items are out of stock: ${itemNames}. Please update your cart.`);
      }

      // ✅ Calculate total with tax
      const subtotal = calculations?.subtotal || 0;
      const totalWithTax = Math.round(subtotal + shippingFee + taxAmount - discountAmount);

      // Prepare order data with enum values
      const orderData = {
        storeId: storeId,
        orderNumber: generateCustomerOrderNumber(store_slug),
        customerInfo: {
          name: formData.name,
          email: formData.email,
          phone: formData.phone,
          address: formData.shippingAddress,
          city: formData.city,
          country: formData.country,
          customer_id: storeCustomerId, // This should come from the checkout page
        },
        orderProducts: cartItems.map(item => {
          return {
            product_id: item.productId,
            variant_id: item.variantId || null,
            product_name: item.productName,
            quantity: item.quantity,
            unit_price: item.displayPrice,
            total_price: item.displayPrice * item.quantity,
            variant_details: item.variant ? {
              variant_name: item.variant.variant_name,
              color: item.variant.color,
              base_price: item.variant.base_price,
              discounted_price: item.variant.discounted_price,
            } : null,
            bundle_selections: item.bundleSelections ?? null,
          };
        }),
        subtotal: subtotal,
        taxAmount: taxAmount,
        // Advisory only — createCustomerOrder ignores this value entirely
        // and (re)computes the real discount server-side from couponCode
        // alone via validateCoupon. Kept here only so the notify-email
        // payload and the returned confirmation total match what the
        // customer saw on the checkout page's live coupon preview.
        discount: discountAmount,
        couponCode,
        membershipNumber,
        additionalCharges: 0, // Default to 0 for customer orders
        deliveryCost: shippingFee,
        totalAmount: totalWithTax,
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING,
        paymentMethod,
        onlinePayment,
        orderLinkToken,
        currency: 'BDT',
        deliveryOption,
      };

      

      // Create the order
      const result = await createCustomerOrder(orderData);

      if (result.success && result.orderId) {
        // Notify store owner via email (fire-and-forget, don't block checkout)
        fetch("/api/order-notify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storeId,
            orderNumber: orderData.orderNumber,
            customerInfo: orderData.customerInfo,
            orderProducts: orderData.orderProducts,
            subtotal: orderData.subtotal,
            discount: orderData.discount,
            additionalCharges: orderData.additionalCharges,
            deliveryCost: orderData.deliveryCost,
            taxAmount: orderData.taxAmount,
            totalAmount: orderData.totalAmount,
            paymentMethod: orderData.paymentMethod,
            paymentStatus: orderData.paymentStatus,
            currency: orderData.currency,
            deliveryOption: orderData.deliveryOption,
          }),
        }).catch((err) => console.error("Order notify fetch failed:", err));

        // Only clear cart if we're in checkout mode (not confirm mode)
        if (cartItems && cartItems.length > 0) {
          clearStoreCart(store_slug);
        }

        return {
          success: true,
          orderId: result.orderId,
          orderNumber: orderData.orderNumber,
          fbPurchaseEventStatus: result.fbPurchaseEventStatus,
          payToken: result.payToken,
          message: 'Order placed successfully! Your cart has been cleared.'
        };
      } else {
        throw new Error(result.error || 'Failed to create order');
      }
    } catch (err: any) {
      console.error('❌ Order process error:', err);
      setError(err.message || 'Failed to process order');
      return {
        success: false,
        error: err.message
      };
    } finally {
      setLoading(false);
    }
  };

  return {
    processOrder,
    loading,
    error,
  };
}