"use client";

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

export type AppButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "default";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant: AppButtonVariant;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
};

const variantClasses: Record<AppButtonVariant, string> = {
  primary: "app-button--primary",
  secondary: "app-button--secondary",
  ghost: "app-button--ghost",
  danger: "app-button--danger",
  default: "app-button--default",
};
const legacyVariantClasses: Record<AppButtonVariant, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  ghost: "btn-quiet",
  danger: "btn-danger",
  default: "btn-default",
};

export const AppButton = forwardRef<HTMLButtonElement, Props>(
  function AppButton(
    {
      variant,
      iconLeft,
      iconRight,
      className = "",
      children,
      ...props
    },
    ref,
  ) {
    const classes = [
      "app-button",
      variantClasses[variant],
      "btn",
      legacyVariantClasses[variant],
      className,
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <button ref={ref} className={classes} {...props}>
        {iconLeft && (
          <span className="app-button-icon app-button-icon--left" aria-hidden="true">
            {iconLeft}
          </span>
        )}
        {children}
        {iconRight && (
          <span className="app-button-icon app-button-icon--right" aria-hidden="true">
            {iconRight}
          </span>
        )}
      </button>
    );
  },
);
