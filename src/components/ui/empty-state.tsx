import React from "react";
import { Inbox } from "lucide-react";

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[18px] border border-dashed border-[#D2D2D7] bg-white/60 px-6 py-14 text-center">
      <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F5F7] text-[#86868B]">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-[15px] font-semibold text-[#1D1D1F]">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-sm text-[#86868B]">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
