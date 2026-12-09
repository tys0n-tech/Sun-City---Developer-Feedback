import React, { useState } from "react";
import { KeyRound, Save } from "lucide-react";
import { useApp } from "@/context/app-context";
import { changeOwnPassword, updateOwnProfile } from "@/lib/api";
import { Button, Card, RoleBadge, UserAvatar, useToast } from "@/components/ui";

export function ProfilePage() {
  const { user, refreshUser } = useApp();
  const { pushToast } = useToast();

  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [username, setUsername] = useState(user?.username ?? "");
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  if (!user) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateOwnProfile(user.id, {
        display_name: displayName.trim(),
        username: username.trim().toLowerCase(),
      });
      await refreshUser();
      pushToast({ variant: "success", title: "อัปเดตโปรไฟล์เรียบร้อยแล้ว" });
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

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 10) {
      pushToast({
        variant: "error",
        title: "รหัสผ่านใหม่ต้องมีอย่างน้อย 10 ตัวอักษร",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      pushToast({ variant: "error", title: "ยืนยันรหัสผ่านไม่ตรงกัน" });
      return;
    }
    setSavingPw(true);
    try {
      await changeOwnPassword(user.id, newPassword);
      setNewPassword("");
      setConfirmPassword("");
      await refreshUser();
      pushToast({ variant: "success", title: "เปลี่ยนรหัสผ่านเรียบร้อยแล้ว" });
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เปลี่ยนรหัสผ่านไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
          โปรไฟล์และความปลอดภัย
        </h1>
      </div>

      {user.must_change_password && (
        <Card className="border-[#FF9500]/40 bg-[#FF9500]/10 p-4 text-xs font-medium text-[#9A5100]">
          กรุณาเปลี่ยนรหัสผ่านชั่วคราวเป็นรหัสผ่านส่วนตัวใหม่ก่อนใช้งานต่อ
        </Card>
      )}

      <Card className="p-6 space-y-5">
        <div className="flex items-center gap-4">
          <UserAvatar
            name={user.display_name}
            avatarUrl={user.avatar_url}
            size="lg"
            online
          />
          <div>
            <p className="text-base font-semibold text-[#1D1D1F]">
              {user.display_name}
            </p>
            <p className="text-xs text-[#86868B]">{user.email}</p>
            <div className="mt-1.5">
              <RoleBadge role={user.role} />
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4 border-t border-[#F2F2F7] pt-5">
          <div>
            <label className="mb-1 block text-xs font-semibold">ชื่อที่แสดง</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="apple-input h-10 w-full px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Username</label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              className="apple-input h-10 w-full px-3.5 text-sm font-mono"
            />
          </div>
          <Button type="submit" loading={savingProfile}>
            <Save className="h-4 w-4" /> บันทึกโปรไฟล์
          </Button>
        </form>
      </Card>

      <Card className="p-6">
        <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-[#1D1D1F]">
          <KeyRound className="h-4 w-4 text-[#007AFF]" /> เปลี่ยนรหัสผ่าน
        </h2>
        <form onSubmit={handleSavePassword} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">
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
            <label className="mb-1 block text-xs font-semibold">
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
          <Button type="submit" loading={savingPw}>
            อัปเดตรหัสผ่าน
          </Button>
        </form>
      </Card>
    </div>
  );
}
