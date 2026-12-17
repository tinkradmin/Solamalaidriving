import React from "react";

type Tone = "success" | "warning" | "error" | "info" | "neutral" | "primary";

const TONE_CLASSES: Record<Tone, string> = {
  success: "bg-success-container text-on-success-container",
  warning: "bg-warning-container text-on-warning-container",
  error: "bg-light-error-container text-light-on-error-container",
  info: "bg-light-secondary-container text-light-on-secondary-container",
  neutral: "bg-light-surface-container text-light-on-surface-variant",
  primary: "bg-light-primary text-light-on-primary",
};

export function StatusBadge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: Tone;
}) {
  return (
    <span
      className={`inline-flex items-center px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm whitespace-nowrap ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}
