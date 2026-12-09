import React, { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui";
import { LeaderboardSection } from "@/components/leaderboard-section";

export function LeaderboardPage() {
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#86868B]">
            Team Performance &amp; Leaderboard
          </p>
          <h1 className="mt-1 text-[24px] font-semibold tracking-[-0.03em] text-[#18181B]">
            อันดับผลงานทีม (Leaderboard)
          </h1>
          <p className="mt-0.5 text-sm text-[#71717A]">
            ติดตามผลงานการแก้ไขของ Developer และสถิติการรีพอร์ต/จัดการเคสของ Admin รายบุคคล
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={() => setRefreshKey((k) => k + 1)}
        >
          <RefreshCw className="h-4 w-4" />
          รีเฟรชข้อมูล
        </Button>
      </div>

      <LeaderboardSection refreshKey={refreshKey} />
    </div>
  );
}
