"use client";

import React from "react";
import { cn } from "@/lib/cn";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function UserAvatar({
  name,
  avatarUrl,
  size = "md",
  online,
  className,
}: {
  name: string;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  online?: boolean;
  className?: string;
}) {
  const sizeClass = {
    xs: "h-6 w-6 text-[10px]",
    sm: "h-8 w-8 text-xs",
    md: "h-9 w-9 text-xs",
    lg: "h-14 w-14 text-lg",
  }[size];

  const dotClass = {
    xs: "h-2 w-2",
    sm: "h-2.5 w-2.5",
    md: "h-2.5 w-2.5",
    lg: "h-3.5 w-3.5",
  }[size];

  return (
    <div className={cn("relative inline-flex shrink-0", className)}>
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={avatarUrl}
          alt={name}
          className={cn(
            "rounded-full object-cover border border-[#E5E5EA] bg-[#F5F5F7]",
            sizeClass,
          )}
        />
      ) : (
        <div
          className={cn(
            "flex items-center justify-center rounded-full bg-[#007AFF]/12 font-semibold text-[#007AFF] border border-[#007AFF]/15 select-none",
            sizeClass,
          )}
        >
          {getInitials(name)}
        </div>
      )}
      {online !== undefined && (
        <span
          title={online ? "ออนไลน์" : "ออฟไลน์"}
          className={cn(
            "absolute bottom-0 right-0 rounded-full ring-2 ring-white",
            dotClass,
            online ? "bg-[#34C759]" : "bg-[#C7C7CC]",
          )}
        />
      )}
    </div>
  );
}
