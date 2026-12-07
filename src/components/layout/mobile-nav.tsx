"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  FolderHeart,
  LayoutDashboard,
  Lightbulb,
  Menu,
  Plus,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Sidebar } from "./sidebar";
import { cn } from "@/lib/cn";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const { unreadNotifications } = useApp();

  const bottomItems = [
    { href: "/dashboard", label: "ภาพรวม", icon: LayoutDashboard },
    { href: "/ideas", label: "ข้อเสนอ", icon: Lightbulb },
    { href: "/my-ideas", label: "ของฉัน", icon: FolderHeart },
    { href: "/notifications", label: "แจ้งเตือน", icon: Bell },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#E5E5EA] apple-glass px-4 lg:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="rounded-xl p-2 text-[#1D1D1F] hover:bg-black/5 cursor-pointer"
            aria-label="เปิดเมนู"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link href="/dashboard" prefetch={true} className="flex items-center gap-2">
            <span className="h-8 w-8 overflow-hidden rounded-[9px] border border-[#E5E5EA] bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.jpg"
                alt="Sun City RP"
                className="h-full w-full object-cover"
              />
            </span>
            <span className="text-sm font-semibold tracking-[-0.015em] text-[#1D1D1F]">
              Sun City
            </span>
          </Link>
        </div>
        <Link
          href="/ideas/create"
          prefetch={true}
          className="inline-flex h-8 items-center gap-1 rounded-[10px] bg-[#007AFF] px-3 text-xs font-medium text-white"
        >
          <Plus className="h-3.5 w-3.5" /> สร้างใหม่
        </Link>
      </header>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 bg-black/30 backdrop-blur-[4px]"
            />
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
              className="relative z-10 h-full w-[264px]"
            >
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="ปิดเมนู"
                className="absolute right-3 top-4 z-20 rounded-full p-1.5 text-[#86868B] hover:bg-black/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
              <Sidebar onNavigate={() => setOpen(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-[#E5E5EA] apple-glass px-2 py-1.5 lg:hidden">
        {bottomItems.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              className={cn(
                "relative flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium",
                active ? "text-[#007AFF]" : "text-[#86868B]",
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
              {item.href === "/notifications" && unreadNotifications > 0 && (
                <span className="absolute right-2 top-0.5 h-2 w-2 rounded-full bg-[#FF3B30]" />
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
