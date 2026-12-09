import React from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppProvider, useApp } from "@/context/app-context";
import { ToastProvider, Skeleton } from "@/components/ui";
import { AppShell } from "@/components/shell";
import { Titlebar } from "@/components/titlebar";
import { UpdateChecker } from "@/components/update-checker";
import { LoginPage } from "@/pages/login-page";
import { DashboardPage } from "@/pages/dashboard-page";
import { LeaderboardPage } from "@/pages/leaderboard-page";
import { IdeasPage } from "@/pages/ideas-page";
import { CreateIdeaPage } from "@/pages/create-idea-page";
import { IdeaDetailPage } from "@/pages/idea-detail-page";
import { NotificationsPage } from "@/pages/notifications-page";
import { ProfilePage } from "@/pages/profile-page";
import {
  AdminActivityLogsPage,
  AdminSettingsPage,
  AdminUsersPage,
} from "@/pages/admin-pages";

function AppRoutes() {
  const { user, loading } = useApp();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#F5F5F7]">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/logo.png"
            alt="Sun City"
            className="h-16 w-16 object-contain drop-shadow-md"
          />
          <Skeleton className="h-3 w-32" />
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/login" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="/ideas" element={<IdeasPage defaultScope="all" />} />
        <Route path="/ideas/create" element={<CreateIdeaPage />} />
        <Route path="/ideas/:id" element={<IdeaDetailPage />} />
        <Route path="/my-ideas" element={<IdeasPage defaultScope="mine" />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        {user.role === "super_admin" && (
          <>
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/settings" element={<AdminSettingsPage />} />
            <Route
              path="/admin/activity-logs"
              element={<AdminActivityLogsPage />}
            />
          </>
        )}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </AppShell>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <UpdateChecker />
        <div className="flex h-screen flex-col overflow-hidden bg-[#F5F5F7]">
          <Titlebar />
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <HashRouter>
              <AppRoutes />
            </HashRouter>
          </div>
        </div>
      </AppProvider>
    </ToastProvider>
  );
}
