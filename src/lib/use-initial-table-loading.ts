"use client";

import { useCallback, useRef, useState } from "react";

/** Keep table content mounted while background queries refresh it. */
export function useInitialTableLoading() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasFinishedInitialLoad = useRef(false);
  const suppressedRefreshes = useRef(0);

  const startLoading = useCallback(() => {
    if (!hasFinishedInitialLoad.current) return;
    if (suppressedRefreshes.current > 0) {
      suppressedRefreshes.current -= 1;
      return;
    }
    setRefreshing(true);
  }, []);

  const suppressNextRefresh = useCallback(() => {
    suppressedRefreshes.current += 1;
  }, []);

  const finishInitialLoad = useCallback(() => {
    if (!hasFinishedInitialLoad.current) {
      hasFinishedInitialLoad.current = true;
      setLoading(false);
    }
    setRefreshing(false);
  }, []);

  return {
    loading,
    refreshing,
    startLoading,
    finishInitialLoad,
    suppressNextRefresh,
  };
}
