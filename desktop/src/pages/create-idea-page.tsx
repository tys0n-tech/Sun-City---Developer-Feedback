import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Send } from "lucide-react";
import { useApp } from "@/context/app-context";
import { createIdea, fetchCategories } from "@/lib/api";
import { Button, Card, useToast } from "@/components/ui";
import { AppleSelect } from "@/components/select";
import { RichTextEditor } from "@/components/rich-text-editor";
import {
  ImageDropzone,
  type DesktopUploadedFile,
} from "@/components/image-dropzone";
import { stripHtml } from "@/lib/format";
import {
  IDEA_PRIORITY_META,
  type CategoryRow,
  type IdeaPriority,
} from "@/lib/types";

export function CreateIdeaPage() {
  const navigate = useNavigate();
  const { user } = useApp();
  const { pushToast } = useToast();

  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [title, setTitle] = useState("");
  const [descriptionHtml, setDescriptionHtml] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [priority, setPriority] = useState<IdeaPriority>("normal");
  const [uploads, setUploads] = useState<DesktopUploadedFile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchCategories().then((list) => {
      setCategories(list);
      if (list[0]) setCategoryId(list[0].id);
    });
  }, []);

  const hasUploading = uploads.some((u) => u.status === "uploading");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    if (title.trim().length < 3) {
      setError("กรุณากรอกหัวข้ออย่างน้อย 3 ตัวอักษร");
      return;
    }
    if (stripHtml(descriptionHtml).length < 5) {
      setError("กรุณากรอกรายละเอียดอย่างน้อย 5 ตัวอักษร");
      return;
    }
    if (!categoryId) {
      setError("กรุณาเลือกหมวดหมู่");
      return;
    }
    if (hasUploading) {
      setError("กรุณารอให้อัปโหลดรูปภาพเสร็จก่อนส่ง");
      return;
    }

    setSubmitting(true);
    try {
      const uploadedFiles = uploads
        .filter((u) => u.status === "completed" && u.uploaded)
        .map((u) => u.uploaded!);

      const res = await createIdea(user, {
        title,
        descriptionHtml,
        categoryId,
        priority,
        uploadedFiles,
      });

      pushToast({
        variant: "success",
        title: `ส่งข้อเสนอ ${res.idea_code} เรียบร้อยแล้ว`,
      });
      navigate(`/ideas/${res.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ส่งข้อเสนอไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link
          to="/ideas"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#86868B] hover:text-[#1D1D1F]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> กลับไปยังข้อเสนอทั้งหมด
        </Link>
        <h1 className="mt-2 text-[26px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
          สร้างข้อเสนอใหม่
        </h1>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          {error && (
            <div className="rounded-[12px] border border-[#FF3B30]/25 bg-[#FF3B30]/[0.07] px-4 py-3 text-xs font-medium text-[#D70015]">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
              หัวข้อ (Title) *
            </label>
            <input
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
              <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                หมวดหมู่ (Category) *
              </label>
              <AppleSelect
                fullWidth
                size="lg"
                value={categoryId}
                onChange={setCategoryId}
                options={categories.map((c) => ({
                  value: c.id,
                  label: c.name,
                  dotColor: c.color,
                }))}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                ระดับความสำคัญ (Priority) *
              </label>
              <AppleSelect
                fullWidth
                size="lg"
                value={priority}
                onChange={(v) => setPriority(v as IdeaPriority)}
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

          {user && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                รูปภาพประกอบ (Attachments)
              </label>
              <ImageDropzone
                userId={user.id}
                folder="ideas"
                maxFiles={10}
                items={uploads}
                onChange={setUploads}
              />
            </div>
          )}

          <div className="flex justify-end border-t border-[#E5E5EA] pt-4">
            <Button
              type="submit"
              loading={submitting}
              disabled={hasUploading}
            >
              <Send className="h-4 w-4" /> ส่งข้อเสนอ
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
