"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";

type RegisterLoadingSource = (id: string, loading: boolean) => void;

const MainContentLoadingContext = createContext<RegisterLoadingSource | null>(
  null,
);

export function useMainContentLoadingRegistry(
  mainContentRef: RefObject<HTMLElement | null>,
) {
  const [loadingSources, setLoadingSources] = useState<Set<string>>(
    () => new Set(),
  );
  const loadingSourcesRef = useRef(loadingSources);
  const focusTargetRef = useRef<HTMLElement | null>(null);
  const wasLoadingRef = useRef(false);

  const registerLoadingSource = useCallback<RegisterLoadingSource>(
    (id, loading) => {
      const current = loadingSourcesRef.current;
      if (current.has(id) === loading) return;

      const wasLoading = current.size > 0;
      const next = new Set(current);
      if (loading) next.add(id);
      else next.delete(id);

      if (!wasLoading && next.size > 0) {
        const activeElement = document.activeElement;
        focusTargetRef.current =
          activeElement instanceof HTMLElement &&
          mainContentRef.current?.contains(activeElement) &&
          activeElement !== mainContentRef.current &&
          activeElement.matches(
            'input, textarea, select, button, a[href], [role="combobox"], [contenteditable="true"], [tabindex]:not([tabindex="-1"])',
          )
            ? activeElement
            : null;
      }

      loadingSourcesRef.current = next;
      setLoadingSources(next);
    },
    [mainContentRef],
  );

  useLayoutEffect(() => {
    const isLoading = loadingSources.size > 0;
    if (wasLoadingRef.current && !isLoading) {
      const focusTarget = focusTargetRef.current;
      if (
        focusTarget?.isConnected &&
        mainContentRef.current?.contains(focusTarget) &&
        !focusTarget.matches(":disabled") &&
        !focusTarget.closest("[inert]") &&
        document.activeElement !== focusTarget
      ) {
        focusTarget.focus({ preventScroll: true });
      }
      focusTargetRef.current = null;
    }
    wasLoadingRef.current = isLoading;
  }, [loadingSources, mainContentRef]);

  return {
    isLoading: loadingSources.size > 0,
    registerLoadingSource,
  };
}

export function MainContentLoadingProvider({
  registerLoadingSource,
  children,
}: {
  registerLoadingSource: RegisterLoadingSource;
  children: ReactNode;
}) {
  return (
    <MainContentLoadingContext.Provider value={registerLoadingSource}>
      {children}
    </MainContentLoadingContext.Provider>
  );
}

export function useRegisterMainContentLoading(isLoading: boolean) {
  const registerLoadingSource = useContext(MainContentLoadingContext);
  const sourceId = useId();

  useEffect(() => {
    if (!registerLoadingSource) return;
    registerLoadingSource(sourceId, isLoading);
    return () => registerLoadingSource(sourceId, false);
  }, [isLoading, registerLoadingSource, sourceId]);
}

function getElementBounds(element: HTMLElement): DOMRect | null {
  const bounds = element.getBoundingClientRect();
  if (bounds.width > 0 && bounds.height > 0) return bounds;

  const childBounds = Array.from(element.children)
    .map((child) => child.getBoundingClientRect())
    .filter((child) => child.width > 0 && child.height > 0);
  if (!childBounds.length) return null;

  const left = Math.min(...childBounds.map((child) => child.left));
  const top = Math.min(...childBounds.map((child) => child.top));
  const right = Math.max(...childBounds.map((child) => child.right));
  const bottom = Math.max(...childBounds.map((child) => child.bottom));
  return new DOMRect(left, top, right - left, bottom - top);
}

export function useMainContentOverlayStyle(
  targetRef: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  const [style, setStyle] = useState<CSSProperties | null>(null);

  useLayoutEffect(() => {
    if (!enabled) return;

    const target = targetRef.current;
    if (!target) return;

    const updateBounds = () => {
      const bounds = getElementBounds(target);
      if (!bounds) {
        setStyle(null);
        return;
      }

      const top = Math.max(0, bounds.top);
      const left = Math.max(0, bounds.left);
      const right = Math.min(window.innerWidth, bounds.right);
      const bottom = Math.min(window.innerHeight, bounds.bottom);
      const nextStyle =
        right > left && bottom > top
          ? {
              position: "fixed" as const,
              top,
              left,
              width: right - left,
              height: bottom - top,
            }
          : null;

      setStyle((current) => {
        if (
          current?.top === nextStyle?.top &&
          current?.left === nextStyle?.left &&
          current?.width === nextStyle?.width &&
          current?.height === nextStyle?.height
        )
          return current;
        return nextStyle;
      });
    };

    const initialBoundsFrame = window.requestAnimationFrame(updateBounds);
    window.addEventListener("resize", updateBounds);
    window.addEventListener("scroll", updateBounds, true);

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(updateBounds);
    resizeObserver?.observe(target);
    Array.from(target.children).forEach((child) =>
      resizeObserver?.observe(child),
    );

    return () => {
      window.cancelAnimationFrame(initialBoundsFrame);
      window.removeEventListener("resize", updateBounds);
      window.removeEventListener("scroll", updateBounds, true);
      resizeObserver?.disconnect();
    };
  }, [enabled, targetRef]);

  return enabled ? style : null;
}

export function MainContentLoadingOverlay({ style }: { style: CSSProperties }) {
  return (
    <div
      className="main-content-loading-overlay"
      style={style}
      role="status"
      aria-live="polite"
      data-testid="main-content-loading-overlay"
    >
      <span className="main-content-loading-spinner" aria-hidden="true" />
      <span className="main-content-loading-message">
        Đang cập nhật dữ liệu…
      </span>
    </div>
  );
}

export function TableRefreshLock() {
  useRegisterMainContentLoading(true);
  return null;
}
