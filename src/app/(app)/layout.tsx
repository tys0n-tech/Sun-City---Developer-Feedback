import React from "react";
import { redirect } from "next/navigation";
import { getOptionalSession } from "@/lib/auth/session";
import { getPublicSystemSettings } from "@/lib/settings/service";
import { AppProviders } from "@/components/providers/app-providers";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [session, settings] = await Promise.all([
    getOptionalSession().catch(() => null),
    getPublicSystemSettings().catch(() => null),
  ]);

  if (!session || !session.user.is_active || session.user.deleted_at) {
    redirect("/login");
  }

  return (
    <AppProviders initialUser={session.user} initialSettings={settings}>
      <AppShell>{children}</AppShell>
    </AppProviders>
  );
}
