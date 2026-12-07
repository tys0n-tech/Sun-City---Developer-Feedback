import React from "react";
import { cn } from "@/lib/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-[12px] bg-[#E5E5EA]/75",
        className,
      )}
    />
  );
}
