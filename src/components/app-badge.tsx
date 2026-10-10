import type { HTMLAttributes } from "react";

type AppBadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: "neutral" | "success" | "warning" | "danger";
};

export function AppBadge({
  tone = "neutral",
  className = "",
  ...props
}: AppBadgeProps) {
  const toneClass =
    tone === "success"
      ? "badge-green"
      : tone === "warning"
        ? "badge-amber"
        : tone === "danger"
          ? "badge-red"
          : "";

  return (
    <span
      {...props}
      className={["badge", toneClass, className].filter(Boolean).join(" ")}
    />
  );
}
