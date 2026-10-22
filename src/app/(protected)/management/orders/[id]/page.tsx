"use client";

import { useParams } from "next/navigation";
import { OrdersPage } from "../page";

export default function OrderDetailsPage() {
  const { id } = useParams<{ id: string }>();
  return <OrdersPage detailOrderId={id} />;
}
