import type { ReactNode } from "react";

export type MobileTableToolbarMetric = {
  label: string;
  value: ReactNode;
};

export function MobileTableToolbarMetrics({
  metrics,
}: {
  metrics: readonly MobileTableToolbarMetric[];
}) {
  if (!metrics.length) return null;

  return (
    <section
      className="dashboard-metrics mobile-table-toolbar-metrics"
      aria-label="Thống kê bảng"
    >
      {metrics.map(({ label, value }) => (
        <article className="card dashboard-metric" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
        </article>
      ))}
    </section>
  );
}
