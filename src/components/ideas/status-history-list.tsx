import React from "react";
import { History } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { formatAuthorName, formatDateTimeTh } from "@/lib/format";
import type { IdeaStatusHistoryDTO } from "@/types/domain";

export function StatusHistoryList({
  history,
}: {
  history: IdeaStatusHistoryDTO[];
}) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-2">
        <History className="h-4 w-4 text-[#86868B]" />
        <h3 className="text-[15px] font-semibold text-[#1D1D1F]">
          ประวัติการเปลี่ยนสถานะ ({history.length})
        </h3>
      </div>

      <div className="space-y-3.5">
        {history.map((item) => (
          <div
            key={item.id}
            className="relative border-l-2 border-[#E5E5EA] pl-4 pb-1 last:pb-0"
          >
            <div className="flex flex-wrap items-center gap-2">
              {item.from_status && (
                <>
                  <StatusBadge status={item.from_status} />
                  <span className="text-xs text-[#86868B]">→</span>
                </>
              )}
              <StatusBadge status={item.to_status} />
            </div>
            {item.note && (
              <p className="mt-1.5 text-xs text-[#1D1D1F]">{item.note}</p>
            )}
            <p className="mt-1 text-[11px] text-[#86868B]">
              โดย {formatAuthorName(item.changed_by)} ·{" "}
              {formatDateTimeTh(item.created_at)}
            </p>
          </div>
        ))}
      </div>
    </Card>
  );
}
