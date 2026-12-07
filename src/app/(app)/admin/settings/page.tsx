"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Cloud,
  FolderPlus,
  HardDrive,
  Link2,
  PlugZap,
  Save,
  Trash2,
  Unlink,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AppleSelect } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import type {
  CategoryRow,
  GoogleDriveAuthMode,
  StorageProviderType,
} from "@/types/database";
import type { PublicSystemSettings } from "@/types/domain";

function AdminSettingsContent() {
  const searchParams = useSearchParams();
  const { setSettings: setGlobalSettings } = useApp();
  const { pushToast } = useToast();

  const cachedSettings =
    getClientCache<{ settings?: PublicSystemSettings }>("admin:settings")
      ?.settings ?? null;
  const cachedCategories = getClientCache<CategoryRow[]>("categories:all");

  const [settings, setSettings] = useState<PublicSystemSettings | null>(
    cachedSettings,
  );
  const [categories, setCategories] = useState<CategoryRow[]>(
    cachedCategories ?? [],
  );
  const [loading, setLoading] = useState(!cachedSettings);
  const [saving, setSaving] = useState(false);

  // Secret inputs (never prefilled from server; only submitted when user types new value)
  const [oauthClientSecret, setOauthClientSecret] = useState("");
  const [serviceAccountJson, setServiceAccountJson] = useState("");

  // Storage test state
  const [testingStorage, setTestingStorage] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // New category form
  const [catName, setCatName] = useState("");
  const [catColor, setCatColor] = useState("#007AFF");
  const [catDesc, setCatDesc] = useState("");
  const [addingCat, setAddingCat] = useState(false);
  const [deleteCatTarget, setDeleteCatTarget] = useState<CategoryRow | null>(null);
  const [deletingCat, setDeletingCat] = useState(false);

  const loadAll = useCallback(async () => {
    const hasCached = Boolean(
      getClientCache<{ settings?: PublicSystemSettings }>("admin:settings")
        ?.settings,
    );
    if (!hasCached) setLoading(true);
    try {
      const [setRes, catRes] = await Promise.all([
        fetch("/api/admin/settings").then((r) => r.json()),
        fetch("/api/categories?includeInactive=true").then((r) => r.json()),
      ]);
      if (setRes.data?.settings) {
        setSettings(setRes.data.settings);
        setGlobalSettings(setRes.data.settings);
        setClientCache("admin:settings", { settings: setRes.data.settings });
      }
      if (catRes.data?.categories) {
        setCategories(catRes.data.categories);
        setClientCache("categories:all", catRes.data.categories);
      }
    } finally {
      setLoading(false);
    }
  }, [setGlobalSettings]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (searchParams.get("drive") === "connected") {
      pushToast({
        variant: "success",
        title: "เชื่อมต่อ Google Drive (OAuth 2.0) สำเร็จแล้ว",
      });
    } else if (searchParams.get("driveError")) {
      pushToast({
        variant: "error",
        title: "เชื่อมต่อ Google Drive ไม่สำเร็จ",
        description: searchParams.get("driveError") ?? undefined,
      });
    }
  }, [pushToast, searchParams]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        workspace_name: settings.workspace_name,
        admins_can_view_all_ideas: settings.admins_can_view_all_ideas,
        storage_provider: settings.storage_provider,
        storage_fallback_enabled: settings.storage_fallback_enabled,
        google_drive_auth_mode: settings.google_drive_auth_mode,
        google_drive_folder_id: settings.google_drive_folder_id,
        google_drive_oauth_client_id: settings.google_drive_oauth_client_id,
        google_drive_chunk_size_bytes: settings.google_drive_chunk_size_bytes,
        max_file_size_mb: settings.max_file_size_mb,
        allowed_mime_types: settings.allowed_mime_types,
      };
      if (oauthClientSecret.trim()) {
        payload.google_drive_oauth_client_secret = oauthClientSecret.trim();
      }
      if (serviceAccountJson.trim()) {
        payload.google_drive_service_account_json = serviceAccountJson.trim();
      }

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        data?: { settings: PublicSystemSettings };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message || "บันทึกการตั้งค่าไม่สำเร็จ");
      }
      setSettings(json.data.settings);
      setGlobalSettings(json.data.settings);
      setClientCache("admin:settings", { settings: json.data.settings });
      setOauthClientSecret("");
      setServiceAccountJson("");
      pushToast({ variant: "success", title: "บันทึกการตั้งค่าระบบเรียบร้อยแล้ว" });
    } catch (err) {
      pushToast({
        variant: "error",
        title: "บันทึกไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestStorage = async (provider: StorageProviderType) => {
    setTestingStorage(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/admin/settings/storage/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider }),
      });
      const json = (await res.json()) as {
        data?: { result: { ok: boolean; message: string } };
        error?: { message?: string };
      };
      if (json.data?.result) {
        setTestResult(json.data.result);
      } else {
        setTestResult({
          ok: false,
          message: json.error?.message || "ทดสอบการเชื่อมต่อไม่สำเร็จ",
        });
      }
    } finally {
      setTestingStorage(false);
    }
  };

  const handleDisconnectOAuth = async () => {
    try {
      const res = await fetch(
        "/api/admin/settings/google-drive/disconnect",
        { method: "POST" },
      );
      const json = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(json.error?.message || "ไม่สามารถยกเลิกการเชื่อมต่อได้");
      }
      pushToast({ variant: "info", title: "ยกเลิกการเชื่อมต่อ Google Drive แล้ว" });
      await loadAll();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "ดำเนินการไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setAddingCat(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName.trim(),
          color: catColor,
          description: catDesc.trim() || null,
          sortOrder: categories.length + 1,
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message || "เพิ่มหมวดหมู่ไม่สำเร็จ");
      setCatName("");
      setCatDesc("");
      pushToast({ variant: "success", title: "เพิ่มหมวดหมู่ใหม่แล้ว" });
      await loadAll();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เพิ่มหมวดหมู่ไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setAddingCat(false);
    }
  };

  const handleToggleCategory = async (cat: CategoryRow) => {
    try {
      const res = await fetch(`/api/admin/categories/${cat.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !cat.is_active }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(json.error?.message || "อัปเดตสถานะหมวดหมู่ไม่สำเร็จ");
      }
      await loadAll();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleConfirmDeleteCategory = async () => {
    if (!deleteCatTarget) return;
    setDeletingCat(true);
    try {
      const res = await fetch(`/api/admin/categories/${deleteCatTarget.id}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        throw new Error(json.error?.message || "ลบหมวดหมู่ไม่สำเร็จ");
      }
      pushToast({ variant: "success", title: "ลบหมวดหมู่แล้ว" });
      setDeleteCatTarget(null);
      await loadAll();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "ลบหมวดหมู่ไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeletingCat(false);
    }
  };

  if (loading || !settings) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-72 rounded-[18px]" />
        <Skeleton className="h-72 rounded-[18px]" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#86868B]">
          Super Admin
        </p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
          ตั้งค่าระบบ, Storage & หมวดหมู่
        </h1>
        <p className="mt-1 text-sm text-[#86868B]">
          สลับที่เก็บไฟล์ระหว่าง Supabase Storage และ Google Drive พร้อมตั้งค่าระบบหั่นไฟล์และหมวดหมู่ข้อเสนอ
        </p>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* General Settings */}
        <Card className="p-6 space-y-4">
          <h2 className="text-[16px] font-semibold text-[#1D1D1F] border-b border-[#F2F2F7] pb-3">
            ตั้งค่าทั่วไปของระบบ
          </h2>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
              ชื่อเว็บไซต์ / ชื่อ Workspace
            </label>
            <input
              type="text"
              required
              value={settings.workspace_name}
              onChange={(e) =>
                setSettings({ ...settings, workspace_name: e.target.value })
              }
              className="apple-input h-10 w-full px-3.5 text-sm"
            />
          </div>

          <label className="flex items-start gap-3 rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7]/60 p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.admins_can_view_all_ideas}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  admins_can_view_all_ideas: e.target.checked,
                })
              }
              className="mt-0.5 h-4 w-4 accent-[#007AFF]"
            />
            <div>
              <p className="text-sm font-medium text-[#1D1D1F]">
                อนุญาตให้ Admin มองเห็นข้อเสนอของ Admin คนอื่นในหน้า /ideas
              </p>
              <p className="text-xs text-[#86868B]">
                ช่วยป้องกันการส่งรายงานบั๊กซ้ำซ้อน (หากปิด Admin จะเห็นเฉพาะข้อเสนอของตนเองเท่านั้น)
              </p>
            </div>
          </label>
        </Card>

        {/* Storage & Chunking Settings */}
        <Card className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2F2F7] pb-3">
            <div className="flex items-center gap-2">
              <Cloud className="h-4.5 w-4.5 text-[#007AFF]" />
              <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
                ระบบจัดเก็บไฟล์ (Storage Provider) & การหั่นไฟล์อัปโหลด
              </h2>
            </div>
            <Button
              variant="secondary"
              size="sm"
              loading={testingStorage}
              onClick={() => void handleTestStorage(settings.storage_provider)}
            >
              <PlugZap className="h-3.5 w-3.5" /> ทดสอบการเชื่อมต่อ
            </Button>
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2.5 rounded-[14px] border p-3.5 text-xs ${
                testResult.ok
                  ? "border-[#34C759]/30 bg-[#34C759]/[0.08] text-[#1E8E3E]"
                  : "border-[#FF3B30]/30 bg-[#FF3B30]/[0.07] text-[#D70015]"
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          {/* Provider Switcher */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                {
                  id: "supabase" as StorageProviderType,
                  title: "Supabase Storage",
                  desc: "อัปโหลดตรงผ่าน TUS Resumable (ชิ้นละ 6 MB) เสถียร รวดเร็ว ไม่ต้องตั้งค่าเพิ่ม",
                  icon: HardDrive,
                },
                {
                  id: "google_drive" as StorageProviderType,
                  title: "Google Drive",
                  desc: "หั่นไฟล์อัปโหลดผ่าน Resumable API v3 (ชิ้นละ 1–4 MB) รองรับทั้ง OAuth 2.0 และ Shared Drive",
                  icon: Cloud,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = settings.storage_provider === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setSettings({ ...settings, storage_provider: opt.id })
                  }
                  className={`flex flex-col items-start rounded-[16px] border p-4 text-left transition-all cursor-pointer ${
                    active
                      ? "border-[#007AFF] bg-[#007AFF]/[0.05] ring-2 ring-[#007AFF]/15"
                      : "border-[#E5E5EA] bg-white hover:border-[#D2D2D7]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon
                      className={`h-4 w-4 ${
                        active ? "text-[#007AFF]" : "text-[#86868B]"
                      }`}
                    />
                    <span className="text-sm font-semibold text-[#1D1D1F]">
                      {opt.title}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#86868B]">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Google Drive Dual Auth Config */}
          <div className="space-y-4 rounded-[16px] border border-[#E5E5EA] bg-[#F5F5F7]/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#1D1D1F]">
                ตั้งค่า Google Drive (รองรับทั้ง Gmail ทั่วไป และ Shared Drive)
              </h3>
              <div className="inline-flex rounded-[10px] border border-[#E5E5EA] bg-white p-0.5 text-xs">
                {(
                  [
                    { id: "oauth" as GoogleDriveAuthMode, label: "OAuth 2.0 (Gmail)" },
                    {
                      id: "service_account" as GoogleDriveAuthMode,
                      label: "Service Account (Shared Drive)",
                    },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setSettings({ ...settings, google_drive_auth_mode: m.id })
                    }
                    className={`rounded-[8px] px-3 py-1 font-medium cursor-pointer ${
                      settings.google_drive_auth_mode === m.id
                        ? "bg-[#007AFF] text-white"
                        : "text-[#6E6E73]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#1D1D1F]">
                Google Drive Folder ID (ปลายทางสำหรับเก็บรูปภาพ)
              </label>
              <input
                type="text"
                value={settings.google_drive_folder_id}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    google_drive_folder_id: e.target.value,
                  })
                }
                placeholder="เช่น 1A2B3C4D5E6F7G8H9I0J"
                className="apple-input h-10 w-full px-3.5 text-sm font-mono"
              />
            </div>

            {settings.google_drive_auth_mode === "oauth" ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      OAuth Client ID
                    </label>
                    <input
                      type="text"
                      value={settings.google_drive_oauth_client_id}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          google_drive_oauth_client_id: e.target.value,
                        })
                      }
                      placeholder="xxxx.apps.googleusercontent.com"
                      className="apple-input h-10 w-full px-3 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      OAuth Client Secret{" "}
                      {settings.google_drive_oauth_configured && (
                        <span className="text-[#34C759]">(บันทึกแล้ว)</span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={oauthClientSecret}
                      onChange={(e) => setOauthClientSecret(e.target.value)}
                      placeholder={
                        settings.google_drive_oauth_configured
                          ? "เว้นว่างไว้หากใช้ค่าเดิม"
                          : "GOCSPX-..."
                      }
                      className="apple-input h-10 w-full px-3 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E5E5EA] bg-white px-4 py-3">
                  <div className="text-xs">
                    <p className="font-semibold text-[#1D1D1F]">
                      สถานะบัญชี Google Drive:{" "}
                      {settings.google_drive_oauth_connected ? (
                        <span className="text-[#34C759]">
                          เชื่อมต่อแล้ว ({settings.google_drive_oauth_account_email || "OAuth Connected"})
                        </span>
                      ) : (
                        <span className="text-[#86868B]">ยังไม่ได้เชื่อมต่อ</span>
                      )}
                    </p>
                    <p className="text-[11px] text-[#86868B]">
                      บันทึก Client ID & Secret ก่อน แล้วกดเชื่อมต่อเพื่อรับ Refresh Token (เข้ารหัส AES-256-GCM)
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {settings.google_drive_oauth_connected && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void handleDisconnectOAuth()}
                      >
                        <Unlink className="h-3.5 w-3.5" /> ยกเลิกการเชื่อมต่อ
                      </Button>
                    )}
                    <Button
                      size="sm"
                      disabled={!settings.google_drive_oauth_configured}
                      onClick={() => {
                        window.location.assign(
                          "/api/admin/settings/google-drive/oauth/start",
                        );
                      }}
                    >
                      <Link2 className="h-3.5 w-3.5" /> เชื่อมต่อ Google Drive
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-xs font-medium">
                  Service Account JSON (สำหรับ Google Workspace Shared Drive){" "}
                  {settings.google_drive_service_account_configured && (
                    <span className="text-[#34C759]">
                      (บันทึกแล้ว: {settings.google_drive_service_account_email})
                    </span>
                  )}
                </label>
                <textarea
                  rows={4}
                  value={serviceAccountJson}
                  onChange={(e) => setServiceAccountJson(e.target.value)}
                  placeholder='วางเนื้อหาไฟล์ JSON ของ Service Account ที่นี่ (เข้ารหัส AES-256-GCM ก่อนบันทึกลงฐานข้อมูล)'
                  className="apple-input w-full p-3 font-mono text-xs"
                />
              </div>
            )}
          </div>

          {/* Chunking & Upload Limits */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                ขนาดต่อชิ้นการหั่นไฟล์ Google Drive (Chunk Size)
              </label>
              <AppleSelect
                ariaLabel="ขนาดต่อชิ้นการหั่นไฟล์ Google Drive"
                fullWidth
                size="md"
                value={String(settings.google_drive_chunk_size_bytes)}
                onChange={(val) =>
                  setSettings({
                    ...settings,
                    google_drive_chunk_size_bytes: Number(val),
                  })
                }
                options={[
                  {
                    value: String(1024 * 1024),
                    label: "1 MB / ชิ้น",
                    description: "เหมาะกับเน็ตช้า",
                  },
                  {
                    value: String(2 * 1024 * 1024),
                    label: "2 MB / ชิ้น",
                    description: "แนะนำ · รองรับ Vercel",
                  },
                  {
                    value: String(4 * 1024 * 1024),
                    label: "4 MB / ชิ้น",
                    description: "เร็วสุดบนเน็ตแรง",
                  },
                ]}
              />
              <p className="mt-1 text-[11px] text-[#86868B]">
                หมายเหตุ: ฝั่ง Supabase Storage ใช้ TUS Direct Chunk มาตรฐาน 6 MB อัตโนมัติ
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                ขนาดไฟล์สูงสุดต่อรูป (MB)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={settings.max_file_size_mb}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    max_file_size_mb: Number(e.target.value),
                  })
                }
                className="apple-input h-10 w-full px-3.5 text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-3 text-xs text-[#1D1D1F] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.storage_fallback_enabled}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  storage_fallback_enabled: e.target.checked,
                })
              }
              className="h-4 w-4 accent-[#007AFF]"
            />
            <span>
              เปิดระบบ Fallback อัตโนมัติไป Supabase Storage หาก Google Drive เกิดข้อผิดพลาดขณะอัปโหลด
            </span>
          </label>

          <div className="flex justify-end border-t border-[#F2F2F7] pt-4">
            <Button type="submit" loading={saving}>
              <Save className="h-4 w-4" /> บันทึกการตั้งค่าทั้งหมด
            </Button>
          </div>
        </Card>
      </form>

      {/* Category Management */}
      <Card className="p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-[#F2F2F7] pb-3">
          <FolderPlus className="h-4.5 w-4.5 text-[#007AFF]" />
          <h2 className="text-[16px] font-semibold text-[#1D1D1F]">
            จัดการหมวดหมู่ข้อเสนอ ({categories.length})
          </h2>
        </div>

        <form
          onSubmit={handleAddCategory}
          className="grid grid-cols-1 gap-3 sm:grid-cols-12"
        >
          <input
            type="text"
            required
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            placeholder="ชื่อหมวดหมู่ใหม่ เช่น Gang System"
            className="apple-input h-10 px-3.5 text-sm sm:col-span-4"
          />
          <input
            type="text"
            value={catDesc}
            onChange={(e) => setCatDesc(e.target.value)}
            placeholder="คำอธิบายสั้นๆ (ไม่บังคับ)"
            className="apple-input h-10 px-3.5 text-sm sm:col-span-5"
          />
          <div className="flex items-center gap-2 sm:col-span-3">
            <input
              type="color"
              value={catColor}
              onChange={(e) => setCatColor(e.target.value)}
              className="h-10 w-12 rounded-[10px] border border-[#D2D2D7] bg-white p-1 cursor-pointer"
            />
            <Button type="submit" loading={addingCat} className="flex-1">
              เพิ่ม
            </Button>
          </div>
        </form>

        <div className="divide-y divide-[#F2F2F7] rounded-[14px] border border-[#E5E5EA] overflow-hidden">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center justify-between gap-3 bg-white px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-3.5 w-3.5 shrink-0 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[#1D1D1F]">
                    {cat.name}{" "}
                    {!cat.is_active && (
                      <span className="text-xs text-[#86868B]">(ปิดใช้งาน)</span>
                    )}
                  </p>
                  {cat.description && (
                    <p className="truncate text-xs text-[#86868B]">
                      {cat.description}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleToggleCategory(cat)}
                >
                  {cat.is_active ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeleteCatTarget(cat)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-[#FF3B30]" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteCatTarget)}
        onClose={() => setDeleteCatTarget(null)}
        onConfirm={() => void handleConfirmDeleteCategory()}
        loading={deletingCat}
        title={`ลบหมวดหมู่ "${deleteCatTarget?.name ?? ""}"?`}
        description="หมวดหมู่นี้จะถูกปิดใช้งานและซ่อนจากตัวเลือกข้อเสนอใหม่ โดยข้อเสนอเดิมที่ใช้หมวดหมู่นี้ยังคงอยู่ครบถ้วน"
        confirmLabel="ยืนยันการลบ"
      />
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 rounded-[18px]" />}>
      <AdminSettingsContent />
    </Suspense>
  );
}
