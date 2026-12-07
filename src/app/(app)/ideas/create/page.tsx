"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Eye, Send } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AppleSelect } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { RichTextEditor } from "@/components/ideas/rich-text-editor";
import { IdeaPreviewModal } from "@/components/ideas/idea-preview-modal";
import {
  ChunkedDropzone,
  type UploadedAttachmentItem,
} from "@/components/upload/chunked-dropzone";
import type { CategoryRow, IdeaPriority } from "@/types/database";
import { IDEA_PRIORITY_META } from "@/types/domain";
import { invalidateClientCache } from "@/lib/client-cache";

export default function CreateIdeaPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [categories, setCategories] = useState<
    Pick<CategoryRow, "id" | "name" | "color">[]
  >([]);
  const [title, setTitle] = useState("");
  const [descriptionHtml, setDescriptionHtml] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [priority, setPriority] = useState<IdeaPriority>("normal");
  const [uploads, setUploads] = useState<UploadedAttachmentItem[]>([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/categories")
      .then((r) => r.json())
      .then((json) => {
        const list = (json.data?.categories ?? []) as Pick<
          CategoryRow,
          "id" | "name" | "color"
        >[];
        setCategories(list);
        if (list[0]) setCategoryId(list[0].id);
      });
  }, []);

  const hasUploading = uploads.some(
    (u) =>
      u.state === "initializing" ||
      u.state === "uploading" ||
      u.state === "paused" ||
      u.state === "verifying",
  );
  const hasUploadError = uploads.some((u) => u.state === "error");

  const validateBeforeAction = (): boolean => {
    setFormError(null);
    if (title.trim().length < 3) {
      setFormError("กรุณากรอกหัวข้ออย่างน้อย 3 ตัวอักษร");
      return false;
    }
    const stripped = descriptionHtml.replace(/<[^>]+>/g, "").trim();
    if (stripped.length < 5) {
      setFormError("กรุณากรอกรายละเอียดข้อเสนออย่างน้อย 5 ตัวอักษร");
      return false;
    }
    if (!categoryId) {
      setFormError("กรุณาเลือกหมวดหมู่");
      return false;
    }
    if (hasUploading) {
      setFormError("กรุณารอให้อัปโหลดรูปภาพเสร็จสมบูรณ์ก่อนส่ง");
      return false;
    }
    if (hasUploadError) {
      setFormError("มีรูปภาพที่อัปโหลดไม่สำเร็จ กรุณาลองใหม่หรือลบรูปนั้นออก");
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validateBeforeAction()) return;
    setSubmitting(true);
    try {
      const uploadSessionIds = uploads
        .filter((u) => u.state === "completed" && u.sessionId)
        .map((u) => u.sessionId!);

      const res = await fetch("/api/ideas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          descriptionHtml,
          categoryId,
          priority,
          uploadSessionIds,
        }),
      });
      const json = (await res.json()) as {
        data?: { id: string; idea_code: string };
        error?: { message?: string };
      };

      if (!res.ok || !json.data) {
        throw new Error(json.error?.message || "ไม่สามารถส่งข้อเสนอได้");
      }

      invalidateClientCache("dashboard");
      invalidateClientCache("ideas:");
      invalidateClientCache("my-ideas:");
      pushToast({
        variant: "success",
        title: `ส่งข้อเสนอ ${json.data.idea_code} เรียบร้อยแล้ว`,
        description: "ทีม Developer ได้รับการแจ้งเตือนแล้ว",
      });
      router.push(`/ideas/${json.data.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
      setPreviewOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategory = categories.find((c) => c.id === categoryId);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          href="/ideas"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#86868B] hover:text-[#1D1D1F]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> กลับไปยังรายการข้อเสนอ
        </Link>
        <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
          สร้างข้อเสนอใหม่
        </h1>
        <p className="mt-1 text-sm text-[#86868B]">
          ส่งไอเดีย ฟีเจอร์ หรือรายงานปัญหาพร้อมรูปภาพประกอบให้ทีม Developer ตรวจสอบ
        </p>
      </div>

      <Card className="p-6 sm:p-7 space-y-6">
        {formError && (
          <div className="rounded-[12px] border border-[#FF3B30]/25 bg-[#FF3B30]/[0.07] px-4 py-3 text-xs font-medium text-[#D70015]">
            {formError}
          </div>
        )}

        <div>
          <label
            htmlFor="idea-title"
            className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]"
          >
            หัวข้อ (Title) *
          </label>
          <input
            id="idea-title"
            type="text"
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="เช่น ปรับสมดุลระบบคราฟต์อาวุธ หรือ แจ้งบั๊กการาจรถหาย"
            className="apple-input h-11 w-full px-4 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="idea-category"
              className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]"
            >
              หมวดหมู่ (Category) *
            </label>
            <AppleSelect
              id="idea-category"
              ariaLabel="หมวดหมู่"
              fullWidth
              size="lg"
              value={categoryId}
              onChange={setCategoryId}
              placeholder="เลือกหมวดหมู่..."
              options={categories.map((cat) => ({
                value: cat.id,
                label: cat.name,
                dotColor: cat.color,
              }))}
            />
          </div>

          <div>
            <label
              htmlFor="idea-priority"
              className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]"
            >
              ระดับความสำคัญ (Priority) *
            </label>
            <AppleSelect
              id="idea-priority"
              ariaLabel="ระดับความสำคัญ"
              fullWidth
              size="lg"
              value={priority}
              onChange={(val) => setPriority(val as IdeaPriority)}
              options={Object.entries(IDEA_PRIORITY_META).map(([slug, meta]) => ({
                value: slug,
                label: `${meta.label} — ${meta.thaiLabel}`,
                dotColor: meta.dotColor,
              }))}
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
            รายละเอียด (Description) *
          </label>
          <RichTextEditor value={descriptionHtml} onChange={setDescriptionHtml} />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
            รูปภาพประกอบ (Attachments)
          </label>
          <ChunkedDropzone
            context="idea"
            maxFiles={10}
            items={uploads}
            onItemsChange={setUploads}
          />
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-[#E5E5EA] pt-5 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={() => {
              if (validateBeforeAction()) setPreviewOpen(true);
            }}
            disabled={submitting || hasUploading}
          >
            <Eye className="h-4 w-4" /> ดูตัวอย่างก่อนส่ง
          </Button>
          <Button
            onClick={() => void handleSubmit()}
            loading={submitting}
            disabled={hasUploading}
          >
            <Send className="h-4 w-4" /> ส่งข้อเสนอ
          </Button>
        </div>
      </Card>

      <IdeaPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        onConfirmSubmit={() => void handleSubmit()}
        submitting={submitting}
        title={title}
        descriptionHtml={descriptionHtml}
        category={selectedCategory}
        priority={priority}
        previewImages={uploads.map((u) => ({
          localId: u.localId,
          previewUrl: u.previewUrl,
          name: u.file.name,
        }))}
      />
    </div>
  );
}
