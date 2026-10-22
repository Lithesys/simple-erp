"use client";

import { useParams } from "next/navigation";
import { DebtPage } from "../../../debt/page";

export default function MobileDebtDetailsPage() {
  const { id } = useParams<{ id: string }>();
  return <DebtPage detailDebtId={id} />;
}
