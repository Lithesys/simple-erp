"use client";

import { useCallback, useRef, useState } from "react";

/** Keep table content mounted while background queries refresh it. */
export function useInitialTableLoading() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const hasFinishedInitialLoad = useRef(false);

  const startLoading = useCallback(() => {
    if (hasFinishedInitialLoad.current) setRefreshing(true);
  }, []);

  const finishInitialLoad = useCallback(() => {
    if (!hasFinishedInitialLoad.current) {
      hasFinishedInitialLoad.current = true;
      setLoading(false);
    }
    setRefreshing(false);
  }, []);

  return { loading, refreshing, startLoading, finishInitialLoad };
}
