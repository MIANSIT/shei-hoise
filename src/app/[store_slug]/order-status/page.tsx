// app/[store_slug]/order-status/page.tsx - UPDATED WITH PHONE SUPPORT
"use client";
import { storeBase, storeHome } from "@/lib/utils/storePath";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import Link from "next/link";
import { useCurrentCustomer } from "@/lib/hook/useCurrentCustomer";
import { getCustomerOrders } from "@/lib/queries/orders/getCustomerOrders";
import { StoreOrder } from "@/lib/types/order";
import Footer from "../../components/common/Footer";
import OrdersTable from "../../components/orders/CustomerOrderTable";
import OrdersCard from "../../components/orders/CustomerOrderCard";
import { OrdersPageSkeleton } from "../../components/skeletons/OrdersPageSkeleton";
import { EmptyOrdersSkeleton } from "../../components/skeletons/EmptyOrdersSkeleton";
import { UserLoadingSkeleton } from "../../components/skeletons/UserLoadingSkeleton";
import { AnimatePresence } from "framer-motion";
import AnimatedInvoice from "../../components/invoice/AnimatedInvoice";
import { useParams } from "next/navigation";
import { OrderAuthPrompt } from "../../components/auth/OrderAuthPrompt";
import { Button } from "@/components/ui/button";
import { useCheckoutStore } from "@/lib/store/userInformationStore";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Store, Package, ExternalLink, Phone } from "lucide-react";
import { useTranslation } from "@/lib/hook/useTranslation";
import { useLocalNum } from "@/lib/hook/useLocalNum";
import { getTrackingPayments } from "@/lib/queries/onlinePayment/tracking";
import type { PayLink } from "@/lib/queries/onlinePayment/types";

export default function StoreOrdersPage() {
  const params = useParams();
  const storeSlug = params.store_slug as string;
  const t = useTranslation();
  const n = useLocalNum();

  const {
    customer,
    loading: customerLoading,
    error: customerError,
    hasAuthUserId,
    isLoggedIn,
    authEmail,
  } = useCurrentCustomer(storeSlug);

  const [orders, setOrders] = useState<StoreOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<StoreOrder | null>(null);
  const [showInvoice, setShowInvoice] = useState(false);
  // Unpaid online orders of this shop, so each one in the list can have its own Pay button.
  const [payLinks, setPayLinks] = useState<Record<string, PayLink>>({});
  const [checkingPayments, setCheckingPayments] = useState<string[]>([]);
  const { 
    justCreatedAccount, 
    createdAccountEmail, 
    formData, // ✅ Get phone from formData
    clearAccountCreationFlags 
  } = useCheckoutStore();
  
  const isFetchingOrdersRef = useRef(false);
  const mountedRef = useRef(true);

  // Get phone from Zustand store
  const savedPhoneNumber = useMemo(() => formData.phone || "", [formData.phone]);

  // Memoized values
  const isNewlyCreatedAccount = useMemo(
    () =>
      Boolean(
        justCreatedAccount &&
          createdAccountEmail &&
          createdAccountEmail === customer?.email
      ),
    [justCreatedAccount, createdAccountEmail, customer?.email]
  );

  const shouldForceShowOrders = useMemo(
    () => isNewlyCreatedAccount && customer?.auth_user_id,
    [isNewlyCreatedAccount, customer?.auth_user_id]
  );

  // Group orders by store
  const ordersByStore = useMemo(() => {
    const grouped: { [storeSlug: string]: StoreOrder[] } = {};

    orders.forEach((order) => {
      const storeSlug = order.stores?.store_slug || "unknown";
      if (!grouped[storeSlug]) {
        grouped[storeSlug] = [];
      }
      grouped[storeSlug].push(order);
    });

    return grouped;
  }, [orders]);

  // Calculate statistics
  const stats = useMemo(() => {
    const totalOrders = orders.length;
    const totalStores = Object.keys(ordersByStore).length;
    const totalAmount = orders.reduce(
      (sum, order) => sum + (order.total_amount || 0),
      0
    );

    return { totalOrders, totalStores, totalAmount };
  }, [orders, ordersByStore]);

  // Fetch all orders globally
  const fetchOrders = useCallback(async () => {
    if (!customer?.id || isFetchingOrdersRef.current || !mountedRef.current) {
      return;
    }

    // Allow fetching orders if:
    // 1. User is logged in AND has auth_user_id, OR
    // 2. User just created account during checkout (even if not fully logged in yet)
    const shouldFetchOrders =
      (isLoggedIn && hasAuthUserId) || shouldForceShowOrders;
    if (!shouldFetchOrders) {
      setOrders([]);
      setLoadingOrders(false);
      return;
    }

    try {
      isFetchingOrdersRef.current = true;
      setLoadingOrders(true);
      setError(null);
      const customerOrders = await getCustomerOrders(customer.id);
      if (mountedRef.current) {
        setOrders(customerOrders);

        // If this was a newly created account, clear the flags after fetching orders
        if (shouldForceShowOrders) {
          setTimeout(() => {
            clearAccountCreationFlags();
          }, 1000);
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        console.error("Error fetching global orders:", err);
        setError("Failed to load orders. Please try again.");
      }
    } finally {
      if (mountedRef.current) {
        setLoadingOrders(false);
        isFetchingOrdersRef.current = false;
      }
    }
  }, [
    customer?.id,
    isLoggedIn,
    hasAuthUserId,
    shouldForceShowOrders,
    clearAccountCreationFlags,
  ]);

  // Which of these orders still wait for online payment (re-read whenever the list changes, e.g. after paying).
  useEffect(() => {
    let cancelled = false;
    getTrackingPayments(storeSlug)
      .then((result) => {
        if (cancelled) return;
        setCheckingPayments(result.checking);
        setPayLinks(
          Object.fromEntries(
            result.orders.map((o) => [o.orderNumber, { href: `${storeBase(storeSlug)}/pay/${o.token}`, amount: o.amount }]),
          ),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [storeSlug, orders.length]);

  // Optimized effect for fetching orders
  useEffect(() => {
    mountedRef.current = true;

    // Only fetch if customer is loaded and not already fetching
    if (!customerLoading && customer && !isFetchingOrdersRef.current) {
      fetchOrders();
    } else if (!customerLoading && !customer) {
      setOrders([]);
      setLoadingOrders(false);
    }

    return () => {
      mountedRef.current = false;
      isFetchingOrdersRef.current = false;
    };
  }, [customer, customerLoading, fetchOrders]);

  const handleViewInvoice = useCallback((order: StoreOrder) => {
    setSelectedOrder(order);
    setShowInvoice(true);
  }, []);

  // Memoized decision logic
  const isEmailMismatch = useMemo(
    () =>
      isLoggedIn &&
      authEmail &&
      customer?.email &&
      authEmail !== customer.email,
    [isLoggedIn, authEmail, customer?.email]
  );

  // Show loading while checking customer
  if (customerLoading) {
    return <UserLoadingSkeleton />;
  }

  // Show error if customer fetch failed
  if (customerError) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl text-destructive">{t.myOrders.errorTitle}</CardTitle>
            <CardDescription>{t.myOrders.unableLoadCustomer}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="outline"
              onClick={() => window.location.reload()}
              className="w-full"
            >
              {t.myOrders.tryAgain}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // DECISION TREE (in order of priority):

  // 1. Email mismatch - logged in with different email
  if (isEmailMismatch) {
    return (
      <OrderAuthPrompt
        storeSlug={storeSlug}
        customerEmail={customer?.email}
        customerPhone={customer?.phone || savedPhoneNumber}
        hasAuthUserId={hasAuthUserId}
        isLoggedIn={isLoggedIn}
        authEmail={authEmail}
      />
    );
  }

  // 2. Has account but not logged in
  if (!isLoggedIn && hasAuthUserId && customer && !shouldForceShowOrders) {
    return (
      <OrderAuthPrompt
        storeSlug={storeSlug}
        customerEmail={customer.email}
        customerPhone={customer.phone || savedPhoneNumber}
        hasAuthUserId={hasAuthUserId}
        isLoggedIn={isLoggedIn}
        authEmail={authEmail}
      />
    );
  }

  // 3. Guest checkout - no auth_user_id
  if (!isLoggedIn && !hasAuthUserId && customer) {
    return (
      <OrderAuthPrompt
        storeSlug={storeSlug}
        customerEmail={customer.email}
        customerPhone={customer.phone || savedPhoneNumber}
        hasAuthUserId={hasAuthUserId}
        isLoggedIn={isLoggedIn}
        authEmail={authEmail}
      />
    );
  }

  // 4. No customer found at all
  if (!customer) {
    return (
      <OrderAuthPrompt
        storeSlug={storeSlug}
        customerEmail={undefined}
        customerPhone={savedPhoneNumber}
        hasAuthUserId={false}
        isLoggedIn={isLoggedIn}
        authEmail={authEmail}
      />
    );
  }

  // 5. Logged in with matching email and has auth_user_id - SHOW ALL ORDERS

  return (
    <>
      <div className="min-h-screen bg-background text-foreground py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1 className="text-3xl font-bold">{t.myOrders.title}</h1>
                <p className="text-muted-foreground mt-2">
                  {t.myOrders.subtitle}
                </p>
              </div>
              {customer.phone && (
                <Badge variant="outline" className="flex items-center gap-1">
                  <Phone className="h-3 w-3" />
                  {customer.phone}
                </Badge>
              )}
            </div>

            {/* Group orders by store */}
            {Object.keys(ordersByStore).length > 0 && (
              <div className="space-y-8">
                {Object.entries(ordersByStore).map(
                  ([storeSlug, storeOrders]) => (
                    <div key={storeSlug} className="mb-8">
                      <div className="flex items-center gap-3 mb-4">
                        <Store className="h-5 w-5 text-muted-foreground" />
                        <Link
                          href={`${storeHome(storeSlug)}`}
                          className="group flex items-center gap-2 hover:underline"
                        >
                          <h2 className="text-xl font-semibold capitalize">
                            {storeOrders[0].stores?.store_name || storeSlug}
                          </h2>
                          <ExternalLink className="h-4 w-4 opacity-0 group-hover:opacity-70 transition-opacity" />
                        </Link>
                        <Badge variant="secondary">
                          {n(storeOrders.length)}{" "}
                          {storeOrders.length !== 1 ? t.myOrders.orders : t.myOrders.order}
                        </Badge>
                      </div>

                      {/* Desktop Table View */}
                      <div className="hidden lg:block">
                        <OrdersTable
                          orders={storeOrders}
                          payLinks={payLinks}
                          checking={checkingPayments}
                          onViewInvoice={handleViewInvoice}
                        />
                      </div>

                      {/* Mobile Card View */}
                      <div className="lg:hidden space-y-4">
                        <OrdersCard
                          orders={storeOrders}
                          payLinks={payLinks}
                          checking={checkingPayments}
                          onViewInvoice={handleViewInvoice}
                        />
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </div>

          {loadingOrders ? (
            <OrdersPageSkeleton />
          ) : error ? (
            <Card className="border-destructive/20">
              <CardContent className="pt-6">
                <div className="text-center py-8">
                  <div className="text-destructive mb-4">
                    <svg
                      className="h-12 w-12 mx-auto mb-2"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                  </div>
                  <h3 className="font-semibold text-destructive mb-1">
                    {t.myOrders.unableLoadOrdersTitle}
                  </h3>
                  <p className="text-destructive/80 text-sm">{error}</p>
                  <Button
                    variant="outline"
                    className="mt-4"
                    onClick={() => window.location.reload()}
                  >
                    {t.myOrders.tryAgain}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : orders.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="pt-12 pb-12">
                <div className="text-center">
                  <div className="mx-auto w-24 h-24 mb-6 rounded-full bg-muted flex items-center justify-center">
                    <Package className="h-12 w-12 text-muted-foreground" />
                  </div>
                  <h3 className="text-xl font-semibold mb-2">{t.myOrders.noOrdersYetTitle}</h3>
                  <p className="text-muted-foreground mb-6 max-w-md mx-auto">
                    {t.myOrders.noOrdersYetDesc}
                  </p>
                  <Button
                    onClick={() => (window.location.href = `${storeHome(storeSlug)}`)}
                    className="gap-2"
                  >
                    <Store className="h-4 w-4" />
                    {t.myOrders.startShopping}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      {/* Invoice Modal */}
      <AnimatePresence>
        {showInvoice && selectedOrder && (
          <AnimatedInvoice
            isOpen={showInvoice}
            onClose={() => setShowInvoice(false)}
            orderData={selectedOrder}
            showCloseButton={true}
          />
        )}
      </AnimatePresence>

      <Footer />
    </>
  );
}