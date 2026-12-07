"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { AlertCircle, Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sanitizeRedirectPath } from "@/lib/security/redirect";
import { APP_BRAND_NAME } from "@/types/domain";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";
  const suspendedError = searchParams.get("error") === "suspended";
  const setupNotice = searchParams.get("setup") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(
    suspendedError
      ? "บัญชีนี้ถูกระงับการใช้งาน กรุณาติดต่อ Super Admin"
      : null,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = (await res.json()) as {
        data?: { user: { must_change_password: boolean } };
        error?: { message?: string };
      };

      if (!res.ok || !json.data) {
        setError(json.error?.message || "ไม่สามารถเข้าสู่ระบบได้");
        return;
      }

      if (json.data.user.must_change_password) {
        router.replace("/profile?forcePasswordChange=1");
      } else {
        router.replace(sanitizeRedirectPath(nextPath, "/dashboard"));
      }
      router.refresh();
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F5F7] px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 360, damping: 32 }}
        className="w-full max-w-[420px]"
      >
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 h-20 w-20 overflow-hidden rounded-[22px] border border-[#E5E5EA] bg-black shadow-[0_10px_28px_rgba(0,0,0,0.14)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt={APP_BRAND_NAME}
              className="h-full w-full object-cover"
            />
          </div>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
            {APP_BRAND_NAME}
          </h1>
          <p className="mt-1.5 text-sm text-[#86868B]">
            ระบบภายในสำหรับทีม Admin และ Developer
          </p>
        </div>

        <div className="apple-surface rounded-[24px] bg-white p-7 sm:p-8">
          {setupNotice && (
            <div className="mb-5 rounded-[14px] border border-[#FF9500]/30 bg-[#FF9500]/[0.08] p-3.5 text-xs leading-relaxed text-[#9A5100]">
              <p className="font-semibold">ยังไม่ได้ตั้งค่า Supabase Environment</p>
              <p className="mt-1">
                กรุณาคัดลอก <code className="font-mono">.env.example</code> เป็น{" "}
                <code className="font-mono">.env.local</code> แล้วใส่คีย์ Supabase พร้อมรัน SQL
                migrations ตามคู่มือใน <code className="font-mono">README.md</code>
              </p>
            </div>
          )}

          {error && (
            <div className="mb-5 flex items-start gap-2.5 rounded-[14px] border border-[#FF3B30]/25 bg-[#FF3B30]/[0.07] px-3.5 py-3 text-xs font-medium text-[#D70015]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-medium text-[#1D1D1F]"
              >
                อีเมล
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@suncity.local"
                  className="apple-input h-11 w-full pl-10 pr-4 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-medium text-[#1D1D1F]"
              >
                รหัสผ่าน
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="apple-input h-11 w-full pl-10 pr-10 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                  aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              loading={submitting}
              className="mt-2 w-full"
            >
              เข้าสู่ระบบ
            </Button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-[#E5E5EA] pt-5 text-xs text-[#86868B]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#34C759]" />
            <span>Private Internal System · สงวนสิทธิ์เฉพาะสมาชิกที่ได้รับอนุมัติ</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F5F5F7] text-sm text-[#86868B]">
          กำลังโหลด...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
