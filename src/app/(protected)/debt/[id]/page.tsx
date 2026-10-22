"use client";

import { useParams } from "next/navigation";
import { DebtPage } from "../page";

export default function DebtDetailsPage() {
  const { id } = useParams<{ id: string }>();
  return <DebtPage detailDebtId={id} />;
}
