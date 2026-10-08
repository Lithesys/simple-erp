"use client";

import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
  wrapperClassName?: string;
};

function mergeClasses(...classes: Array<string | undefined>) {
  return [...new Set(classes.flatMap((value) => value?.split(/\s+/) ?? []))]
    .filter(Boolean)
    .join(" ");
}

export const AppInput = forwardRef<HTMLInputElement, Props>(
  function AppInput(
    {
      type,
      className,
      wrapperClassName = "",
      iconLeft,
      iconRight,
      ...props
    },
    ref,
  ) {
    const isChoice = type === "checkbox" || type === "radio";
    const inputClassName = mergeClasses(
      isChoice ? "app-choice-input" : type === "hidden" ? undefined : "field",
      className,
    );
    const input = (
      <input
        {...props}
        ref={ref}
        type={type}
        className={inputClassName || undefined}
      />
    );

    if (!iconLeft && !iconRight) return input;

    return (
      <span
        className={mergeClasses(
          "app-input-shell",
          iconLeft ? "app-input-shell--leading" : undefined,
          iconRight ? "app-input-shell--trailing" : undefined,
          wrapperClassName,
        )}
      >
        {iconLeft && (
          <span className="app-input-icon app-input-icon--left" aria-hidden="true">
            {iconLeft}
          </span>
        )}
        {input}
        {iconRight && (
          <span className="app-input-icon app-input-icon--right" aria-hidden="true">
            {iconRight}
          </span>
        )}
      </span>
    );
  },
);
