import React, { useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Bell,
  BellRing,
  CheckCheck,
  Copy,
  Minus,
  PanelLeft,
  Square,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { isTauriRuntime } from "@/lib/tauri";
import { useApp } from "@/context/app-context";
import { formatRelativeTimeTh } from "@/lib/format";

export function Titlebar() {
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
  const [version, setVersion] = useState("1.1.0");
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
      className="relative z-40 flex h-[42px] shrink-0 select-none items-center justify-between border-b border-[#E8E8ED] bg-[#F7F7F9]/95 pl-3 pr-2 backdrop-blur-xl"
    >
      {/* Left: Sidebar Toggle + Logo + Workspace Title */}
      <div data-tauri-drag-region className="flex min-w-0 items-center gap-2">
        {user && (
          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? "ขยายแถบเมนู" : "ย่อแถบเมนู"}
            className="flex h-7 w-7 items-center justify-center rounded-[8px] text-[#71717A] transition-colors hover:bg-black/[0.06] hover:text-[#18181B] cursor-pointer"
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        )}
        <img
          src="/logo.png"
          alt="Sun City"
          data-tauri-drag-region
          className="h-5 w-5 object-contain"
        />
        <span
          data-tauri-drag-region
          className="truncate text-[12.5px] font-semibold tracking-[-0.01em] text-[#18181B]"
        >
          Sun City
        </span>
        <span
          data-tauri-drag-region
          className="hidden sm:inline text-[12px] text-[#A1A1AA]"
        >
          /
        </span>
        <span
          data-tauri-drag-region
          className="hidden sm:inline truncate text-[12px] font-medium text-[#71717A]"
        >
          Developer Feedback
        </span>
        <span
          data-tauri-drag-region
          className="rounded-full border border-black/[0.07] bg-white px-2 py-0.5 text-[10px] font-medium text-[#71717A]"
        >
          v{version}
        </span>
      </div>

      {/* Right: Notification Bell Popover + Window Controls */}
      <div className="flex items-center gap-1">
        {user && (
          <div ref={popoverRef} className="relative mr-1">
            <button
              type="button"
              onClick={() => setNotifOpen((p) => !p)}
              title="การแจ้งเตือน"
              className={`relative flex h-7 items-center gap-1.5 rounded-[8px] px-2 text-xs font-medium transition-colors cursor-pointer ${
                notifOpen
                  ? "bg-white text-[#18181B] shadow-xs border border-black/[0.07]"
                  : "text-[#71717A] hover:bg-black/[0.06] hover:text-[#18181B]"
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              {unreadNotifications > 0 && (
                <span className="inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[10px] font-semibold text-white">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-[36px] w-[360px] overflow-hidden rounded-[16px] border border-[#E4E4E7] bg-white shadow-[0_20px_50px_rgba(0,0,0,0.14)]">
                <div className="flex items-center justify-between border-b border-[#F4F4F5] px-4 py-3">
                  <div>
                    <p className="text-[13px] font-semibold text-[#18181B]">
                      การแจ้งเตือน
                    </p>
                    <p className="text-[11px] text-[#71717A]">
                      แจ้งเตือนแบบเรียลไทม์ + Windows Desktop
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
                      title="ทดสอบแจ้งเตือน Windows"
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

                <div className="border-t border-[#F4F4F5] bg-[#FAFAFB] px-4 py-2 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      window.location.hash = "#/notifications";
                    }}
                    className="text-xs font-medium text-[#007AFF] hover:underline cursor-pointer"
                  >
                    ดูการแจ้งเตือนทั้งหมด →
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {win && (
          <>
            <button
              type="button"
              onClick={() => void win.minimize()}
              title="ย่อหน้าต่าง"
              className="flex h-7 w-8 items-center justify-center rounded-[7px] text-[#71717A] transition-colors hover:bg-black/[0.06] hover:text-[#18181B] cursor-pointer"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void win.toggleMaximize()}
              title={maximized ? "คืนขนาด" : "ขยายเต็มจอ"}
              className="flex h-7 w-8 items-center justify-center rounded-[7px] text-[#71717A] transition-colors hover:bg-black/[0.06] hover:text-[#18181B] cursor-pointer"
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
              className="flex h-7 w-8 items-center justify-center rounded-[7px] text-[#71717A] transition-colors hover:bg-[#FF3B30] hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
