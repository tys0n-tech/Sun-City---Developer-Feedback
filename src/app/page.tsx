import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { getOptionalSession } from "@/lib/auth/session";

export default async function HomePage() {
  if (!isSupabaseConfigured()) {
    redirect("/login?setup=1");
  }
  const session = await getOptionalSession().catch(() => null);
  if (session && session.user.is_active && !session.user.deleted_at) {
    redirect("/dashboard");
  }
  redirect("/login");
}
