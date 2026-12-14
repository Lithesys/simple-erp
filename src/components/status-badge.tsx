import type { HTMLAttributes, ReactNode } from "react";
import { AppBadge } from "@/components/app-badge";
import { mergeClassNames } from "@/lib/class-names";
import { getStatusTone, type StatusTone } from "@/lib/status-tone";

type StatusBadgeProps = HTMLAttributes<HTMLSpanElement> & {
  status: string;
  tone?: StatusTone;
  children: ReactNode;
};

export function StatusBadge({
  status,
  tone,
  className,
  children,
  ...props
}: StatusBadgeProps) {
  return (
    <AppBadge
      {...props}
      tone={tone ?? getStatusTone(status)}
      className={mergeClassNames("app-status-badge", className)}
    >
      {children}
    </AppBadge>
  );
}
