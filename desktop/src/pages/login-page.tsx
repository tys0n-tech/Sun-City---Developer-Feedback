import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui";
import { loginWithPassword } from "@/lib/api";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useApp } from "@/context/app-context";
import { APP_BRAND_NAME } from "@/lib/types";

export function LoginPage() {
  const navigate = useNavigate();
  const { refreshUser } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const profile = await loginWithPassword(email, password);
      await refreshUser();
      if (profile.must_change_password) {
        navigate("/profile?forcePasswordChange=1", { replace: true });
      } else {
        navigate("/dashboard", { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "เข้าสู่ระบบไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F5F5F7] px-4 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 h-20 w-20 overflow-hidden rounded-[22px] border border-[#E5E5EA] bg-black shadow-[0_10px_28px_rgba(0,0,0,0.14)]">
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
            โปรแกรมภายในสำหรับทีม Admin และ Developer (Rust Desktop)
          </p>
        </div>

        <div className="apple-surface rounded-[24px] bg-white p-7">
          {!configured && (
            <div className="mb-4 rounded-[12px] border border-[#FF9500]/30 bg-[#FF9500]/10 p-3 text-xs text-[#9A5100]">
              ยังไม่ได้ตั้งค่า <code>VITE_SUPABASE_URL</code> และ{" "}
              <code>VITE_SUPABASE_ANON_KEY</code> ก่อน Build โปรแกรม
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-[12px] border border-[#FF3B30]/25 bg-[#FF3B30]/[0.07] px-3.5 py-2.5 text-xs font-medium text-[#D70015]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                อีเมล
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@suncity.com"
                  className="apple-input h-11 w-full pl-10 pr-4 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                รหัสผ่าน
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="apple-input h-11 w-full pl-10 pr-10 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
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
              disabled={!configured}
              className="w-full"
            >
              เข้าสู่ระบบ
            </Button>
          </form>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[#86868B]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#34C759]" />
            Private Internal System · สงวนสิทธิ์เฉพาะสมาชิกที่ได้รับอนุมัติ
          </p>
        </div>
      </div>
    </div>
  );
}
