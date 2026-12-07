import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { getPublicEnv, isSupabaseConfigured } from "@/lib/env";
import { evaluateUserGate } from "@/lib/auth/gate";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const PUBLIC_PATHS = ["/login", "/api/auth/login"];

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.match(/\.(svg|png|jpg|jpeg|gif|webp|ico|css|js)$/)
  ) {
    return NextResponse.next();
  }

  if (!isSupabaseConfigured()) {
    if (pathname === "/login" || pathname.startsWith("/api/")) {
      return NextResponse.next();
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("setup", "1");
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });
  const { supabaseUrl, supabaseAnonKey } = getPublicEnv();

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options?: CookieOptions }[]) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (isPublicPath(pathname)) {
    if (authUser && pathname === "/login") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
    return response;
  }

  if (!authUser) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "กรุณาเข้าสู่ระบบ" } },
        { status: 401 },
      );
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Check active status, soft-delete, forced password change, and /admin role gate
  try {
    const admin = createAdminSupabaseClient();
    const { data: profile } = await admin
      .from("users")
      .select("is_active, deleted_at, must_change_password, roles(slug)")
      .eq("id", authUser.id)
      .single();

    if (!profile) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: { code: "UNAUTHORIZED", message: "ไม่พบบัญชีผู้ใช้ในระบบ" } },
          { status: 401 },
        );
      }
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }

    const gate = evaluateUserGate(
      {
        is_active: profile.is_active,
        deleted_at: profile.deleted_at,
        must_change_password: profile.must_change_password,
      },
      { pathname },
    );

    if (!gate.ok) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: { code: gate.code, message: gate.message } },
          { status: gate.status },
        );
      }
      const url = request.nextUrl.clone();
      if (gate.code === "PASSWORD_CHANGE_REQUIRED") {
        url.pathname = "/profile";
        url.searchParams.set("forcePasswordChange", "1");
      } else {
        await supabase.auth.signOut();
        url.pathname = "/login";
        url.searchParams.set("error", "suspended");
      }
      return NextResponse.redirect(url);
    }

    const roleObj = Array.isArray(profile.roles)
      ? profile.roles[0]
      : (profile.roles as { slug?: string } | null);
    const roleSlug = roleObj?.slug;

    if (
      (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) &&
      roleSlug !== "super_admin"
    ) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: { code: "FORBIDDEN", message: "สิทธิ์เฉพาะ Super Admin เท่านั้น" } },
          { status: 403 },
        );
      }
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  } catch (err) {
    console.error("[Middleware] Profile verification error:", err);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
