"use client";

import { useEffect, useState } from "react";

const AUTO_PRINT_STORAGE_PREFIX = "erp-preference:system:v1:autoPrint:";
const AUTO_CLOSE_COMPLETED_ORDER_PREFIX =
  "erp-preference:system:v1:autoCloseCompletedOrder:";
const SILENT_PRINT_STORAGE_KEY = "erp-preference:system:v1:silentPrint";

export function getSilentPrintSetting() {
  try {
    return localStorage.getItem(SILENT_PRINT_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

export function useSilentPrintSetting() {
  const [enabled, setEnabled] = useState(true);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SILENT_PRINT_STORAGE_KEY);
      // Settings hydrate from browser storage after server markup is sent.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEnabled(saved === null ? true : JSON.parse(saved) === true);
    } catch {
      setEnabled(true);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(SILENT_PRINT_STORAGE_KEY, JSON.stringify(enabled));
    } catch {
      // Printing can continue with the in-memory preference if storage fails.
    }
  }, [enabled, loaded]);

  return [enabled, setEnabled, loaded] as const;
}

export function useAutoPrintSetting(userId: string | null) {
  const [enabled, setEnabled] = useState(true);
  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null);
  const storageKey = userId ? `${AUTO_PRINT_STORAGE_PREFIX}${userId}` : null;

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = localStorage.getItem(storageKey);
      // Settings hydrate from browser storage after server markup is sent.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEnabled(saved === null ? true : JSON.parse(saved) === true);
    } catch {
      setEnabled(true);
    }
    setLoadedStorageKey(storageKey);
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || loadedStorageKey !== storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(enabled));
    } catch {
      // A browser storage limit should not block settings or invoice editing.
    }
  }, [enabled, loadedStorageKey, storageKey]);

  return [
    enabled,
    setEnabled,
    Boolean(storageKey && loadedStorageKey === storageKey),
  ] as const;
}

export function useAutoCloseCompletedOrderSetting(userId: string | null) {
  const [enabled, setEnabled] = useState(false);
  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null);
  const storageKey = userId
    ? `${AUTO_CLOSE_COMPLETED_ORDER_PREFIX}${userId}`
    : null;

  useEffect(() => {
    if (!storageKey) return;
    try {
      const saved = localStorage.getItem(storageKey);
      // Hydrate the device preference after server markup is rendered.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEnabled(saved === "true");
    } catch {
      setEnabled(false);
    }
    setLoadedStorageKey(storageKey);
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || loadedStorageKey !== storageKey) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(enabled));
    } catch {
      // Keep the setting usable for this session if browser storage is unavailable.
    }
  }, [enabled, loadedStorageKey, storageKey]);

  return [
    enabled,
    setEnabled,
    Boolean(storageKey && loadedStorageKey === storageKey),
  ] as const;
}
