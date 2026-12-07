"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Paperclip,
  Trash2,
  Users,
} from "lucide-react";
import { useApp } from "@/components/providers/app-providers";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CategoryPill, PriorityBadge, StatusBadge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ImageLightbox, type LightboxImage } from "@/components/ui/lightbox";
import { useToast } from "@/components/ui/toast";
import { IdeaChatPanel } from "@/components/chat/idea-chat-panel";
import { AdminRecheckCard } from "@/components/ideas/admin-recheck-card";
import { DeveloperTriagePanel } from "@/components/ideas/developer-triage-panel";
import { StatusHistoryList } from "@/components/ideas/status-history-list";
import { canDeleteIdea, canManageWorkflow } from "@/lib/security/rbac";
import {
  formatAuthorName,
  formatDateTimeTh,
  formatFileSize,
} from "@/lib/format";
import { getClientCache, setClientCache } from "@/lib/client-cache";
import type { IdeaDetail, UserStub } from "@/types/domain";

export default function IdeaDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, onlineUserIds } = useApp();
  const { pushToast } = useToast();
  const ideaId = params.id;

  const rawCached = getClientCache<IdeaDetail>(`idea:${ideaId}`);
  const cachedIdea =
    rawCached && typeof rawCached.id === "string" && Array.isArray(rawCached.attachments)
      ? rawCached
      : null;
  const [idea, setIdea] = useState<IdeaDetail | null>(cachedIdea);
  const [directoryUsers, setDirectoryUsers] = useState<UserStub[]>(
    () => getClientCache<UserStub[]>("directory:all") ?? [],
  );
  const [loading, setLoading] = useState(!cachedIdea);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const loadIdea = useCallback(async () => {
    try {
      const res = await fetch(`/api/ideas/${ideaId}`);
      const json = (await res.json()) as {
        data?: { idea: IdeaDetail };
        error?: { message?: string };
      };
      if (!res.ok || !json.data?.idea) {
        throw new Error(json.error?.message || "ไม่พบข้อเสนอนี้");
      }
      setClientCache(`idea:${ideaId}`, json.data.idea);
      setIdea(json.data.idea);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setLoading(false);
    }
  }, [ideaId]);

  useEffect(() => {
    void loadIdea();
    if (!getClientCache<UserStub[]>("directory:all")) {
      void fetch("/api/users/directory")
        .then((r) => r.json())
        .then((j) => {
          if (j.data?.users) {
            setDirectoryUsers(j.data.users);
            setClientCache("directory:all", j.data.users);
          }
        });
    }
  }, [loadIdea]);

  const assignableUsers = directoryUsers;

  const lightboxImages = useMemo<LightboxImage[]>(
    () =>
      (idea?.attachments ?? []).map((a) => ({
        url: a.url,
        fileName: a.file_name,
      })),
    [idea?.attachments],
  );

  const handleDeleteIdea = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/ideas/${ideaId}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) throw new Error(json.error?.message || "ลบข้อเสนอไม่สำเร็จ");
      pushToast({ variant: "success", title: "ลบข้อเสนอเรียบร้อยแล้ว" });
      router.replace("/ideas");
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDeleting(false);
      setConfirmDeleteOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-44" />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <div className="space-y-5 xl:col-span-7">
            <Skeleton className="h-64 rounded-[18px]" />
            <Skeleton className="h-44 rounded-[18px]" />
          </div>
          <div className="xl:col-span-5">
            <Skeleton className="h-[680px] rounded-[18px]" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !idea) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <AlertCircle className="mx-auto h-10 w-10 text-[#FF3B30]" />
        <h2 className="mt-3 text-lg font-semibold text-[#1D1D1F]">
          {error || "ไม่พบข้อเสนอนี้"}
        </h2>
        <div className="mt-5">
          <Link href="/ideas">
            <Button variant="secondary">กลับไปหน้ารายการข้อเสนอ</Button>
          </Link>
        </div>
      </Card>
    );
  }

  const attachmentsList = Array.isArray(idea.attachments) ? idea.attachments : [];
  const initialAttachments = attachmentsList.filter(
    (a) => a.attachment_kind !== "resolution",
  );
  const resolutionAttachments = attachmentsList.filter(
    (a) => a.attachment_kind === "resolution",
  );
  const showDeveloperPanel = user ? canManageWorkflow(user.role) : false;
  const allowDelete = user
    ? canDeleteIdea(user.role, user.id, idea.author.id, idea.status)
    : false;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/ideas"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#86868B] hover:text-[#1D1D1F]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> กลับไปยังข้อเสนอทั้งหมด
        </Link>

        {allowDelete && (
          <Button
            variant="ghost"
            size="sm"
            className="text-[#FF3B30] hover:bg-[#FF3B30]/10 hover:text-[#FF3B30]"
            onClick={() => setConfirmDeleteOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5" /> ลบข้อเสนอ
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left column: Idea details, attachments, dev controls, status history */}
        <div className="space-y-6 xl:col-span-7">
          {idea.status === "testing" && (
            <AdminRecheckCard idea={idea} onUpdated={loadIdea} />
          )}

          <Card className="p-6 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-[#F5F5F7] px-2.5 py-1 font-mono text-xs font-semibold text-[#1D1D1F]">
                {idea.idea_code}
              </span>
              <StatusBadge status={idea.status} showThai />
              <PriorityBadge priority={idea.priority} />
              {idea.category && (
                <CategoryPill
                  name={idea.category.name}
                  color={idea.category.color}
                />
              )}
            </div>

            <h1 className="text-[24px] font-semibold leading-snug tracking-[-0.02em] text-[#1D1D1F]">
              {idea.title}
            </h1>

            {/* Meta Grid */}
            <div className="grid grid-cols-1 gap-3 rounded-[14px] border border-[#F2F2F7] bg-[#F5F5F7]/65 p-4 text-xs sm:grid-cols-2">
              <div className="flex items-center gap-2.5">
                <UserAvatar
                  name={idea.author.display_name}
                  avatarUrl={idea.author.avatar_url}
                  size="sm"
                  online={onlineUserIds.has(idea.author.id)}
                />
                <div>
                  <p className="text-[#86868B]">ผู้สร้าง (Author)</p>
                  <p className="font-semibold text-[#1D1D1F]">
                    {formatAuthorName(idea.author)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-[#E5E5EA] text-[#007AFF]">
                  <Users className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[#86868B]">Developer ผู้รับผิดชอบ</p>
                  <p className="truncate font-semibold text-[#1D1D1F]">
                    {idea.assignees.length > 0
                      ? idea.assignees.map((d) => d.display_name).join(", ")
                      : "ยังไม่ได้มอบหมาย"}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[#6E6E73]">
                <Calendar className="h-3.5 w-3.5 text-[#86868B]" />
                <span>สร้างเมื่อ: {formatDateTimeTh(idea.created_at)}</span>
              </div>

              <div className="flex items-center gap-2 text-[#6E6E73]">
                <Clock className="h-3.5 w-3.5 text-[#86868B]" />
                <span>อัปเดตล่าสุด: {formatDateTimeTh(idea.updated_at)}</span>
              </div>
            </div>

            {/* Sanitized HTML Description */}
            <div
              className="prose-apple pt-1"
              dangerouslySetInnerHTML={{ __html: idea.description_html }}
            />

            {/* Initial Attachments */}
            {initialAttachments.length > 0 && (
              <div className="border-t border-[#F2F2F7] pt-5">
                <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                  <Paperclip className="h-3.5 w-3.5 text-[#86868B]" />
                  รูปภาพประกอบ ({initialAttachments.length})
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {initialAttachments.map((att) => {
                    const globalIdx = lightboxImages.findIndex(
                      (img) => img.url === att.url,
                    );
                    return (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => setLightboxIndex(globalIdx)}
                        className="group overflow-hidden rounded-[14px] border border-[#E5E5EA] bg-[#F5F5F7] text-left cursor-pointer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={att.url}
                          alt={att.file_name}
                          className="h-32 w-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                        <div className="bg-white px-2.5 py-1.5">
                          <p className="truncate text-[11px] font-medium text-[#1D1D1F]">
                            {att.file_name}
                          </p>
                          <p className="text-[10px] text-[#86868B]">
                            {formatFileSize(att.file_size)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Resolution Summary & Post-Fix Proof */}
            {(idea.resolution_notes || resolutionAttachments.length > 0) && (
              <div className="rounded-[16px] border border-[#34C759]/30 bg-[#34C759]/[0.05] p-4 space-y-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#1E8E3E]">
                  <CheckCircle2 className="h-4 w-4" />
                  รายละเอียดการแก้ไขและผลลัพธ์จากทีม Developer
                </p>
                {idea.resolution_notes && (
                  <p className="whitespace-pre-wrap text-sm text-[#1D1D1F]">
                    {idea.resolution_notes}
                  </p>
                )}
                {resolutionAttachments.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {resolutionAttachments.map((att) => {
                      const globalIdx = lightboxImages.findIndex(
                        (img) => img.url === att.url,
                      );
                      return (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() => setLightboxIndex(globalIdx)}
                          className="overflow-hidden rounded-[12px] border border-[#34C759]/25 bg-white cursor-pointer"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={att.url}
                            alt={att.file_name}
                            className="h-28 w-full object-cover hover:opacity-95"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </Card>

          {showDeveloperPanel && (
            <DeveloperTriagePanel
              idea={idea}
              developers={assignableUsers}
              onUpdated={loadIdea}
            />
          )}

          <StatusHistoryList history={idea.status_history} />
        </div>

        {/* Right column: Sticky Real-Time Chat Panel */}
        <div className="xl:col-span-5">
          <div className="xl:sticky xl:top-6">
            <IdeaChatPanel
              ideaId={idea.id}
              directoryUsers={directoryUsers}
              onIdeaUpdated={loadIdea}
            />
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDeleteIdea()}
        loading={deleting}
        title={`ลบข้อเสนอ ${idea.idea_code}?`}
        description="ข้อเสนอนี้จะถูกซ่อนออกจากระบบทั้งหมด คุณแน่ใจหรือไม่ว่าต้องการดำเนินการต่อ"
        confirmLabel="ยืนยันการลบ"
      />

      <ImageLightbox
        images={lightboxImages}
        initialIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
      />
    </div>
  );
}
