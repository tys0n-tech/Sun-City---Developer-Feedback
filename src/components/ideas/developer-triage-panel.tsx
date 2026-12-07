"use client";

import React, { useEffect, useState } from "react";
import { Check, Save, Send, UserCheck, Wrench } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AppleSelect } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { useApp } from "@/components/providers/app-providers";
import { invalidateClientCache } from "@/lib/client-cache";
import {
  ChunkedDropzone,
  type UploadedAttachmentItem,
} from "@/components/upload/chunked-dropzone";
import type { IdeaStatus } from "@/types/database";
import { IDEA_STATUS_META, type IdeaDetail, type UserStub } from "@/types/domain";

export function DeveloperTriagePanel({
  idea,
  developers,
  onUpdated,
}: {
  idea: IdeaDetail;
  developers: UserStub[];
  onUpdated: () => Promise<void>;
}) {
  const { user } = useApp();
  const { pushToast } = useToast();

  const isDevNonCreator =
    user?.role === "developer" && user.id !== idea.author.id;

  const [status, setStatus] = useState<IdeaStatus>(idea.status);
  const [statusNote, setStatusNote] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [sendingRecheck, setSendingRecheck] = useState(false);

  const [selectedDevIds, setSelectedDevIds] = useState<string[]>(
    idea.assignees.map((a) => a.id),
  );
  const [savingAssign, setSavingAssign] = useState(false);

  const [resolutionNotes, setResolutionNotes] = useState(
    idea.resolution_notes ?? "",
  );
  const [submitForRecheck, setSubmitForRecheck] = useState(
    idea.status !== "testing" && idea.status !== "completed",
  );
  const [resUploads, setResUploads] = useState<UploadedAttachmentItem[]>([]);
  const [savingResolution, setSavingResolution] = useState(false);

  const invalidateAll = () => {
    invalidateClientCache("dashboard");
    invalidateClientCache("ideas:");
    invalidateClientCache("my-ideas:");
    invalidateClientCache(`idea:${idea.id}`);
  };

  useEffect(() => {
    setStatus(idea.status);
    setSelectedDevIds(idea.assignees.map((a) => a.id));
    setResolutionNotes(idea.resolution_notes ?? "");
    setSubmitForRecheck(
      idea.status !== "testing" && idea.status !== "completed",
    );
  }, [idea.id, idea.updated_at, idea.status, idea.resolution_notes, idea.assignees]);

  const handleQuickSendRecheck = async () => {
    setSendingRecheck(true);
    try {
      const res = await fetch(`/api/ideas/${idea.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "testing",
          note: statusNote.trim() || "แก้ไขเสร็จแล้ว ส่งกลับให้ผู้แจ้งรีเช็ค",
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message || "ส่งกลับรีเช็คไม่สำเร็จ");
      setStatusNote("");
      invalidateAll();
      pushToast({
        variant: "success",
        title: "ส่งกลับให้ผู้แจ้งรีเช็คแล้ว",
        description: "ระบบแจ้งเตือนผู้แจ้งให้ตรวจสอบและกดปิดรีพอร์ตเรียบร้อย",
      });
      await onUpdated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSendingRecheck(false);
    }
  };

  const handleSaveStatus = async () => {
    if (status === "rejected" && statusNote.trim().length < 5) {
      pushToast({
        variant: "error",
        title: "กรุณาระบุเหตุผล",
        description: "เมื่อเปลี่ยนสถานะเป็น Rejected ต้องระบุเหตุผลอย่างน้อย 5 ตัวอักษร",
      });
      return;
    }

    setSavingStatus(true);
    try {
      const res = await fetch(`/api/ideas/${idea.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note: statusNote.trim() || undefined }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message || "อัปเดตสถานะไม่สำเร็จ");
      setStatusNote("");
      invalidateAll();
      pushToast({
        variant: "success",
        title: "อัปเดตสถานะงานแล้ว",
        description: `เปลี่ยนเป็น ${IDEA_STATUS_META[status].thaiLabel}`,
      });
      await onUpdated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingStatus(false);
    }
  };

  const toggleDev = (id: string) => {
    setSelectedDevIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSaveAssignments = async () => {
    setSavingAssign(true);
    try {
      const res = await fetch(`/api/ideas/${idea.id}/assignments`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ developerIds: selectedDevIds }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message || "มอบหมายงานไม่สำเร็จ");
      invalidateAll();
      pushToast({
        variant: "success",
        title: "บันทึกผู้รับผิดชอบแล้ว",
      });
      await onUpdated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingAssign(false);
    }
  };

  const hasUploading = resUploads.some(
    (u) =>
      u.state === "initializing" ||
      u.state === "uploading" ||
      u.state === "paused" ||
      u.state === "verifying",
  );

  const handleSaveResolution = async () => {
    if (hasUploading) return;
    setSavingResolution(true);
    try {
      const uploadSessionIds = resUploads
        .filter((u) => u.state === "completed" && u.sessionId)
        .map((u) => u.sessionId!);

      const res = await fetch(`/api/ideas/${idea.id}/resolution`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resolutionNotes,
          uploadSessionIds,
          submitForRecheck,
        }),
      });
      const json = (await res.json()) as {
        data?: { submittedForRecheck?: boolean };
        error?: { message?: string };
      };
      if (!res.ok)
        throw new Error(json.error?.message || "บันทึกรายละเอียดการแก้ไขไม่สำเร็จ");

      for (const u of resUploads) URL.revokeObjectURL(u.previewUrl);
      setResUploads([]);
      invalidateAll();
      pushToast({
        variant: "success",
        title: json.data?.submittedForRecheck
          ? "บันทึกและส่งกลับให้ผู้แจ้งรีเช็คแล้ว"
          : "บันทึกรายละเอียดและภาพผลลัพธ์หลังแก้ไขแล้ว",
        description: json.data?.submittedForRecheck
          ? "ระบบแจ้งเตือนผู้แจ้งให้ตรวจสอบและกดปิดรีพอร์ตเรียบร้อย"
          : undefined,
      });
      await onUpdated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingResolution(false);
    }
  };

  return (
    <Card className="p-5 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2F2F7] pb-3.5">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-[#007AFF]" />
          <h3 className="text-[15px] font-semibold text-[#1D1D1F]">
            Developer Controls · จัดการงาน
          </h3>
        </div>
        {idea.status !== "testing" && idea.status !== "completed" && (
          <Button
            size="sm"
            loading={sendingRecheck}
            onClick={() => void handleQuickSendRecheck()}
            className="bg-[#AF52DE] text-white hover:bg-[#993FD0]"
          >
            <Send className="h-3.5 w-3.5" /> แก้เสร็จแล้ว · ส่งกลับรีเช็ค
          </Button>
        )}
      </div>

      {/* Status transition */}
      <div className="space-y-2.5">
        <label className="block text-xs font-semibold text-[#1D1D1F]">
          เปลี่ยนสถานะข้อเสนอ
        </label>
        <AppleSelect
          ariaLabel="เปลี่ยนสถานะข้อเสนอ"
          fullWidth
          size="md"
          value={status}
          onChange={(val) => setStatus(val as IdeaStatus)}
          options={Object.entries(IDEA_STATUS_META).map(([slug, meta]) => {
            const disabled = isDevNonCreator && slug === "completed";
            return {
              value: slug,
              label: `${meta.label} — ${meta.thaiLabel}`,
              description: disabled ? "ให้ผู้แจ้งกดปิดหลังรีเช็ค" : undefined,
              dotColor: meta.dotColor,
              disabled,
            };
          })}
        />
        {isDevNonCreator && (
          <p className="text-[11px] text-[#86868B]">
            เมื่อแก้ไขเสร็จแล้ว ให้เลือก <span className="font-semibold text-[#8944AB]">รอแอดมินรีเช็ค</span> เพื่อให้ผู้แจ้งเป็นผู้ตรวจสอบและกดปิดรีพอร์ต
          </p>
        )}
        <input
          type="text"
          value={statusNote}
          onChange={(e) => setStatusNote(e.target.value)}
          placeholder={
            status === "rejected"
              ? "ระบุเหตุผลที่ไม่อนุมัติ (บังคับอย่างน้อย 5 ตัวอักษร) *"
              : "หมายเหตุการเปลี่ยนสถานะ (ไม่บังคับ)"
          }
          className="apple-input h-10 w-full px-3.5 text-sm"
        />
        <Button
          size="sm"
          loading={savingStatus}
          onClick={() => void handleSaveStatus()}
        >
          <Save className="h-3.5 w-3.5" /> บันทึกสถานะ
        </Button>
      </div>

      {/* Assignee selection (all active members) */}
      <div className="space-y-2.5 border-t border-[#F2F2F7] pt-5">
        <label className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
          <UserCheck className="h-3.5 w-3.5 text-[#007AFF]" />
          มอบหมายผู้รับผิดชอบ
        </label>
        <div className="flex flex-wrap gap-2">
          {developers.map((dev) => {
            const active = selectedDevIds.includes(dev.id);
            const roleLabel =
              dev.role === "super_admin"
                ? "Super Admin"
                : dev.role === "developer"
                  ? "Dev"
                  : "Admin";
            return (
              <button
                key={dev.id}
                type="button"
                onClick={() => toggleDev(dev.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  active
                    ? "border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]"
                    : "border-[#E5E5EA] bg-[#F5F5F7]/70 text-[#1D1D1F] hover:border-[#D2D2D7]"
                }`}
              >
                {active && <Check className="h-3 w-3" />}
                <span>{dev.display_name}</span>
                <span
                  className={`text-[10px] font-normal ${
                    active ? "text-[#007AFF]/80" : "text-[#86868B]"
                  }`}
                >
                  ({roleLabel})
                </span>
              </button>
            );
          })}
        </div>
        <Button
          variant="secondary"
          size="sm"
          loading={savingAssign}
          onClick={() => void handleSaveAssignments()}
        >
          บันทึกผู้รับผิดชอบ
        </Button>
      </div>

      {/* Resolution notes & post-fix attachments */}
      <div className="space-y-3 border-t border-[#F2F2F7] pt-5">
        <label className="block text-xs font-semibold text-[#1D1D1F]">
          รายละเอียดการแก้ไข & ภาพผลลัพธ์หลังแก้ไข
        </label>
        <textarea
          rows={3}
          value={resolutionNotes}
          onChange={(e) => setResolutionNotes(e.target.value)}
          placeholder="สรุปสิ่งที่แก้ไข แพตช์ หรือวิธีทดสอบในเซิร์ฟเวอร์..."
          className="apple-input w-full p-3 text-sm"
        />
        <ChunkedDropzone
          context="idea_resolution"
          ideaId={idea.id}
          maxFiles={6}
          compact
          items={resUploads}
          onItemsChange={setResUploads}
        />
        {idea.status !== "testing" && idea.status !== "completed" && (
          <label className="flex items-center gap-2 text-xs text-[#1D1D1F] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={submitForRecheck}
              onChange={(e) => setSubmitForRecheck(e.target.checked)}
              className="h-4 w-4 rounded border-[#D2D2D7] accent-[#AF52DE]"
            />
            <span>ส่งกลับให้ผู้แจ้งรีเช็คอัตโนมัติหลังบันทึก</span>
          </label>
        )}
        <Button
          size="sm"
          loading={savingResolution}
          disabled={hasUploading}
          onClick={() => void handleSaveResolution()}
        >
          <Save className="h-3.5 w-3.5" />{" "}
          {submitForRecheck &&
          idea.status !== "testing" &&
          idea.status !== "completed"
            ? "บันทึกและส่งกลับให้ผู้แจ้งรีเช็ค"
            : "บันทึกผลลัพธ์การแก้ไข"}
        </Button>
      </div>
    </Card>
  );
}
