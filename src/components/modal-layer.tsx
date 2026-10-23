"use client";

import {
  useCallback,
  forwardRef,
  useEffect,
  useRef,
  type ComponentPropsWithoutRef,
} from "react";
import { createPortal } from "react-dom";

const activeLayers: Array<{ token: symbol; element: HTMLDivElement }> = [];

function syncModalLayerOrder() {
  activeLayers.forEach(({ element }, index) => {
    const order = index + 1;
    element.dataset.modalLayer = String(order);
    element.style.zIndex = `calc(var(--z-modal) + ${order})`;
  });
}

function useModalLayer(open: boolean) {
  const token = useRef(Symbol("modal-layer"));
  const elementRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = elementRef.current;
    if (!open || !element) return;

    const layerToken = token.current;
    activeLayers.push({ token: layerToken, element });
    syncModalLayerOrder();

    return () => {
      const activeIndex = activeLayers.findIndex(
        (layer) => layer.token === layerToken,
      );
      if (activeIndex !== -1) activeLayers.splice(activeIndex, 1);
      element.style.removeProperty("z-index");
      element.removeAttribute("data-modal-layer");
      syncModalLayerOrder();
    };
  }, [open]);

  return elementRef;
}

type ModalLayerProps = ComponentPropsWithoutRef<"div"> & {
  open?: boolean;
};

export const ModalLayer = forwardRef<HTMLDivElement, ModalLayerProps>(
  function ModalLayer(
    { open = true, className, style, ...props },
    ref,
  ) {
    const elementRef = useModalLayer(open);
    const setElementRef = useCallback(
      (element: HTMLDivElement | null) => {
        elementRef.current = element;
        if (typeof ref === "function") ref(element);
        else if (ref) ref.current = element;
      },
      [elementRef, ref],
    );
    if (!open || typeof document === "undefined") return null;

    return createPortal(
      <div
        {...props}
        ref={setElementRef}
        className={`modal-layer${className ? ` ${className}` : ""}`}
        style={style}
      />,
      document.body,
    );
  },
);
