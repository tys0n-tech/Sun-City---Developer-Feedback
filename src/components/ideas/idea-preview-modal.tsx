"use client";

import React from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { CategoryPill, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { sanitizePreviewHtml } from "@/lib/security/client-sanitize";
import type { IdeaPriority } from "@/types/database";

export function IdeaPreviewModal({
  open,
  onClose,
  onConfirmSubmit,
  submitting,
  title,
  descriptionHtml,
  category,
  priority,
  previewImages,
}: {
  open: boolean;
  onClose: () => void;
  onConfirmSubmit: () => void;
  submitting: boolean;
  title: string;
  descriptionHtml: string;
  category?: { name: string; color: string };
  priority: IdeaPriority;
  previewImages: Array<{ localId: string; previewUrl: string; name: string }>;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ตัวอย่างข้อเสนอก่อนส่ง"
      description="ตรวจสอบข้อมูลและรูปภาพให้ครบถ้วนก่อนส่งให้ทีม Developer"
      size="lg"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status="submitted" showThai />
          {category && (
            <CategoryPill name={category.name} color={category.color} />
          )}
          <PriorityBadge priority={priority} />
        </div>

        <h3 className="text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
          {title || "ยังไม่ได้กรอกหัวข้อ"}
        </h3>

        <div
          className="prose-apple rounded-[16px] border border-[#E5E5EA] bg-[#F5F5F7]/50 p-4"
          dangerouslySetInnerHTML={{
            __html:
              sanitizePreviewHtml(descriptionHtml) || "<p>ไม่มีรายละเอียด</p>",
          }}
        />

        {previewImages.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold text-[#86868B]">
              รูปภาพแนบ ({previewImages.length})
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {previewImages.map((img) => (
                <div
                  key={img.localId}
                  className="overflow-hidden rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.previewUrl}
                    alt={img.name}
                    className="h-28 w-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2.5 border-t border-[#E5E5EA] pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            กลับไปแก้ไข
          </Button>
          <Button onClick={onConfirmSubmit} loading={submitting}>
            ยืนยันและส่งข้อเสนอ
          </Button>
        </div>
      </div>
    </Modal>
  );
}
