import React, { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Copy, Minus, Square, X } from "lucide-react";
import { isTauriRuntime } from "@/lib/tauri";

export function Titlebar() {
  const [maximized, setMaximized] = useState(false);
  const [version, setVersion] = useState("1.0.9");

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

  if (!isTauriRuntime()) return null;

  const win = getCurrentWindow();

  return (
    <header
      data-tauri-drag-region
      onDoubleClick={() => void win.toggleMaximize()}
      className="flex h-10 shrink-0 select-none items-center justify-between border-b border-[#E5E5EA] bg-white/90 pl-3.5 pr-1.5 backdrop-blur-xl"
    >
      <div
        data-tauri-drag-region
        className="flex items-center gap-2.5 min-w-0"
      >
        <img
          src="/logo.png"
          alt="Sun City"
          data-tauri-drag-region
          className="h-5 w-5 object-contain"
        />
        <span
          data-tauri-drag-region
          className="truncate text-xs font-semibold tracking-[-0.01em] text-[#1D1D1F]"
        >
          Sun City - Developer Feedback
        </span>
        <span
          data-tauri-drag-region
          className="rounded-full bg-[#F5F5F7] px-2 py-0.5 text-[10px] font-medium text-[#86868B] border border-[#E5E5EA]"
        >
          v{version}
        </span>
      </div>

      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => void win.minimize()}
          title="ย่อหน้าต่าง"
          className="flex h-7 w-9 items-center justify-center rounded-[8px] text-[#6E6E73] transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F] cursor-pointer"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void win.toggleMaximize()}
          title={maximized ? "คืนขนาด" : "ขยายเต็มจอ"}
          className="flex h-7 w-9 items-center justify-center rounded-[8px] text-[#6E6E73] transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F] cursor-pointer"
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
          className="flex h-7 w-9 items-center justify-center rounded-[8px] text-[#6E6E73] transition-colors hover:bg-[#FF3B30] hover:text-white cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
