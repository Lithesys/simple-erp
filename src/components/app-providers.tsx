"use client";

import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import { StoreBrandProvider } from "@/components/store-brand-provider";
import { createClient } from "@/lib/data/client";
import { startQueryRevisionSync } from "@/lib/query-cache";

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  useEffect(() => startQueryRevisionSync(client, createClient()), [client]);
  return (
    <StoreBrandProvider>
      <QueryClientProvider client={client}>
        <DndProvider backend={HTML5Backend}>{children}</DndProvider>
      </QueryClientProvider>
    </StoreBrandProvider>
  );
}
