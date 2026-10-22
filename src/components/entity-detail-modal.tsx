"use client";

import { createPortal } from "react-dom";
import { useRef } from "react";
import { mergeClassNames } from "@/lib/class-names";
import { useDialogBehavior } from "@/lib/use-dialog-behavior";

export function EntityDetailModal({
  open,
  onClose,
  children,
  className,
  panelClassName,
  ariaLabel,
  presentation = "overlay",
  portal = false,
  renderWhenClosed = false,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  panelClassName?: string;
  ariaLabel?: string;
  presentation?: "overlay" | "inline";
  portal?: boolean;
  renderWhenClosed?: boolean;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogBehavior(open && presentation === "overlay", dialogRef, onClose);

  if (!open) return renderWhenClosed ? <>{children}</> : null;
  if (presentation === "inline") return <>{children}</>;

  const modal = (
    <div
      ref={dialogRef}
      className={mergeClassNames("modal-backdrop no-print", className)}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {panelClassName ? (
        <section
          className={mergeClassNames("modal card", panelClassName)}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
        >
          {children}
        </section>
      ) : (
        children
      )}
    </div>
  );

  if (portal && typeof document !== "undefined")
    return createPortal(modal, document.body);
  return modal;
}
