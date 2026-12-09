import React, { useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellRing,
  CheckCheck,
  Copy,
  Maximize2,
  Minimize2,
  Minus,
  PanelLeft,
  Search,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { isTauriRuntime } from "@/lib/tauri";
import { useApp } from "@/context/app-context";
import { formatRelativeTimeTh } from "@/lib/format";
import { triggerManualUpdateCheck } from "@/components/update-checker";

export function Titlebar({
  isFullscreen = false,
  onToggleFullscreen,
}: {
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}) {
  const {
    user,
    unreadNotifications,
    recentNotifications,
    soundEnabled,
    sidebarCollapsed,
    toggleSidebar,
    toggleSound,
    markOneRead,
    markAllRead,
    testNotification,
  } = useApp();

  const [maximized, setMaximized] = useState(false);
  const [version, setVersion] = useState("1.1.1");
  const [notifOpen, setNotifOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    void getVersion().then(setVersion).catch(() => {});
    const win = getCurrentWindow();
    void win.isMaximized().then(setMaximized).catch(() => {});
    const unlistenPromise = win.onResized(async () => {
      try {
        setMaximized(await win.isMaximized());
      } catch {
        // Ignore
      }
    });
    return () => {
      void unlistenPromise.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    if (!notifOpen) return;
    const onDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [notifOpen]);

  const win = isTauriRuntime() ? getCurrentWindow() : null;

  return (
    <header
      data-tauri-drag-region
      onDoubleClick={() => win && void win.toggleMaximize()}
      className="relative z-40 flex h-[40px] shrink-0 select-none items-center justify-between bg-[#F8F8FA] pl-3 pr-2"
    >
      {/* Left: Exact Antigravity topbar icon cluster */}
      <div data-tauri-drag-region className="flex min-w-0 items-center gap-1">
        <div
          data-tauri-drag-region
          className="mr-1 flex items-center gap-1.5"
          title="Sun City - Developer Feedback"
        >
          <img
            src="/logo.png"
            alt="Sun City"
            data-tauri-drag-region
            className="h-[18px] w-[18px] object-contain"
          />
        </div>

        {user && (
          <>
            <button
              type="button"
              onClick={toggleSidebar}
              title={sidebarCollapsed ? "แสดงแถบเมนู" : "ซ่อนแถบเมนู"}
              className={`flex h-7 w-7 items-center justify-center rounded-[7px] transition-colors cursor-pointer ${
                sidebarCollapsed
                  ? "text-[#18181B] bg-black/[0.06]"
                  : "text-[#52525B] hover:bg-black/[0.05] hover:text-[#18181B]"
              }`}
            >
              <PanelLeft className="h-[15px] w-[15px]" />
            </button>

            <button
              type="button"
              onClick={() => window.history.back()}
              title="ย้อนกลับ"
              className="flex h-7 w-7 items-center justify-center rounded-[7px] text-[#71717A] transition-colors hover:bg-black/[0.05] hover:text-[#18181B] cursor-pointer"
            >
              <ArrowLeft className="h-[14px] w-[14px]" />
            </button>

            <button
              type="button"
              onClick={() => window.history.forward()}
              title="ไปข้างหน้า"
              className="flex h-7 w-7 items-center justify-center rounded-[7px] text-[#71717A] transition-colors hover:bg-black/[0.05] hover:text-[#18181B] cursor-pointer"
            >
              <ArrowRight className="h-[14px] w-[14px]" />
            </button>

            <button
              type="button"
              onClick={() => {
                window.location.hash = "#/ideas";
              }}
              title="ค้นหาข้อเสนอทั้งหมด"
              className="flex h-7 w-7 items-center justify-center rounded-[7px] text-[#71717A] transition-colors hover:bg-black/[0.05] hover:text-[#18181B] cursor-pointer"
            >
              <Search className="h-[14px] w-[14px]" />
            </button>
          </>
        )}
      </div>

      {/* Right: Notification Center + Minimal Version/Update action + Window Controls */}
      <div className="flex items-center gap-0.5">
        {user && (
          <div ref={popoverRef} className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((p) => !p)}
              title="การแจ้งเตือน"
              className={`relative flex h-7 items-center gap-1 rounded-[7px] px-2 text-[12px] font-medium transition-colors cursor-pointer ${
                notifOpen
                  ? "bg-black/[0.07] text-[#18181B]"
                  : "text-[#52525B] hover:bg-black/[0.05] hover:text-[#18181B]"
              }`}
            >
              <Bell className="h-[14px] w-[14px]" />
              {unreadNotifications > 0 && (
                <span className="inline-flex min-w-[15px] items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[10px] font-semibold leading-[15px] text-white">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-[34px] w-[360px] overflow-hidden rounded-[14px] border border-black/[0.08] bg-white shadow-[0_18px_48px_rgba(0,0,0,0.12)]">
                <div className="flex items-center justify-between border-b border-[#F4F4F5] px-4 py-3">
                  <div>
                    <p className="text-[13px] font-semibold text-[#18181B]">
                      การแจ้งเตือน
                    </p>
                    <p className="text-[11px] text-[#71717A]">
                      เด้งแจ้งเตือนผ่าน Windows Desktop อัตโนมัติ
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={toggleSound}
                      title={soundEnabled ? "ปิดเสียงแจ้งเตือน" : "เปิดเสียงแจ้งเตือน"}
                      className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#F4F4F5] hover:text-[#18181B] cursor-pointer"
                    >
                      {soundEnabled ? (
                        <Volume2 className="h-3.5 w-3.5 text-[#007AFF]" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void testNotification()}
                      title="ทดสอบเด้งแจ้งเตือน Windows"
                      className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#F4F4F5] hover:text-[#007AFF] cursor-pointer"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                    </button>
                    {unreadNotifications > 0 && (
                      <button
                        type="button"
                        onClick={() => void markAllRead()}
                        title="อ่านทั้งหมดแล้ว"
                        className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#F4F4F5] hover:text-[#34C759] cursor-pointer"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-[340px] divide-y divide-[#F4F4F5] overflow-y-auto">
                  {recentNotifications.length === 0 ? (
                    <div className="px-4 py-10 text-center text-xs text-[#71717A]">
                      ยังไม่มีการแจ้งเตือน
                    </div>
                  ) : (
                    recentNotifications.slice(0, 10).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={async () => {
                          if (!n.is_read) await markOneRead(n.id);
                          setNotifOpen(false);
                          window.location.hash = n.idea_id
                            ? `#/ideas/${n.idea_id}`
                            : "#/notifications";
                        }}
                        className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-[#F4F4F5]/80 cursor-pointer ${
                          !n.is_read ? "bg-[#007AFF]/[0.04]" : ""
                        }`}
                      >
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            !n.is_read ? "bg-[#007AFF]" : "bg-transparent"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-xs font-semibold text-[#18181B]">
                              {n.title}
                            </p>
                            <span className="shrink-0 text-[10px] text-[#A1A1AA]">
                              {formatRelativeTimeTh(n.created_at)}
                            </span>
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[#71717A]">
                            {n.body}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-[#F4F4F5] bg-[#FAFAFB] px-4 py-2">
                  <button
                    type="button"
                    onClick={() => void testNotification()}
                    className="text-[11px] font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer"
                  >
                    ทดสอบแจ้งเตือน Windows
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      window.location.hash = "#/notifications";
                    }}
                    className="text-[11px] font-medium text-[#007AFF] hover:underline cursor-pointer"
                  >
                    ดูทั้งหมด →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {isTauriRuntime() && (
          <button
            type="button"
            onClick={() => triggerManualUpdateCheck()}
            title="ตรวจสอบอัปเดต"
            className="mr-1 rounded-[7px] px-2 py-1 text-[11.5px] font-medium text-[#52525B] transition-colors hover:bg-black/[0.05] hover:text-[#18181B] cursor-pointer"
          >
            v{version}
          </button>
        )}

        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            title={
              isFullscreen
                ? "ออกจากเต็มจอแบบ macOS (F11)"
                : "เต็มจอแบบ macOS (F11)"
            }
            className={`flex h-7 w-8 items-center justify-center rounded-[7px] transition-colors cursor-pointer ${
              isFullscreen
                ? "bg-black/[0.08] text-[#18181B]"
                : "text-[#52525B] hover:bg-black/[0.06] hover:text-[#18181B]"
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        {win && (
          <>
            <button
              type="button"
              onClick={() => void win.minimize()}
              title="ย่อหน้าต่าง"
              className="flex h-7 w-8 items-center justify-center rounded-[7px] text-[#52525B] transition-colors hover:bg-black/[0.06] hover:text-[#18181B] cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void win.toggleMaximize()}
              title={maximized ? "คืนขนาด" : "ขยายเต็มจอ"}
              className="flex h-7 w-8 items-center justify-center rounded-[7px] text-[#52525B] transition-colors hover:bg-black/[0.06] hover:text-[#18181B] cursor-pointer"
            >
              {maximized ? (
                <Copy className="h-3 w-3" />
              ) : (
                <Square className="h-3 w-3" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void win.hide()}
              title="ย่อลง System Tray"
              className="flex h-7 w-8 items-center justify-center rounded-[7px] text-[#52525B] transition-colors hover:bg-[#FF3B30] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
