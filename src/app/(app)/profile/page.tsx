"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, KeyRound, Save, User } from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import {
  ChunkedDropzone,
  type UploadedAttachmentItem,
} from "@/components/upload/chunked-dropzone";
import { formatDateTimeTh } from "@/lib/format";

function ProfilePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, setUser, refreshSession } = useApp();
  const { pushToast } = useToast();

  const forcedPasswordChange =
    searchParams.get("forcePasswordChange") === "1" ||
    Boolean(user?.must_change_password);

  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [avatarUploads, setAvatarUploads] = useState<UploadedAttachmentItem[]>(
    [],
  );
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (user) {
      setDisplayName(user.display_name);
      setUsername(user.username);
    }
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const completedAvatar = avatarUploads.find(
        (u) => u.state === "completed" && u.sessionId,
      );
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          username,
          ...(completedAvatar ? { avatarUploadSessionId: completedAvatar.sessionId } : {}),
        }),
      });
      const json = (await res.json()) as {
        data?: { user: NonNullable<typeof user> };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message || "อัปเดตโปรไฟล์ไม่สำเร็จ");
      }
      setUser(json.data.user);
      for (const u of avatarUploads) URL.revokeObjectURL(u.previewUrl);
      setAvatarUploads([]);
      pushToast({ variant: "success", title: "บันทึกโปรไฟล์เรียบร้อยแล้ว" });
    } catch (err) {
      pushToast({
        variant: "error",
        title: "บันทึกไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      pushToast({
        variant: "error",
        title: "รหัสผ่านใหม่ไม่ตรงกัน",
      });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch("/api/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        throw new Error(json.error?.message || "ไม่สามารถเปลี่ยนรหัสผ่านได้");
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await refreshSession();
      pushToast({
        variant: "success",
        title: "เปลี่ยนรหัสผ่านเรียบร้อยแล้ว",
      });
      if (forcedPasswordChange) {
        router.replace("/dashboard");
      }
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เปลี่ยนรหัสผ่านไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingPassword(false);
    }
  };

  if (!user) return null;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
          โปรไฟล์ของฉัน
        </h1>
        <p className="mt-1 text-sm text-[#86868B]">
          จัดการข้อมูลส่วนตัว รูปโปรไฟล์ และความปลอดภัยของบัญชี
        </p>
      </div>

      {forcedPasswordChange && (
        <Card className="flex items-start gap-3 border-[#FF9500]/40 bg-[#FF9500]/[0.08] p-4">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#C96900]" />
          <div className="text-sm text-[#8F4B00]">
            <p className="font-semibold">
              กรุณาเปลี่ยนรหัสผ่านชั่วคราวก่อนใช้งานระบบ
            </p>
            <p className="mt-0.5 text-xs">
              บัญชีของคุณถูกตั้งรหัสผ่านชั่วคราวโดย Super Admin กรุณาตั้งรหัสผ่านใหม่ด้านล่าง (อย่างน้อย 10 ตัวอักษร) เพื่อปลดล็อกการใช้งานทุกหน้า
            </p>
          </div>
        </Card>
      )}

      {/* Password Change Card (shown first when forced) */}
      <Card className="p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#F2F2F7] pb-3.5">
          <KeyRound className="h-4 w-4 text-[#007AFF]" />
          <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
            เปลี่ยนรหัสผ่าน
          </h2>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#1D1D1F]">
              รหัสผ่านปัจจุบัน (หรือรหัสผ่านชั่วคราว)
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="apple-input h-10 w-full px-3.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#1D1D1F]">
                รหัสผ่านใหม่ (อย่างน้อย 10 ตัวอักษร)
              </label>
              <input
                type="password"
                required
                minLength={10}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="apple-input h-10 w-full px-3.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#1D1D1F]">
                ยืนยันรหัสผ่านใหม่
              </label>
              <input
                type="password"
                required
                minLength={10}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="apple-input h-10 w-full px-3.5 text-sm"
              />
            </div>
          </div>

          <Button type="submit" loading={savingPassword}>
            <Save className="h-4 w-4" /> อัปเดตรหัสผ่าน
          </Button>
        </form>
      </Card>

      {/* Profile Information Card (hidden while forced temporary password change is pending) */}
      {!forcedPasswordChange && (
      <Card className="p-6 space-y-5">
        <div className="flex items-center gap-4 border-b border-[#F2F2F7] pb-4">
          <UserAvatar
            name={user.display_name}
            avatarUrl={user.avatar_url}
            size="lg"
            online
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-semibold text-[#1D1D1F]">
                {user.display_name}
              </h2>
              <RoleBadge role={user.role} />
            </div>
            <p className="text-xs text-[#86868B]">
              {user.email} · @{user.username}
            </p>
            <p className="mt-0.5 text-[11px] text-[#86868B]">
              สร้างบัญชีเมื่อ {formatDateTimeTh(user.created_at)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#1D1D1F]">
                ชื่อที่แสดง (Display Name)
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="apple-input h-10 w-full px-3.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#1D1D1F]">
                Username (สำหรับ @mention)
              </label>
              <input
                type="text"
                required
                pattern="[a-z0-9_]{3,32}"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase())}
                className="apple-input h-10 w-full px-3.5 text-sm font-mono"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#1D1D1F]">
              <User className="h-3.5 w-3.5 text-[#86868B]" />
              อัปโหลดรูปโปรไฟล์ใหม่
            </label>
            <ChunkedDropzone
              context="avatar"
              maxFiles={1}
              compact
              items={avatarUploads}
              onItemsChange={setAvatarUploads}
            />
          </div>

          <Button
            type="submit"
            variant="secondary"
            loading={savingProfile}
            disabled={avatarUploads.some(
              (u) =>
                u.state === "uploading" ||
                u.state === "initializing" ||
                u.state === "verifying" ||
                u.state === "paused",
            )}
          >
            <Save className="h-4 w-4" /> บันทึกข้อมูลโปรไฟล์
          </Button>
        </form>
      </Card>
      )}
    </div>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="text-sm text-[#86868B]">กำลังโหลด...</div>}>
      <ProfilePageContent />
    </Suspense>
  );
}
