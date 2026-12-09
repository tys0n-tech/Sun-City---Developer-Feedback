import React from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Activity,
  Bell,
  FolderHeart,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Minimize2,
  Plus,
  RefreshCw,
  Settings,
  UserCircle,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useApp } from "@/context/app-context";
import { RoleBadge, UserAvatar } from "@/components/ui";
import { triggerManualUpdateCheck } from "@/components/update-checker";
import { hideToTray, isTauriRuntime } from "@/lib/tauri";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const {
    user,
    unreadNotifications,
    soundEnabled,
    sidebarCollapsed,
    toggleSound,
    logout,
  } = useApp();

  if (!user) return null;

  const primary = [
    { href: "/dashboard", label: "ภาพรวม", icon: LayoutDashboard },
    { href: "/ideas", label: "ข้อเสนอทั้งหมด", icon: Lightbulb },
    { href: "/my-ideas", label: "ข้อเสนอของฉัน", icon: FolderHeart },
    { href: "/notifications", label: "การแจ้งเตือน", icon: Bell },
    { href: "/profile", label: "โปรไฟล์", icon: UserCircle },
  ];

  const admin =
    user.role === "super_admin"
      ? [
          { href: "/admin/users", label: "จัดการสมาชิก", icon: Users },
          { href: "/admin/settings", label: "ตั้งค่าระบบ", icon: Settings },
          { href: "/admin/activity-logs", label: "ประวัติกิจกรรม", icon: Activity },
        ]
      : [];

  const renderLink = (item: {
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }) => {
    const Icon = item.icon;
    const active =
      pathname === item.href ||
      (item.href !== "/dashboard" &&
        item.href !== "/ideas" &&
        pathname.startsWith(item.href)) ||
      (item.href === "/ideas" &&
        pathname.startsWith("/ideas") &&
        pathname !== "/ideas/create");

    return (
      <Link
        key={item.href}
        to={item.href}
        title={sidebarCollapsed ? item.label : undefined}
        className={cn(
          "group relative flex items-center rounded-[10px] text-[13px] font-medium transition-all duration-150",
          sidebarCollapsed
            ? "mx-auto h-10 w-10 justify-center"
            : "justify-between px-2.5 py-2",
          active
            ? "bg-white text-[#18181B] shadow-[0_1px_3px_rgba(0,0,0,0.06)] ring-1 ring-black/[0.06]"
            : "text-[#52525B] hover:bg-black/[0.04] hover:text-[#18181B]",
        )}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon
            className={cn(
              "h-[17px] w-[17px] shrink-0 transition-colors",
              active
                ? "text-[#007AFF]"
                : "text-[#71717A] group-hover:text-[#18181B]",
            )}
          />
          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
        </span>

        {item.href === "/notifications" && unreadNotifications > 0 && (
          sidebarCollapsed ? (
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#FF3B30] ring-2 ring-[#F7F7F9]" />
          ) : (
            <span className="ml-2 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#FF3B30] px-1.5 py-0.5 text-[10px] font-semibold text-white">
              {unreadNotifications > 99 ? "99+" : unreadNotifications}
            </span>
          )
        )}
      </Link>
    );
  };

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-[#F7F7F9]">
      {/* Antigravity-style Collapsible Sidebar */}
      <aside
        className={cn(
          "flex h-full shrink-0 flex-col border-r border-[#E8E8ED] bg-[#F7F7F9] transition-all duration-200",
          sidebarCollapsed ? "w-[68px]" : "w-[244px]",
        )}
      >
        {/* Primary CTA */}
        <div className={cn("pt-3.5 pb-2", sidebarCollapsed ? "px-3" : "px-3")}>
          <Link
            to="/ideas/create"
            title="สร้างข้อเสนอใหม่"
            className={cn(
              "flex items-center justify-center gap-2 rounded-[10px] bg-[#18181B] text-[13px] font-medium text-white shadow-xs transition-all hover:bg-[#27272A] active:scale-[0.985]",
              sidebarCollapsed ? "h-10 w-10 mx-auto" : "h-9 w-full px-3",
            )}
          >
            <Plus className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>สร้างข้อเสนอใหม่</span>}
          </Link>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 space-y-5 overflow-y-auto px-2.5 py-2">
          <div>
            {!sidebarCollapsed && (
              <p className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#A1A1AA]">
                Workspace
              </p>
            )}
            <div className="space-y-0.5">{primary.map(renderLink)}</div>
          </div>

          {admin.length > 0 && (
            <div>
              {!sidebarCollapsed ? (
                <p className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#A1A1AA]">
                  Super Admin
                </p>
              ) : (
                <div className="mx-3 my-2 h-px bg-[#E4E4E7]" />
              )}
              <div className="space-y-0.5">{admin.map(renderLink)}</div>
            </div>
          )}
        </nav>

        {/* Bottom Utility & User Footer */}
        <div className="border-t border-[#E8E8ED] p-2.5 space-y-2">
          {!sidebarCollapsed ? (
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                onClick={toggleSound}
                title={soundEnabled ? "ปิดเสียงแจ้งเตือน" : "เปิดเสียงแจ้งเตือน"}
                className="flex items-center justify-center gap-1 rounded-[8px] border border-black/[0.06] bg-white py-1.5 text-[11px] font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer"
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-[#007AFF]" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5 text-[#A1A1AA]" />
                )}
              </button>
              {isTauriRuntime() && (
                <>
                  <button
                    type="button"
                    onClick={() => void hideToTray()}
                    title="ย่อลง System Tray"
                    className="flex items-center justify-center gap-1 rounded-[8px] border border-black/[0.06] bg-white py-1.5 text-[11px] font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerManualUpdateCheck()}
                    title="ตรวจสอบอัปเดต"
                    className="flex items-center justify-center gap-1 rounded-[8px] border border-black/[0.06] bg-white py-1.5 text-[11px] font-medium text-[#52525B] hover:text-[#007AFF] cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={toggleSound}
                title={soundEnabled ? "ปิดเสียงแจ้งเตือน" : "เปิดเสียงแจ้งเตือน"}
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#71717A] hover:bg-black/[0.05] cursor-pointer"
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-[#007AFF]" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>
              {isTauriRuntime() && (
                <button
                  type="button"
                  onClick={() => triggerManualUpdateCheck()}
                  title="ตรวจสอบอัปเดต"
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[#71717A] hover:bg-black/[0.05] hover:text-[#007AFF] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          <div
            className={cn(
              "flex items-center rounded-[12px] border border-black/[0.06] bg-white p-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]",
              sidebarCollapsed ? "justify-center" : "gap-2.5",
            )}
          >
            <UserAvatar
              name={user.display_name}
              avatarUrl={user.avatar_url}
              size="sm"
              online
            />
            {!sidebarCollapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#18181B]">
                    {user.display_name}
                  </p>
                  <div className="mt-0.5">
                    <RoleBadge role={user.role} />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  title="ออกจากระบบ"
                  className="rounded-lg p-1.5 text-[#A1A1AA] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* Main Workspace Canvas (Antigravity elevated light surface) */}
      <main className="flex-1 overflow-y-auto bg-[#FBFBFD] px-6 py-6 lg:px-8">
        <div className="mx-auto max-w-[1320px]">{children}</div>
      </main>
    </div>
  );
}
