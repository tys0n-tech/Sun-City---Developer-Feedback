import React from "react";
import { AppProviders } from "@/components/providers/app-providers";
import { AppShell } from "@/components/layout/app-shell";

// Keeping the app shell layout static allows Next.js to prerender and CDN-cache
// all client pages under /(app)/* so sidebar/menu navigation switches in ~0ms
// with zero Vercel serverless RSC round-trips. Auth, suspension, forced password
// change, and /admin role gates are enforced in middleware.ts on document loads
// and in every /api/* route via requireAuth()/requireRole().
export default function AuthenticatedAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AppProviders>
      <AppShell>{children}</AppShell>
    </AppProviders>
  );
}
