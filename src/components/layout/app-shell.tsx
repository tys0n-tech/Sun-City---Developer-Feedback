"use client";

import React from "react";
import { motion } from "framer-motion";
import { useApp } from "@/components/providers/app-providers";
import { Sidebar } from "./sidebar";
import { MobileNav } from "./mobile-nav";
import { Skeleton } from "@/components/ui/skeleton";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { loadingSession, user } = useApp();

  if (loadingSession) {
    return (
      <div className="flex min-h-screen bg-[#F5F5F7]">
        <div className="hidden w-[264px] border-r border-[#E5E5EA] bg-white/80 p-5 lg:block">
          <Skeleton className="h-9 w-40 mb-6" />
          <Skeleton className="h-10 w-full mb-6" />
          <div className="space-y-2.5">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
        <div className="flex-1 p-6 lg:p-10 space-y-6">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex min-h-screen bg-[#F5F5F7]">
      <div className="sticky top-0 hidden h-screen shrink-0 lg:block">
        <Sidebar />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileNav />
        <motion.main
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-10"
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}
