"use client";

import React, { useState } from "react";
import { CheckCircle2, ClipboardCheck, RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useApp } from "@/components/providers/app-providers";
import { canRecheckAndCloseIdea } from "@/lib/security/rbac";
import { formatAuthorName } from "@/lib/format";
import { invalidateClientCache } from "@/lib/client-cache";
import type { IdeaDetail } from "@/types/domain";

export function AdminRecheckCard({
  idea,
  onUpdated,
}: {
  idea: IdeaDetail;
  onUpdated: () => Promise<void>;
}) {
  const { user } = useApp();
  const { pushToast } = useToast();
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState<"close" | "reopen" | null>(null);

  if (idea.status !== "testing" || !user) return null;

  const canAct = canRecheckAndCloseIdea(
    user.role,
    user.id,
    idea.author.id,
    idea.status,
  );
  const authorName = formatAuthorName(idea.author);

  const invalidateAll = () => {
    invalidateClientCache("dashboard");
    invalidateClientCache("ideas:");
    invalidateClientCache("my-ideas:");
    invalidateClientCache(`idea:${idea.id}`);
  };

  const handleCloseReport = async () => {
    setSubmitting("close");
    try {
      const res = await fetch(`/api/ideas/${idea.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "completed",
          note: note.trim() || "ผู้แจ้งรีเช็คผ่านและกดปิดรีพอร์ต",
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        throw new Error(json.error?.message || "ไม่สามารถปิดรีพอร์ตได้");
      }
      setNote("");
      invalidateAll();
      pushToast({
        variant: "success",
        title: "ปิดรีพอร์ตเรียบร้อยแล้ว",
        description: `ยืนยันผลการแก้ไข ${idea.idea_code} เสร็จสมบูรณ์`,
      });
      await onUpdated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSubmitting(null);
    }
  };

  const handleSendBackToDev = async () => {
    if (note.trim().length < 3) {
      pushToast({
        variant: "error",
        title: "กรุณาระบุสิ่งที่ยังต้องแก้ไข",
        description: "กรอกรายละเอียดเพิ่มเติมอย่างน้อย 3 ตัวอักษรเพื่อให้ทีม Dev แก้ไขได้ตรงจุด",
      });
      return;
    }

    setSubmitting("reopen");
    try {
      const res = await fetch(`/api/ideas/${idea.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "in_progress",
          note: note.trim(),
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        throw new Error(json.error?.message || "ไม่สามารถส่งกลับให้ทีม Dev ได้");
      }
      setNote("");
      invalidateAll();
      pushToast({
        variant: "info",
        title: "ส่งกลับให้ทีม Dev แก้ไขเพิ่มเติมแล้ว",
        description: "ระบบแจ้งเตือนทีม Dev พร้อมหมายเหตุของคุณเรียบร้อย",
      });
      await onUpdated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSubmitting(null);
    }
  };

  if (!canAct) {
    return (
      <Card className="border-[#AF52DE]/25 bg-[#AF52DE]/[0.05] p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#AF52DE]/15 text-[#8944AB]">
            <ClipboardCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#1D1D1F]">
              ส่งกลับให้ผู้แจ้งรีเช็คแล้ว
            </p>
            <p className="mt-0.5 text-xs text-[#6E6E73]">
              กำลังรอ <span className="font-semibold text-[#1D1D1F]">{authorName}</span>{" "}
              ตรวจสอบผลการแก้ไขและกดปิดรีพอร์ต
            </p>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="border-[#AF52DE]/35 bg-gradient-to-br from-[#AF52DE]/[0.07] via-white to-[#34C759]/[0.05] p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#AF52DE]/15 text-[#8944AB]">
          <ClipboardCheck className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-[#1D1D1F]">
            ทีม Dev แก้ไขเสร็จแล้ว — รอคุณรีเช็คและกดปิดรีพอร์ต
          </p>
          <p className="mt-0.5 text-xs text-[#6E6E73]">
            กรุณาตรวจสอบผลการแก้ไขในเซิร์ฟเวอร์ หากเรียบร้อยให้กดปุ่มปิดรีพอร์ต หรือหากยังมีปัญหาให้ระบุรายละเอียดแล้วส่งกลับให้ Dev แก้ใหม่
          </p>
        </div>
      </div>

      {idea.resolution_notes && (
        <div className="rounded-[12px] border border-[#E5E5EA] bg-white/90 px-3.5 py-2.5 text-xs text-[#1D1D1F]">
          <p className="mb-1 text-[11px] font-semibold text-[#8944AB]">
            สรุปการแก้ไขจากทีม Dev:
          </p>
          <p className="whitespace-pre-wrap leading-relaxed text-[#3A3A3C]">
            {idea.resolution_notes}
          </p>
        </div>
      )}

      <div>
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="หมายเหตุหลังรีเช็ค (ไม่บังคับหากปิดรีพอร์ต · บังคับหากส่งกลับแก้ใหม่)"
          className="apple-input h-10 w-full bg-white px-3.5 text-sm"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          size="sm"
          loading={submitting === "close"}
          disabled={submitting !== null}
          onClick={() => void handleCloseReport()}
          className="bg-[#34C759] text-white hover:bg-[#2DB24E] shadow-[0_2px_8px_rgba(52,199,89,0.28)]"
        >
          <CheckCircle2 className="h-4 w-4" />
          ตรวจสอบแล้ว · ปิดรีพอร์ต
        </Button>

        <Button
          variant="secondary"
          size="sm"
          loading={submitting === "reopen"}
          disabled={submitting !== null}
          onClick={() => void handleSendBackToDev()}
          className="border-[#FF9500]/40 text-[#B25000] hover:bg-[#FF9500]/10"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          ยังไม่ผ่าน · ส่งกลับให้ Dev แก้ใหม่
        </Button>
      </div>
    </Card>
  );
}
