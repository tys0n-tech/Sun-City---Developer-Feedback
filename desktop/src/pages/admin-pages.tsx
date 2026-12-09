import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  FolderPlus,
  KeyRound,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { useApp } from "@/context/app-context";
import {
  adminCreateCategory,
  adminDeleteCategory,
  adminFetchActivityLogs,
  adminFetchUsers,
  adminInvokeUserAction,
  adminUpdateUserProfile,
  fetchCategories,
} from "@/lib/api";
import {
  Button,
  Card,
  EmptyState,
  Modal,
  RoleBadge,
  Skeleton,
  UserAvatar,
  useToast,
} from "@/components/ui";
import { AppleSelect } from "@/components/select";
import { formatDateTimeTh } from "@/lib/format";
import type { CategoryRow, RoleSlug, UserProfile } from "@/lib/types";

export function AdminUsersPage() {
  const { user: currentUser } = useApp();
  const { pushToast } = useToast();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<RoleSlug>("admin");
  const [creating, setCreating] = useState(false);
  const [revealedPw, setRevealedPw] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(await adminFetchUsers());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = users.filter((u) => {
    if (roleFilter && u.role !== roleFilter) return false;
    if (q.trim()) {
      const n = q.trim().toLowerCase();
      return (
        u.display_name.toLowerCase().includes(n) ||
        u.username.toLowerCase().includes(n) ||
        u.email.toLowerCase().includes(n)
      );
    }
    return true;
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await adminInvokeUserAction({
        action: "create",
        email,
        username,
        displayName,
        role,
      });
      setCreateOpen(false);
      setEmail("");
      setUsername("");
      setDisplayName("");
      setRevealedPw(String(res.temporaryPassword ?? ""));
      await load();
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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
            จัดการสมาชิก
          </h1>
          <p className="text-sm text-[#86868B]">
            เพิ่ม/แก้ไขบทบาท รีเซ็ตรหัสผ่าน หรือระงับการใช้งาน (ผ่าน Supabase Edge Function)
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> เพิ่มสมาชิกใหม่
        </Button>
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="ค้นหาชื่อ username หรืออีเมล..."
            className="apple-input h-10 w-full pl-10 pr-4 text-sm"
          />
        </div>
        <AppleSelect
          size="md"
          value={roleFilter}
          onChange={setRoleFilter}
          menuMinWidth={170}
          options={[
            { value: "", label: "ทุกบทบาท" },
            { value: "admin", label: "Admin", dotColor: "#007AFF" },
            { value: "developer", label: "Developer", dotColor: "#AF52DE" },
            { value: "super_admin", label: "Super Admin", dotColor: "#1D1D1F" },
          ]}
        />
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : (
          <div className="divide-y divide-[#F2F2F7]">
            {filtered.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar name={u.display_name} avatarUrl={u.avatar_url} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1D1D1F]">
                      {u.display_name}{" "}
                      <span className="font-mono text-xs font-normal text-[#86868B]">
                        @{u.username}
                      </span>
                    </p>
                    <p className="truncate text-xs text-[#86868B]">{u.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <RoleBadge role={u.role} />
                  {u.id !== currentUser?.id && (
                    <>
                      <AppleSelect
                        size="sm"
                        value={u.role}
                        menuMinWidth={150}
                        onChange={async (nextRole) => {
                          await adminUpdateUserProfile(u.id, {
                            role: nextRole as RoleSlug,
                          });
                          pushToast({ variant: "success", title: "อัปเดตบทบาทแล้ว" });
                          await load();
                        }}
                        options={[
                          { value: "admin", label: "Admin", dotColor: "#007AFF" },
                          { value: "developer", label: "Developer", dotColor: "#AF52DE" },
                          { value: "super_admin", label: "Super Admin", dotColor: "#1D1D1F" },
                        ]}
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        title="รีเซ็ตรหัสผ่าน"
                        onClick={async () => {
                          try {
                            const res = await adminInvokeUserAction({
                              action: "reset_password",
                              userId: u.id,
                            });
                            setRevealedPw(String(res.temporaryPassword ?? ""));
                          } catch (err) {
                            pushToast({
                              variant: "error",
                              title: "รีเซ็ตไม่สำเร็จ",
                              description:
                                err instanceof Error ? err.message : undefined,
                            });
                          }
                        }}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant={u.is_active ? "secondary" : "primary"}
                        size="sm"
                        onClick={async () => {
                          try {
                            await adminInvokeUserAction({
                              action: "suspend",
                              userId: u.id,
                              isActive: !u.is_active,
                            });
                            await load();
                          } catch (err) {
                            pushToast({
                              variant: "error",
                              title: "ดำเนินการไม่สำเร็จ",
                              description:
                                err instanceof Error ? err.message : undefined,
                            });
                          }
                        }}
                      >
                        <ShieldAlert className="h-3.5 w-3.5" />
                        {u.is_active ? "ระงับ" : "ปลดระงับ"}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="เพิ่มสมาชิกใหม่"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="อีเมล"
            className="apple-input h-10 w-full px-3.5 text-sm"
          />
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="ชื่อที่แสดง"
            className="apple-input h-10 w-full px-3.5 text-sm"
          />
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            placeholder="username (a-z, 0-9, _)"
            className="apple-input h-10 w-full px-3.5 text-sm font-mono"
          />
          <AppleSelect
            fullWidth
            size="md"
            value={role}
            onChange={(v) => setRole(v as RoleSlug)}
            options={[
              { value: "admin", label: "Admin", dotColor: "#007AFF" },
              { value: "developer", label: "Developer", dotColor: "#AF52DE" },
              { value: "super_admin", label: "Super Admin", dotColor: "#1D1D1F" },
            ]}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              ยกเลิก
            </Button>
            <Button type="submit" loading={creating}>
              สร้างบัญชี
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(revealedPw)}
        onClose={() => setRevealedPw(null)}
        title="รหัสผ่านชั่วคราว (แสดงครั้งเดียว)"
      >
        <div className="space-y-3">
          <p className="text-xs text-[#6E6E73]">
            คัดลอกรหัสผ่านนี้ส่งให้สมาชิก (ระบบจะบังคับเปลี่ยนรหัสเมื่อเข้าสู่ระบบครั้งแรก)
          </p>
          <div className="rounded-xl bg-[#F5F5F7] p-3 font-mono text-sm font-semibold text-[#1D1D1F] select-all">
            {revealedPw}
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setRevealedPw(null)}>รับทราบ</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function AdminSettingsPage() {
  const { pushToast } = useToast();
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [catName, setCatName] = useState("");
  const [catColor, setCatColor] = useState("#007AFF");
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setCategories(await fetchCategories(true));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAddCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setAdding(true);
    try {
      await adminCreateCategory({ name: catName, color: catColor });
      setCatName("");
      pushToast({ variant: "success", title: "เพิ่มหมวดหมู่เรียบร้อยแล้ว" });
      await load();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เพิ่มหมวดหมู่ไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
          ตั้งค่าระบบและหมวดหมู่
        </h1>
        <p className="text-sm text-[#86868B]">
          จัดการหมวดหมู่ข้อเสนอสำหรับโปรแกรม Sun City Desktop
        </p>
      </div>

      <Card className="p-6 space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <FolderPlus className="h-4 w-4 text-[#007AFF]" /> เพิ่มหมวดหมู่ใหม่
        </h2>
        <form onSubmit={handleAddCat} className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="ชื่อหมวดหมู่ เช่น ระบบงาน / ยานพาหนะ"
            className="apple-input h-10 flex-1 min-w-[200px] px-3.5 text-sm"
          />
          <input
            type="color"
            value={catColor}
            onChange={(e) => setCatColor(e.target.value)}
            className="h-10 w-12 rounded-xl border border-[#D2D2D7] bg-white p-1 cursor-pointer"
          />
          <Button type="submit" loading={adding}>
            เพิ่มหมวดหมู่
          </Button>
        </form>

        <div className="divide-y divide-[#F2F2F7] pt-2">
          {categories.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between py-2.5 text-sm"
            >
              <span className="flex items-center gap-2.5 font-medium">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{ backgroundColor: c.color }}
                />
                {c.name}
              </span>
              <button
                type="button"
                onClick={async () => {
                  await adminDeleteCategory(c.id);
                  pushToast({ variant: "info", title: "ลบหมวดหมู่แล้ว" });
                  await load();
                }}
                className="rounded-lg p-1.5 text-[#86868B] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30] cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function AdminActivityLogsPage() {
  const [logs, setLogs] = useState<
    Awaited<ReturnType<typeof adminFetchActivityLogs>>
  >([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void adminFetchActivityLogs()
      .then(setLogs)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
          ประวัติกิจกรรม
        </h1>
        <p className="text-sm text-[#86868B]">บันทึกการใช้งานล่าสุด 100 รายการ</p>
      </div>

      {loading ? (
        <Skeleton className="h-64 rounded-[18px]" />
      ) : logs.length === 0 ? (
        <EmptyState icon={<Activity className="h-6 w-6" />} title="ยังไม่มีประวัติกิจกรรม" />
      ) : (
        <Card className="divide-y divide-[#F2F2F7] overflow-hidden">
          {logs.map((l) => (
            <div
              key={l.id}
              className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
            >
              <div>
                <span className="font-semibold text-[#1D1D1F]">
                  {l.actor.display_name}
                </span>{" "}
                <span className="rounded bg-[#F5F5F7] px-1.5 py-0.5 font-mono text-[11px] text-[#007AFF]">
                  {l.action}
                </span>
              </div>
              <span className="text-[#86868B]">{formatDateTimeTh(l.created_at)}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
