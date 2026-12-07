import React from "react";
import { cn } from "@/lib/cn";

export function Card({
  className,
  interactive = false,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        "apple-surface rounded-[18px] bg-white border border-[#E5E5EA]",
        interactive &&
          "transition-all duration-200 hover:border-[#D2D2D7] hover:shadow-[0_6px_28px_rgba(0,0,0,0.055)] hover:-translate-y-[1px]",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
