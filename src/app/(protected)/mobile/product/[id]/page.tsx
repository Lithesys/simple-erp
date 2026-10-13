"use client";

import { useParams } from "next/navigation";
import { ProductsPage } from "../../../management/products/page";

export default function MobileProductDetailsPage() {
  const { id } = useParams<{ id: string }>();
  return <ProductsPage detailProductId={id} />;
}
