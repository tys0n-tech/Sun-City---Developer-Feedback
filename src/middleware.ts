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

function redirectWithResponseCookies(
  url: URL,
  source: NextResponse,
): NextResponse {
  const redirectRes = NextResponse.redirect(url);
  for (const c of source.cookies.getAll()) {
    redirectRes.cookies.set(c);
  }
  return redirectRes;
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

  // API routes enforce full auth + active + role + must_change_password inside requireAuth()/requireRole().
  // Skipping duplicate Supabase Auth + DB round-trips in middleware cuts ~400-600ms latency per API call.
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  // Fast-path Next.js client-side RSC prefetches & soft SPA navigations (0ms overhead);
  // full document loads still run the complete server auth + suspension + role gate below,
  // and every API call enforces requireAuth()/requireRole() independently.
  if (
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("purpose") === "prefetch" ||
    request.headers.get("rsc") === "1"
  ) {
    return NextResponse.next();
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
    if (
      authUser &&
      pathname === "/login" &&
      request.nextUrl.searchParams.get("error") !== "suspended"
    ) {
      try {
        const admin = createAdminSupabaseClient();
        const { data: profile } = await admin
          .from("users")
          .select("is_active, deleted_at, must_change_password")
          .eq("id", authUser.id)
          .single();

        if (profile && profile.is_active && !profile.deleted_at) {
          const url = request.nextUrl.clone();
          if (profile.must_change_password) {
            url.pathname = "/profile";
            url.searchParams.set("forcePasswordChange", "1");
          } else {
            url.pathname = "/dashboard";
          }
          return redirectWithResponseCookies(url, response);
        }
      } catch {
        // Stay on /login cleanly if profile lookup fails
      }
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
    return redirectWithResponseCookies(url, response);
  }

  // Check active status, soft-delete, forced password change, and /admin role gate (fail closed)
  try {
    const admin = createAdminSupabaseClient();
    const { data: profile, error: profileError } = await admin
      .from("users")
      .select("is_active, deleted_at, must_change_password, roles(slug)")
      .eq("id", authUser.id)
      .single();

    if (profileError || !profile) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json(
          { error: { code: "UNAUTHORIZED", message: "ไม่พบบัญชีผู้ใช้ในระบบ" } },
          { status: 401 },
        );
      }
      await supabase.auth.signOut();
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return redirectWithResponseCookies(url, response);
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
        if (gate.code === "ACCOUNT_SUSPENDED") {
          await supabase.auth.signOut();
        }
        const errRes = NextResponse.json(
          { error: { code: gate.code, message: gate.message } },
          { status: gate.status },
        );
        for (const c of response.cookies.getAll()) {
          errRes.cookies.set(c);
        }
        return errRes;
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
      return redirectWithResponseCookies(url, response);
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
      return redirectWithResponseCookies(url, response);
    }
  } catch (err) {
    console.error("[Middleware] Profile verification error (failing closed):", err);
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          error: {
            code: "AUTH_SERVICE_UNAVAILABLE",
            message: "ไม่สามารถตรวจสอบสิทธิ์ผู้ใช้งานได้ชั่วคราว กรุณาลองใหม่",
          },
        },
        { status: 503 },
      );
    }
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return redirectWithResponseCookies(url, response);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
