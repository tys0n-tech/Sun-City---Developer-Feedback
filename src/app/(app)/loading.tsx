import React from "react";
import { Skeleton } from "@/components/ui/skeleton";

export default function AppRouteLoading() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Skeleton className="h-28 w-full rounded-[20px]" />
        <Skeleton className="h-28 w-full rounded-[20px]" />
        <Skeleton className="h-28 w-full rounded-[20px]" />
      </div>
      <Skeleton className="h-64 w-full rounded-[20px]" />
    </div>
  );
}
