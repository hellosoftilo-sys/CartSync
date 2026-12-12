import React from "react";
import { Loader2 } from "lucide-react";

export interface SubmitButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean;
  loadingText?: string;
  variant?: "primary" | "secondary" | "danger";
}

const variantClasses: Record<
  NonNullable<SubmitButtonProps["variant"]>,
  string
> = {
  primary:
    "bg-[var(--color-primary)] text-white hover:opacity-90 focus:ring-[var(--color-primary)]/30",
  secondary:
    "bg-[var(--color-secondary)] text-white hover:opacity-90 focus:ring-[var(--color-secondary)]/30",
  danger:
    "bg-red-600 text-white hover:bg-red-700 focus:ring-red-500/30",
};

export function SubmitButton({
  children,
  isLoading = false,
  loadingText,
  disabled,
  variant = "primary",
  type = "submit",
  className = "",
  ...props
}: SubmitButtonProps) {
  const isDisabled = Boolean(disabled || isLoading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={isLoading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold shadow-sm transition-all focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {isLoading && (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      )}
      <span>{isLoading && loadingText ? loadingText : children}</span>
    </button>
  );
}
