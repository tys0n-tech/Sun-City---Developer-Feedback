import React, { useCallback, useEffect, useState } from "react";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { DownloadCloud, RefreshCw, Sparkles } from "lucide-react";
import { isTauriRuntime } from "@/lib/tauri";
import { Button, Modal, useToast } from "@/components/ui";

const CHECK_EVENT = "suncity:check-for-updates";

export function triggerManualUpdateCheck(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CHECK_EVENT));
  }
}

export function UpdateChecker() {
  const { pushToast } = useToast();
  const [availableUpdate, setAvailableUpdate] = useState<Update | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progressPct, setProgressPct] = useState<number>(0);

  const runCheck = useCallback(
    async (manual = false) => {
      if (!isTauriRuntime()) {
        if (manual) {
          pushToast({
            variant: "info",
            title: "โหมดเบราว์เซอร์",
            description: "ระบบอัปเดตอัตโนมัติทำงานในโปรแกรม .exe เท่านั้น",
          });
        }
        return;
      }

      try {
        const update = await check();
        if (update) {
          setAvailableUpdate(update);
        } else if (manual) {
          pushToast({
            variant: "success",
            title: "โปรแกรมเป็นเวอร์ชันล่าสุดแล้ว",
          });
        }
      } catch (err) {
        if (manual) {
          pushToast({
            variant: "error",
            title: "ตรวจสอบอัปเดตไม่สำเร็จ",
            description:
              err instanceof Error ? err.message : "ยังไม่มีไฟล์ Release บน GitHub",
          });
        }
      }
    },
    [pushToast],
  );

  useEffect(() => {
    if (!isTauriRuntime()) return;
    // Check silently 3 seconds after launch and every 30 minutes
    const startup = setTimeout(() => void runCheck(false), 3000);
    const interval = setInterval(() => void runCheck(false), 30 * 60 * 1000);
    const onManual = () => void runCheck(true);
    window.addEventListener(CHECK_EVENT, onManual);
    return () => {
      clearTimeout(startup);
      clearInterval(interval);
      window.removeEventListener(CHECK_EVENT, onManual);
    };
  }, [runCheck]);

  const handleInstall = async () => {
    if (!availableUpdate) return;
    setDownloading(true);
    setProgressPct(0);
    try {
      let totalBytes = 0;
      let downloadedBytes = 0;
      await availableUpdate.downloadAndInstall((event) => {
        if (event.event === "Started") {
          totalBytes = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloadedBytes += event.data.chunkLength;
          if (totalBytes > 0) {
            setProgressPct(Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)));
          }
        } else if (event.event === "Finished") {
          setProgressPct(100);
        }
      });
      await relaunch();
    } catch (err) {
      setDownloading(false);
      pushToast({
        variant: "error",
        title: "ดาวน์โหลดอัปเดตไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  return (
    <Modal
      open={Boolean(availableUpdate)}
      onClose={() => {
        if (!downloading) setAvailableUpdate(null);
      }}
      title="มีเวอร์ชันใหม่พร้อมอัปเดต"
    >
      {availableUpdate && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-[14px] border border-[#007AFF]/20 bg-[#007AFF]/[0.06] p-3.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#007AFF] text-white">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#1D1D1F]">
                Sun City Desktop v{availableUpdate.version}
              </p>
              <p className="mt-0.5 text-xs text-[#6E6E73]">
                {availableUpdate.body || "ปรับปรุงประสิทธิภาพและแก้ไขบั๊กใหม่ล่าสุด"}
              </p>
            </div>
          </div>

          {downloading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#6E6E73]">
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#007AFF]" />
                  กำลังดาวน์โหลดและติดตั้งอัปเดต...
                </span>
                <span className="font-semibold text-[#007AFF]">{progressPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5E5EA]">
                <div
                  className="h-full rounded-full bg-[#007AFF] transition-all duration-150"
                  style={{ width: `${Math.max(5, progressPct)}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            {!downloading && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAvailableUpdate(null)}
              >
                ไว้ทีหลัง
              </Button>
            )}
            <Button
              size="sm"
              loading={downloading}
              onClick={() => void handleInstall()}
            >
              <DownloadCloud className="h-4 w-4" />
              อัปเดตและรีสตาร์ททันที
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
