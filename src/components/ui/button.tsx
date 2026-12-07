"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      children,
      type = "button",
      ...props
    },
    ref,
  ) => {
    const variantClasses = {
      primary:
        "bg-[#007AFF] text-white hover:bg-[#0066D6] active:scale-[0.985] shadow-[0_1px_2px_rgba(0,122,255,0.22)]",
      secondary:
        "bg-white text-[#1D1D1F] border border-[#D2D2D7] hover:bg-[#F5F5F7] active:scale-[0.985]",
      ghost:
        "bg-transparent text-[#1D1D1F] hover:bg-[#E5E5EA]/60 active:scale-[0.985]",
      danger:
        "bg-[#FF3B30] text-white hover:bg-[#D70015] active:scale-[0.985] shadow-[0_1px_2px_rgba(255,59,48,0.2)]",
    }[variant];

    const sizeClasses = {
      sm: "h-8 px-3 text-xs rounded-[10px] gap-1.5",
      md: "h-10 px-4 text-sm rounded-[12px] gap-2",
      lg: "h-11 px-5 text-[15px] rounded-[14px] gap-2",
    }[size];

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={cn(
          "inline-flex items-center justify-center font-medium transition-all duration-150 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]/40 disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100",
          variantClasses,
          sizeClasses,
          className,
        )}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";
