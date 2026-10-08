"use client";

import { AppButton } from "@/components/app-button";

export type ConfirmRequest = {
  title: string;
  message: string;
  confirmLabel?: string;
};

export function ConfirmDialog({
  request,
  onCancel,
  onConfirm,
}: {
  request: ConfirmRequest | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!request) return null;
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <section
        className="modal card confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
      >
        <div className="modal-title">
          <h2 id="confirm-title">{request.title}</h2>
        </div>
        <p id="confirm-message" className="muted">
          {request.message}
        </p>
        <div className="form-actions">
          <AppButton variant="secondary"  onClick={onCancel}>
            Hủy
          </AppButton>
          <AppButton variant="danger"  onClick={onConfirm}>
            {request.confirmLabel || "Xác nhận"}
          </AppButton>
        </div>
      </section>
    </div>
  );
}
