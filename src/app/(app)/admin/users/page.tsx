"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  History,
  KeyRound,
  Pencil,
  Search,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AppleSelect } from "@/components/ui/select";
import { UserAvatar } from "@/components/ui/avatar";
import { RoleBadge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { formatDateTimeTh } from "@/lib/format";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import type { RoleSlug } from "@/types/database";
import type { UserProfile } from "@/types/domain";

export default function AdminUsersPage() {
  const { user: currentUser, onlineUserIds } = useApp();
  const { pushToast } = useToast();

  const cachedUsers = getClientCache<UserProfile[]>("admin:users:::");
  const [users, setUsers] = useState<UserProfile[]>(cachedUsers ?? []);
  const [loading, setLoading] = useState(!cachedUsers);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newRole, setNewRole] = useState<RoleSlug>("admin");
  const [creating, setCreating] = useState(false);

  // One-time temporary password reveal modal
  const [revealedTempPassword, setRevealedTempPassword] = useState<{
    title: string;
    email: string;
    password: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  // Edit modal
  const [editTarget, setEditTarget] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [editRole, setEditRole] = useState<RoleSlug>("admin");
  const [savingEdit, setSavingEdit] = useState(false);

  // Confirm dialogs
  const [suspendTarget, setSuspendTarget] = useState<UserProfile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // User activity drawer modal
  const [activityTarget, setActivityTarget] = useState<UserProfile | null>(null);
  const [userLogs, setUserLogs] = useState<
    Array<{ id: string; action: string; created_at: string; metadata: Record<string, unknown> }>
  >([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const loadUsers = useCallback(async () => {
    const key = `admin:users:${q}:${roleFilter}:${statusFilter}`;
    const hit = getClientCache<UserProfile[]>(key);
    if (hit) {
      setUsers(hit);
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const qs = new URLSearchParams();
      if (q) qs.set("q", q);
      if (roleFilter) qs.set("role", roleFilter);
      if (statusFilter) qs.set("status", statusFilter);
      const res = await fetch(`/api/admin/users?${qs.toString()}`);
      const json = (await res.json()) as { data?: { users: UserProfile[] } };
      if (json.data?.users) {
        setClientCache(key, json.data.users);
        setUsers(json.data.users);
      }
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter, statusFilter]);

  const firstLoadRef = React.useRef(true);
  useEffect(() => {
    if (firstLoadRef.current) {
      firstLoadRef.current = false;
      void loadUsers();
      return;
    }
    const t = setTimeout(() => void loadUsers(), q ? 150 : 0);
    return () => clearTimeout(t);
  }, [loadUsers, q]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newEmail,
          username: newUsername,
          displayName: newDisplayName,
          role: newRole,
        }),
      });
      const json = (await res.json()) as {
        data?: { user: UserProfile; temporaryPassword: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message || "สร้างสมาชิกไม่สำเร็จ");
      }
      setCreateOpen(false);
      setNewEmail("");
      setNewUsername("");
      setNewDisplayName("");
      setNewRole("admin");
      setRevealedTempPassword({
        title: "สร้างบัญชีสมาชิกสำเร็จ",
        email: json.data.user.email,
        password: json.data.temporaryPassword,
      });
      await loadUsers();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "สร้างบัญชีไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/users/${editTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: editName,
          username: editUsername,
          role: editRole,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message || "แก้ไขไม่สำเร็จ");
      pushToast({ variant: "success", title: "อัปเดตข้อมูลสมาชิกแล้ว" });
      setEditTarget(null);
      await loadUsers();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "แก้ไขไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSuspendConfirm = async () => {
    if (!suspendTarget) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${suspendTarget.id}/suspend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suspend: suspendTarget.is_active }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message || "ดำเนินการไม่สำเร็จ");
      pushToast({
        variant: "success",
        title: suspendTarget.is_active
          ? "ระงับบัญชีผู้ใช้แล้ว"
          : "เปิดใช้งานบัญชีอีกครั้งแล้ว",
      });
      setSuspendTarget(null);
      await loadUsers();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    setActionLoading(true);
    try {
      const res = await fetch(
        `/api/admin/users/${resetTarget.id}/reset-password`,
        { method: "POST" },
      );
      const json = (await res.json()) as {
        data?: { temporaryPassword: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message || "รีเซ็ตรหัสผ่านไม่สำเร็จ");
      }
      setRevealedTempPassword({
        title: "รีเซ็ตรหัสผ่านสำเร็จ",
        email: resetTarget.email,
        password: json.data.temporaryPassword,
      });
      setResetTarget(null);
      await loadUsers();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "รีเซ็ตรหัสผ่านไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message || "ลบบัญชีไม่สำเร็จ");
      pushToast({ variant: "success", title: "ลบบัญชีสมาชิกเรียบร้อยแล้ว" });
      setDeleteTarget(null);
      await loadUsers();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "ลบบัญชีไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setActionLoading(false);
    }
  };

  const openUserHistory = async (u: UserProfile) => {
    setActivityTarget(u);
    setLoadingLogs(true);
    try {
      const res = await fetch(
        `/api/admin/activity-logs?actorId=${u.id}&limit=25`,
      );
      const json = (await res.json()) as {
        data?: {
          logs: Array<{
            id: string;
            action: string;
            created_at: string;
            metadata: Record<string, unknown>;
          }>;
        };
      };
      setUserLogs(json.data?.logs ?? []);
    } finally {
      setLoadingLogs(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#86868B]">
            Super Admin
          </p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
            จัดการสมาชิกและสิทธิ์การเข้าถึง
          </h1>
          <p className="mt-1 text-sm text-[#86868B]">
            เพิ่มบัญชีใหม่ กำหนด Role รีเซ็ตรหัสผ่านชั่วคราว และควบคุมการเข้าถึงของทีม
          </p>
        </div>

        <Button onClick={() => setCreateOpen(true)}>
          <UserPlus className="h-4 w-4" /> เพิ่มสมาชิกใหม่
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นหาชื่อ, username หรืออีเมล..."
            className="apple-input h-10 w-full pl-10 pr-4 text-sm"
          />
        </div>
        <AppleSelect
          ariaLabel="กรองตามบทบาท"
          size="md"
          value={roleFilter}
          onChange={setRoleFilter}
          menuMinWidth={180}
          options={[
            { value: "", label: "ทุกบทบาท" },
            { value: "admin", label: "Admin", dotColor: "#007AFF" },
            { value: "developer", label: "Developer", dotColor: "#AF52DE" },
            { value: "super_admin", label: "Super Admin", dotColor: "#1D1D1F" },
          ]}
        />
        <AppleSelect
          ariaLabel="กรองตามสถานะบัญชี"
          size="md"
          value={statusFilter}
          onChange={setStatusFilter}
          menuMinWidth={180}
          options={[
            { value: "", label: "ทุกสถานะบัญชี" },
            { value: "active", label: "ใช้งานปกติ", dotColor: "#34C759" },
            { value: "suspended", label: "ถูกระงับ", dotColor: "#FF3B30" },
          ]}
        />
      </Card>

      {/* Users Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-5 space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5E5EA] bg-[#F5F5F7]/70 text-xs font-semibold text-[#86868B]">
                <tr>
                  <th className="px-5 py-3.5">สมาชิก</th>
                  <th className="px-4 py-3.5">บทบาท</th>
                  <th className="px-4 py-3.5">สถานะ</th>
                  <th className="px-4 py-3.5">วันที่สร้าง</th>
                  <th className="px-5 py-3.5 text-right">การจัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F2F2F7]">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-[#F5F5F7]/50">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <UserAvatar
                            name={u.display_name}
                            avatarUrl={u.avatar_url}
                            size="sm"
                            online={onlineUserIds.has(u.id)}
                          />
                          <div>
                            <p className="font-semibold text-[#1D1D1F]">
                              {u.display_name}{" "}
                              {isSelf && (
                                <span className="text-[11px] font-normal text-[#007AFF]">
                                  (คุณ)
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-[#86868B]">
                              @{u.username} · {u.email}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <RoleBadge role={u.role} />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col gap-1">
                          {u.is_active ? (
                            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#34C759]/12 px-2.5 py-0.5 text-xs font-medium text-[#1E8E3E]">
                              <CheckCircle2 className="h-3 w-3" /> ปกติ
                            </span>
                          ) : (
                            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-[#FF3B30]/10 px-2.5 py-0.5 text-xs font-medium text-[#D70015]">
                              <Ban className="h-3 w-3" /> ระงับใช้งาน
                            </span>
                          )}
                          {u.must_change_password && (
                            <span className="text-[11px] text-[#C96900]">
                              รอเปลี่ยนรหัสผ่านชั่วคราว
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#86868B]">
                        {formatDateTimeTh(u.created_at)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            title="ดูประวัติการใช้งาน"
                            onClick={() => void openUserHistory(u)}
                          >
                            <History className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="แก้ไขข้อมูลและบทบาท"
                            onClick={() => {
                              setEditTarget(u);
                              setEditName(u.display_name);
                              setEditUsername(u.username);
                              setEditRole(u.role);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            title="รีเซ็ตรหัสผ่านชั่วคราว"
                            onClick={() => setResetTarget(u)}
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </Button>
                          {!isSelf && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                title={u.is_active ? "ระงับบัญชี" : "เปิดใช้งานบัญชี"}
                                onClick={() => setSuspendTarget(u)}
                              >
                                <Ban
                                  className={`h-3.5 w-3.5 ${
                                    u.is_active ? "text-[#FF9500]" : "text-[#34C759]"
                                  }`}
                                />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                title="ลบบัญชี"
                                onClick={() => setDeleteTarget(u)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-[#FF3B30]" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="เพิ่มสมาชิกใหม่"
        description="ระบบจะสร้างรหัสผ่านชั่วคราวให้โดยอัตโนมัติ และบังคับให้เปลี่ยนเมื่อล็อกอินครั้งแรก"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">อีเมล *</label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="dev@suncity.local"
              className="apple-input h-10 w-full px-3.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">
                ชื่อที่แสดง *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="Alex Dev"
                className="apple-input h-10 w-full px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Username (@mention) *
              </label>
              <input
                type="text"
                required
                pattern="[a-z0-9_]{3,32}"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value.toLowerCase())}
                placeholder="alex_dev"
                className="apple-input h-10 w-full px-3.5 text-sm font-mono"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">บทบาท (Role) *</label>
            <AppleSelect
              ariaLabel="บทบาท"
              fullWidth
              size="md"
              value={newRole}
              onChange={(val) => setNewRole(val as RoleSlug)}
              options={[
                {
                  value: "admin",
                  label: "Admin",
                  description: "ส่งไอเดีย / แจ้งบั๊ก / รีเช็ค / สนทนา",
                  dotColor: "#007AFF",
                },
                {
                  value: "developer",
                  label: "Developer",
                  description: "ดูทั้งหมด / เปลี่ยนสถานะ / ตอบกลับ",
                  dotColor: "#AF52DE",
                },
                {
                  value: "super_admin",
                  label: "Super Admin",
                  description: "สิทธิ์เต็มระบบ",
                  dotColor: "#1D1D1F",
                },
              ]}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              ยกเลิก
            </Button>
            <Button type="submit" loading={creating}>
              สร้างบัญชี
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="แก้ไขข้อมูลสมาชิก"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium">ชื่อที่แสดง</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="apple-input h-10 w-full px-3.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Username</label>
            <input
              type="text"
              required
              pattern="[a-z0-9_]{3,32}"
              value={editUsername}
              onChange={(e) => setEditUsername(e.target.value.toLowerCase())}
              className="apple-input h-10 w-full px-3.5 text-sm font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">บทบาท (Role)</label>
            <AppleSelect
              ariaLabel="บทบาท"
              fullWidth
              size="md"
              value={editRole}
              onChange={(val) => setEditRole(val as RoleSlug)}
              disabled={editTarget?.id === currentUser?.id}
              options={[
                { value: "admin", label: "Admin", dotColor: "#007AFF" },
                { value: "developer", label: "Developer", dotColor: "#AF52DE" },
                { value: "super_admin", label: "Super Admin", dotColor: "#1D1D1F" },
              ]}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditTarget(null)}>
              ยกเลิก
            </Button>
            <Button type="submit" loading={savingEdit}>
              บันทึกการเปลี่ยนแปลง
            </Button>
          </div>
        </form>
      </Modal>

      {/* One-time Temporary Password Reveal Modal */}
      <Modal
        open={Boolean(revealedTempPassword)}
        onClose={() => {
          setRevealedTempPassword(null);
          setCopied(false);
        }}
        title={revealedTempPassword?.title}
        description="รหัสผ่านชั่วคราวนี้จะแสดงเพียงครั้งเดียว กรุณาคัดลอกส่งให้สมาชิกผ่านช่องทางภายใน"
        size="sm"
      >
        {revealedTempPassword && (
          <div className="space-y-4">
            <div className="rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7] p-4 space-y-2">
              <p className="text-xs text-[#86868B]">
                อีเมล: <span className="font-medium text-[#1D1D1F]">{revealedTempPassword.email}</span>
              </p>
              <div className="flex items-center justify-between gap-2 rounded-[10px] bg-white px-3 py-2.5 border border-[#E5E5EA]">
                <code className="text-sm font-semibold tracking-wide text-[#007AFF] select-all">
                  {revealedTempPassword.password}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(
                      `Email: ${revealedTempPassword.email}\nTemporary Password: ${revealedTempPassword.password}`,
                    );
                    setCopied(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#007AFF]/10 px-2.5 py-1 text-xs font-medium text-[#007AFF] cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> คัดลอกแล้ว
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> คัดลอก
                    </>
                  )}
                </button>
              </div>
            </div>
            <Button
              className="w-full"
              onClick={() => {
                setRevealedTempPassword(null);
                setCopied(false);
              }}
            >
              เรียบร้อย
            </Button>
          </div>
        )}
      </Modal>

      {/* Per-user activity modal */}
      <Modal
        open={Boolean(activityTarget)}
        onClose={() => setActivityTarget(null)}
        title={`ประวัติการใช้งาน · ${activityTarget?.display_name ?? ""}`}
        size="lg"
      >
        {loadingLogs ? (
          <div className="space-y-2.5">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : userLogs.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#86868B]">
            ยังไม่มีบันทึกกิจกรรมสำหรับผู้ใช้นี้
          </p>
        ) : (
          <div className="divide-y divide-[#F2F2F7]">
            {userLogs.map((l) => (
              <div key={l.id} className="py-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="rounded bg-[#F5F5F7] px-2 py-0.5 font-mono font-semibold text-[#1D1D1F]">
                    {l.action}
                  </span>
                  <span className="text-[#86868B]">
                    {formatDateTimeTh(l.created_at)}
                  </span>
                </div>
                {Object.keys(l.metadata ?? {}).length > 0 && (
                  <pre className="mt-1.5 overflow-x-auto rounded-lg bg-[#F5F5F7] p-2 text-[11px] text-[#6E6E73]">
                    {JSON.stringify(l.metadata, null, 2)}
                  </pre>
                )}
              </div>
            ))}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        onConfirm={() => void handleSuspendConfirm()}
        loading={actionLoading}
        variant={suspendTarget?.is_active ? "danger" : "primary"}
        title={
          suspendTarget?.is_active
            ? `ระงับบัญชี ${suspendTarget.display_name}?`
            : `เปิดใช้งานบัญชี ${suspendTarget?.display_name}?`
        }
        description={
          suspendTarget?.is_active
            ? "ผู้ใช้จะถูกออกจากระบบทันทีและไม่สามารถเข้าสู่ระบบได้จนกว่าจะเปิดใช้งานอีกครั้ง"
            : "ผู้ใช้จะสามารถกลับเข้าสู่ระบบได้ตามปกติ"
        }
        confirmLabel={suspendTarget?.is_active ? "ระงับบัญชี" : "เปิดใช้งาน"}
      />

      <ConfirmDialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        onConfirm={() => void handleResetPassword()}
        loading={actionLoading}
        variant="primary"
        title={`รีเซ็ตรหัสผ่านของ ${resetTarget?.display_name}?`}
        description="ระบบจะสร้างรหัสผ่านชั่วคราวชุดใหม่และบังคับให้ผู้ใช้เปลี่ยนรหัสผ่านเมื่อล็อกอินครั้งถัดไป"
        confirmLabel="สร้างรหัสผ่านชั่วคราว"
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteConfirm()}
        loading={actionLoading}
        variant="danger"
        title={`ลบบัญชี ${deleteTarget?.display_name} ถาวร?`}
        description="บัญชีจะถูกปิดถาวรและปล่อยอีเมล/username กลับมาใช้ใหม่ได้ โดยประวัติข้อเสนอและแชทเดิมยังคงอยู่ครบถ้วน"
        confirmLabel="ยืนยันการลบบัญชี"
      />
    </div>
  );
}
