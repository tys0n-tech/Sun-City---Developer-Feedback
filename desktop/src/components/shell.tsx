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
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useApp } from "@/context/app-context";
import { RoleBadge, UserAvatar } from "@/components/ui";
import { triggerManualUpdateCheck } from "@/components/update-checker";
import { hideToTray, isTauriRuntime } from "@/lib/tauri";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const { user, unreadNotifications, logout } = useApp();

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
        className={cn(
          "group flex items-center justify-between rounded-[12px] px-3 py-2.5 text-[14px] font-medium transition-all",
          active
            ? "bg-[#007AFF]/10 text-[#007AFF]"
            : "text-[#1D1D1F]/80 hover:bg-[#1D1D1F]/[0.04] hover:text-[#1D1D1F]",
        )}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Icon
            className={cn(
              "h-[18px] w-[18px] shrink-0",
              active ? "text-[#007AFF]" : "text-[#86868B] group-hover:text-[#1D1D1F]",
            )}
          />
          <span className="truncate">{item.label}</span>
        </span>
        {item.href === "/notifications" && unreadNotifications > 0 && (
          <span className="ml-2 inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#FF3B30] px-1.5 py-0.5 text-[11px] font-semibold text-white">
            {unreadNotifications > 99 ? "99+" : unreadNotifications}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="flex flex-1 min-h-0 overflow-hidden bg-[#F5F5F7]">
      <aside className="flex h-full w-[260px] shrink-0 flex-col border-r border-[#E5E5EA] apple-glass">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-[12px] border border-[#E5E5EA] bg-black shadow-sm">
            <img
              src="/logo.jpg"
              alt="Sun City RP"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
              Sun City
            </p>
            <p className="truncate text-[11px] font-medium text-[#86868B]">
              Developer Feedback · Rust
            </p>
          </div>
        </div>

        <div className="px-4 pb-3">
          <Link
            to="/ideas/create"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-[12px] bg-[#007AFF] text-sm font-medium text-white shadow-[0_2px_8px_rgba(0,122,255,0.24)] hover:bg-[#0066D6] transition-all"
          >
            <Plus className="h-4 w-4" />
            สร้างข้อเสนอใหม่
          </Link>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
          <div className="space-y-0.5">{primary.map(renderLink)}</div>
          {admin.length > 0 && (
            <div>
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#86868B]">
                Super Admin
              </p>
              <div className="space-y-0.5">{admin.map(renderLink)}</div>
            </div>
          )}
        </nav>

        <div className="border-t border-[#E5E5EA] p-3.5 space-y-2">
          {isTauriRuntime() && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => void hideToTray()}
                className="flex items-center justify-center gap-1 rounded-[10px] border border-[#E5E5EA] bg-white/70 py-1.5 text-[11px] font-medium text-[#6E6E73] hover:bg-white hover:text-[#1D1D1F] cursor-pointer"
              >
                <Minimize2 className="h-3 w-3" /> ย่อลง Tray
              </button>
              <button
                type="button"
                onClick={() => triggerManualUpdateCheck()}
                className="flex items-center justify-center gap-1 rounded-[10px] border border-[#E5E5EA] bg-white/70 py-1.5 text-[11px] font-medium text-[#6E6E73] hover:bg-white hover:text-[#007AFF] cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" /> ตรวจอัปเดต
              </button>
            </div>
          )}
          <div className="flex items-center gap-2.5 rounded-[14px] border border-[#E5E5EA]/80 bg-white/85 p-2.5">
            <UserAvatar
              name={user.display_name}
              avatarUrl={user.avatar_url}
              size="sm"
              online
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#1D1D1F]">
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
              className="rounded-lg p-1.5 text-[#86868B] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto px-6 py-7 lg:px-9">
        <div className="mx-auto max-w-[1320px]">{children}</div>
      </main>
    </div>
  );
}
