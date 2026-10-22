"use client";

import { useParams } from "next/navigation";
import { ProductsPage } from "../page";

export default function ProductDetailsPage() {
  const { id } = useParams<{ id: string }>();
  return <ProductsPage detailProductId={id} />;
}
