"use client";

import { useParams } from "next/navigation";
import { OrdersPage } from "../../../management/orders/page";

export default function MobileOrderDetailsPage() {
  const { id } = useParams<{ id: string }>();
  return <OrdersPage detailOrderId={id} />;
}
