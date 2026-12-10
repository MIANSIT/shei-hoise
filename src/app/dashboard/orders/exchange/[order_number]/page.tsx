"use client";

import { useParams } from "next/navigation";
import { ExchangeOrder } from "@/app/components/admin/order/exchange/ExchangeOrder";

export default function ExchangeOrderPage() {
  const params = useParams<{ order_number: string }>();
  return <ExchangeOrder orderNumber={decodeURIComponent(params.order_number)} />;
}
