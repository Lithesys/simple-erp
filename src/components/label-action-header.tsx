import type { ReactNode } from "react";
import { Info } from "lucide-react";
import { AppButton } from "@/components/app-button";

type LabelActionHeaderProps = {
  label: ReactNode;
  htmlFor?: string;
  info?: string;
  action?: {
    ariaLabel: string;
    title?: string;
    icon: ReactNode;
    onClick: () => void;
    disabled?: boolean;
  };
  className?: string;
};

export function LabelActionHeader({
  label,
  htmlFor,
  info,
  action,
  className,
}: LabelActionHeaderProps) {
  const heading = htmlFor ? (
    <label className="label-action-header-label" htmlFor={htmlFor}>
      {label}
    </label>
  ) : (
    <span className="label-action-header-label">{label}</span>
  );

  return (
    <div
      className={
        className ? `label-action-header ${className}` : "label-action-header"
      }
    >
      <div className="label-action-header-start">
        {heading}
        {info && (
          <span
            className="label-action-header-info"
            role="img"
            aria-label={info}
            title={info}
            tabIndex={0}
          >
            <Info size={15} aria-hidden="true" />
          </span>
        )}
      </div>
      {action && (
        <AppButton
          variant="ghost"
          type="button"
          aria-label={action.ariaLabel}
          title={action.title ?? action.ariaLabel}
          className="label-action-header-action"
          disabled={action.disabled}
          onClick={action.onClick}
        >
          {action.icon}
        </AppButton>
      )}
    </div>
  );
}
