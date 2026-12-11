import type { ReactNode } from "react";
import { mergeClassNames } from "@/lib/class-names";

export function FilterPanel({
  ariaLabel,
  heading = "Bộ lọc",
  icon,
  className,
  children,
}: {
  ariaLabel: string;
  heading?: string;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <aside
      className={mergeClassNames(
        "filter-panel product-filters card",
        className,
      )}
      aria-label={ariaLabel}
    >
      <div className="filter-panel-title">
        {icon && <span aria-hidden="true">{icon}</span>}
        <h2>{heading}</h2>
      </div>
      {children}
    </aside>
  );
}
