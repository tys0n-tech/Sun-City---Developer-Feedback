import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ImagePlus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  UserCheck,
  Wrench,
} from "lucide-react";
import { useApp } from "@/context/app-context";
import { getSupabase } from "@/lib/supabase";
import {
  deleteIdea,
  deleteIdeaMessage,
  fetchIdeaDetail,
  fetchIdeaMessages,
  fetchUserDirectory,
  markIdeaRead,
  sendIdeaMessage,
  updateIdeaAssignments,
  updateIdeaResolution,
  updateIdeaStatus,
} from "@/lib/api";
import { getCached, setCached } from "@/lib/cache";
import {
  canDeleteIdea,
  canManageWorkflow,
  canRecheckAndCloseIdea,
} from "@/lib/rbac";
import {
  Button,
  Card,
  CategoryPill,
  ImageLightbox,
  PriorityBadge,
  Skeleton,
  StatusBadge,
  UserAvatar,
  useToast,
} from "@/components/ui";
import { AppleSelect } from "@/components/select";
import {
  ImageDropzone,
  type DesktopUploadedFile,
} from "@/components/image-dropzone";
import {
  formatAuthorName,
  formatDateTimeTh,
  formatRelativeTimeTh,
} from "@/lib/format";
import {
  IDEA_STATUS_META,
  type ChatMessageView,
  type IdeaDetail,
  type IdeaStatus,
  type UserStub,
} from "@/lib/types";

export function IdeaDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, onlineUserIds } = useApp();
  const { pushToast } = useToast();

  const cachedIdea = id ? getCached<IdeaDetail>(`idea:${id}`) : null;
  const [idea, setIdea] = useState<IdeaDetail | null>(cachedIdea);
  const [members, setMembers] = useState<UserStub[]>(
    () => getCached<UserStub[]>("directory") ?? [],
  );
  const [messages, setMessages] = useState<ChatMessageView[]>([]);
  const [loading, setLoading] = useState(!cachedIdea);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [customLightbox, setCustomLightbox] = useState<{
    images: Array<{ url: string; fileName: string }>;
    index: number;
  } | null>(null);

  // Admin Re-check state
  const [recheckNote, setRecheckNote] = useState("");
  const [recheckUploads, setRecheckUploads] = useState<DesktopUploadedFile[]>([]);
  const [recheckLoading, setRecheckLoading] = useState<"close" | "reopen" | null>(null);

  // Dev Triage state
  const [status, setStatus] = useState<IdeaStatus>("submitted");
  const [statusNote, setStatusNote] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>([]);
  const [savingAssign, setSavingAssign] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState("");
  const [submitRecheck, setSubmitRecheck] = useState(true);
  const [resUploads, setResUploads] = useState<DesktopUploadedFile[]>([]);
  const [savingRes, setSavingRes] = useState(false);

  // Chat state
  const [chatDraft, setChatDraft] = useState("");
  const [chatUploads, setChatUploads] = useState<DesktopUploadedFile[]>([]);
  const [showChatUpload, setShowChatUpload] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const loadAll = useCallback(async () => {
    if (!id) return;
    try {
      const [detail, msgs, dir] = await Promise.all([
        fetchIdeaDetail(id),
        fetchIdeaMessages(id),
        fetchUserDirectory(),
      ]);
      setIdea(detail);
      setCached(`idea:${id}`, detail);
      setMessages(msgs);
      setMembers(dir);
      setCached("directory", dir);
      setStatus(detail.status);
      setSelectedAssignees(detail.assignees.map((a) => a.id));
      setResolutionNotes(detail.resolution_notes ?? "");
      setSubmitRecheck(
        detail.status !== "testing" && detail.status !== "completed",
      );
      if (user) void markIdeaRead(user.id, id);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "โหลดข้อเสนอไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  }, [id, user, pushToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Real-time messages subscription
  useEffect(() => {
    if (!id) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`desktop-idea-chat-${id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "messages",
          filter: `idea_id=eq.${id}`,
        },
        () => {
          void fetchIdeaMessages(id).then((msgs) => {
            setMessages(msgs);
            if (user) void markIdeaRead(user.id, id);
          });
        },
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [id, user]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const lightboxImages = useMemo(
    () => (idea?.attachments ?? []).map((a) => ({ url: a.url, fileName: a.file_name })),
    [idea?.attachments],
  );

  const historyAttachmentsMap = useMemo(() => {
    const map = new Map<string, ChatMessageView["attachments"]>();
    if (!idea?.status_history?.length || !messages.length) return map;
    const recheckMsgs = messages.filter(
      (m) =>
        m.attachments.length > 0 &&
        (m.content.startsWith("[ส่งกลับแก้ไขเพิ่มเติม]") ||
          m.content.startsWith("[รีเช็คผ่าน · ปิดรีพอร์ต]")),
    );
    for (const h of idea.status_history) {
      const hTime = new Date(h.created_at).getTime();
      const matched = recheckMsgs.filter(
        (m) =>
          m.sender_id === h.actor.id &&
          Math.abs(new Date(m.created_at).getTime() - hTime) < 60_000,
      );
      if (matched.length > 0) {
        map.set(
          h.id,
          matched.flatMap((m) => m.attachments),
        );
      }
    }
    return map;
  }, [idea?.status_history, messages]);

  if (loading || !idea || !user) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-44" />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          <Skeleton className="h-96 rounded-[18px] xl:col-span-7" />
          <Skeleton className="h-[600px] rounded-[18px] xl:col-span-5" />
        </div>
      </div>
    );
  }

  const showDevPanel = canManageWorkflow(user.role);
  const allowDelete = canDeleteIdea(user.role, user.id, idea.author.id, idea.status);
  const canRecheck = canRecheckAndCloseIdea(user.role, user.id, idea.author.id, idea.status);
  const isDevNonCreator = user.role === "developer" && user.id !== idea.author.id;
  const initialAttachments = idea.attachments.filter((a) => a.attachment_kind !== "resolution");
  const resolutionAttachments = idea.attachments.filter((a) => a.attachment_kind === "resolution");

  const handleCloseReport = async () => {
    if (recheckUploads.some((u) => u.status === "uploading")) {
      pushToast({ variant: "info", title: "กรุณารออัปโหลดรูปภาพให้เสร็จก่อน" });
      return;
    }
    const uploadedFiles = recheckUploads
      .filter((u) => u.status === "completed" && u.uploaded)
      .map((u) => u.uploaded!);
    setRecheckLoading("close");
    try {
      const noteText = recheckNote.trim() || "ผู้แจ้งรีเช็คผ่านและกดปิดรีพอร์ต";
      await updateIdeaStatus(user, idea, "completed", noteText);
      if (uploadedFiles.length > 0) {
        await sendIdeaMessage(
          user,
          idea,
          `[รีเช็คผ่าน · ปิดรีพอร์ต] ${recheckNote.trim() || "แนบรูปภาพยืนยันการตรวจสอบ"}`,
          uploadedFiles,
        );
      }
      setRecheckNote("");
      setRecheckUploads([]);
      pushToast({ variant: "success", title: "ปิดรีพอร์ตเรียบร้อยแล้ว" });
      await loadAll();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setRecheckLoading(null);
    }
  };

  const handleReopenToDev = async () => {
    if (recheckUploads.some((u) => u.status === "uploading")) {
      pushToast({ variant: "info", title: "กรุณารออัปโหลดรูปภาพให้เสร็จก่อน" });
      return;
    }
    const uploadedFiles = recheckUploads
      .filter((u) => u.status === "completed" && u.uploaded)
      .map((u) => u.uploaded!);
    if (recheckNote.trim().length < 3 && uploadedFiles.length === 0) {
      pushToast({
        variant: "error",
        title: "กรุณาระบุสิ่งที่ยังต้องแก้ไข (อย่างน้อย 3 ตัวอักษร) หรือแนบรูปภาพประกอบ",
      });
      return;
    }
    setRecheckLoading("reopen");
    try {
      const noteText =
        recheckNote.trim().length >= 3
          ? recheckNote.trim()
          : "ส่งกลับแก้ไขเพิ่มเติม (แนบรูปภาพประกอบ)";
      await updateIdeaStatus(user, idea, "in_progress", noteText);
      if (uploadedFiles.length > 0) {
        await sendIdeaMessage(
          user,
          idea,
          `[ส่งกลับแก้ไขเพิ่มเติม] ${recheckNote.trim() || "แนบรูปภาพประกอบจุดที่ต้องแก้ไข"}`,
          uploadedFiles,
        );
      }
      setRecheckNote("");
      setRecheckUploads([]);
      pushToast({ variant: "info", title: "ส่งกลับให้ทีม Dev แก้ไขเพิ่มเติมแล้ว" });
      await loadAll();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "เกิดข้อผิดพลาด",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setRecheckLoading(null);
    }
  };

  const handleSaveStatus = async (overrideStatus?: IdeaStatus, overrideNote?: string) => {
    const targetStatus = overrideStatus ?? status;
    const targetNote = overrideNote ?? statusNote;
    if (targetStatus === "rejected" && targetNote.trim().length < 5) {
      pushToast({ variant: "error", title: "กรุณาระบุเหตุผลอย่างน้อย 5 ตัวอักษร" });
      return;
    }
    setSavingStatus(true);
    try {
      await updateIdeaStatus(user, idea, targetStatus, targetNote);
      setStatusNote("");
      pushToast({
        variant: "success",
        title: `อัปเดตสถานะเป็น ${IDEA_STATUS_META[targetStatus].thaiLabel}`,
      });
      await loadAll();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "อัปเดตสถานะไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingStatus(false);
    }
  };

  const handleSaveAssign = async () => {
    setSavingAssign(true);
    try {
      await updateIdeaAssignments(user, idea, selectedAssignees);
      pushToast({ variant: "success", title: "บันทึกผู้รับผิดชอบแล้ว" });
      await loadAll();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "บันทึกไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingAssign(false);
    }
  };

  const handleSaveResolution = async () => {
    setSavingRes(true);
    try {
      const uploadedFiles = resUploads
        .filter((u) => u.status === "completed" && u.uploaded)
        .map((u) => u.uploaded!);
      await updateIdeaResolution(user, idea, {
        resolutionNotes,
        uploadedFiles,
        submitForRecheck: submitRecheck,
      });
      setResUploads([]);
      pushToast({
        variant: "success",
        title: submitRecheck
          ? "บันทึกและส่งกลับให้ผู้แจ้งรีเช็คแล้ว"
          : "บันทึกรายละเอียดการแก้ไขแล้ว",
      });
      await loadAll();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "บันทึกไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSavingRes(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const uploadedFiles = chatUploads
      .filter((u) => u.status === "completed" && u.uploaded)
      .map((u) => u.uploaded!);
    if (!chatDraft.trim() && uploadedFiles.length === 0) return;

    setSendingChat(true);
    try {
      await sendIdeaMessage(user, idea, chatDraft, uploadedFiles);
      setChatDraft("");
      setChatUploads([]);
      setShowChatUpload(false);
      setMessages(await fetchIdeaMessages(idea.id));
    } catch (err) {
      pushToast({
        variant: "error",
        title: "ส่งข้อความไม่สำเร็จ",
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setSendingChat(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/ideas"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#86868B] hover:text-[#1D1D1F]"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> กลับไปยังข้อเสนอทั้งหมด
        </Link>
        {allowDelete && (
          <Button
            variant="ghost"
            size="sm"
            className="text-[#FF3B30] hover:bg-[#FF3B30]/10"
            onClick={async () => {
              if (!window.confirm("ต้องการลบข้อเสนอนี้ใช่หรือไม่?")) return;
              await deleteIdea(idea.id);
              pushToast({ variant: "success", title: "ลบข้อเสนอแล้ว" });
              navigate("/ideas");
            }}
          >
            <Trash2 className="h-3.5 w-3.5" /> ลบข้อเสนอ
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-7">
          {/* Admin Re-check & Close Card */}
          {idea.status === "testing" && (
            canRecheck ? (
              <Card className="border-[#AF52DE]/35 bg-gradient-to-br from-[#AF52DE]/[0.07] via-white to-[#34C759]/[0.05] p-5 space-y-3.5">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#AF52DE]/15 text-[#8944AB]">
                    <ClipboardCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-[15px] font-semibold text-[#1D1D1F]">
                      ทีม Dev แก้ไขเสร็จแล้ว — รอคุณรีเช็คและกดปิดรีพอร์ต
                    </p>
                    <p className="mt-0.5 text-xs text-[#6E6E73]">
                      ตรวจสอบผลการแก้ไขแล้วกดปิดรีพอร์ต หรือระบุปัญหาเพื่อส่งกลับให้ Dev แก้ใหม่
                    </p>
                  </div>
                </div>
                {idea.resolution_notes && (
                  <div className="rounded-[12px] border border-[#E5E5EA] bg-white px-3.5 py-2.5 text-xs">
                    <p className="mb-1 text-[11px] font-semibold text-[#8944AB]">
                      สรุปการแก้ไขจากทีม Dev:
                    </p>
                    <p className="whitespace-pre-wrap text-[#3A3A3C]">
                      {idea.resolution_notes}
                    </p>
                  </div>
                )}
                <input
                  type="text"
                  value={recheckNote}
                  onChange={(e) => setRecheckNote(e.target.value)}
                  placeholder="หมายเหตุหลังรีเช็ค (จำเป็นหากส่งกลับแก้ใหม่)"
                  className="apple-input h-10 w-full bg-white px-3.5 text-sm"
                />
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-[#6E6E73]">
                    แนบรูปภาพประกอบให้ทีม Dev (ลากวาง / คลิกเลือก / Ctrl+V)
                  </p>
                  <ImageDropzone
                    userId={user.id}
                    folder="messages"
                    maxFiles={6}
                    compact
                    items={recheckUploads}
                    onChange={setRecheckUploads}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    loading={recheckLoading === "close"}
                    onClick={() => void handleCloseReport()}
                    className="bg-[#34C759] hover:bg-[#2DB24E]"
                  >
                    <CheckCircle2 className="h-4 w-4" /> ตรวจสอบแล้ว · ปิดรีพอร์ต
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={recheckLoading === "reopen"}
                    onClick={() => void handleReopenToDev()}
                    className="border-[#FF9500]/40 text-[#B25000] hover:bg-[#FF9500]/10"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> ยังไม่ผ่าน · ส่งกลับแก้ใหม่
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="border-[#AF52DE]/25 bg-[#AF52DE]/[0.05] p-4 flex items-center gap-3">
                <ClipboardCheck className="h-5 w-5 text-[#8944AB] shrink-0" />
                <p className="text-xs text-[#1D1D1F]">
                  ส่งกลับให้{" "}
                  <span className="font-semibold">
                    {formatAuthorName(idea.author)}
                  </span>{" "}
                  รีเช็คแล้ว — รอผู้แจ้งตรวจสอบและกดปิดรีพอร์ต
                </p>
              </Card>
            )
          )}

          {/* Main Idea Card */}
          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-[#F5F5F7] px-2.5 py-1 font-mono text-xs font-semibold">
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

            <h1 className="text-[22px] font-semibold text-[#1D1D1F]">
              {idea.title}
            </h1>

            <div className="flex flex-wrap items-center gap-4 rounded-[12px] bg-[#F5F5F7]/70 px-4 py-2.5 text-xs text-[#6E6E73]">
              <span className="flex items-center gap-2">
                <UserAvatar
                  name={idea.author.display_name}
                  avatarUrl={idea.author.avatar_url}
                  size="xs"
                  online={onlineUserIds.has(idea.author.id)}
                />
                <strong className="text-[#1D1D1F]">
                  {formatAuthorName(idea.author)}
                </strong>
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {formatDateTimeTh(idea.created_at)}
              </span>
            </div>

            <div
              className="prose-apple"
              dangerouslySetInnerHTML={{ __html: idea.description_html }}
            />

            {initialAttachments.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 pt-2">
                {initialAttachments.map((att) => {
                  const idx = lightboxImages.findIndex((i) => i.url === att.url);
                  return (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => setLightboxIdx(idx)}
                      className="overflow-hidden rounded-[12px] border border-[#E5E5EA] cursor-pointer"
                    >
                      <img
                        src={att.url}
                        alt={att.file_name}
                        className="h-28 w-full object-cover hover:opacity-90"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            {(idea.resolution_notes || resolutionAttachments.length > 0) && (
              <div className="rounded-[14px] border border-[#34C759]/25 bg-[#34C759]/[0.05] p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#1E8E3E]">
                  รายละเอียดและภาพหลังแก้ไข
                </p>
                {idea.resolution_notes && (
                  <p className="whitespace-pre-wrap text-sm text-[#1D1D1F]">
                    {idea.resolution_notes}
                  </p>
                )}
                {resolutionAttachments.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {resolutionAttachments.map((att) => {
                      const idx = lightboxImages.findIndex((i) => i.url === att.url);
                      return (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() => setLightboxIdx(idx)}
                          className="overflow-hidden rounded-[10px] border border-[#E5E5EA] cursor-pointer"
                        >
                          <img
                            src={att.url}
                            alt={att.file_name}
                            className="h-24 w-full object-cover"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Developer Triage Panel */}
          {showDevPanel && (
            <Card className="p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F2F2F7] pb-3">
                <div className="flex items-center gap-2">
                  <Wrench className="h-4 w-4 text-[#007AFF]" />
                  <h3 className="text-[15px] font-semibold text-[#1D1D1F]">
                    Developer Controls · จัดการงาน
                  </h3>
                </div>
                {idea.status !== "testing" && idea.status !== "completed" && (
                  <Button
                    size="sm"
                    loading={savingStatus}
                    onClick={() =>
                      void handleSaveStatus(
                        "testing",
                        statusNote.trim() || "แก้ไขเสร็จแล้ว ส่งกลับให้ผู้แจ้งรีเช็ค",
                      )
                    }
                    className="bg-[#AF52DE] hover:bg-[#993FD0]"
                  >
                    <Send className="h-3.5 w-3.5" /> แก้เสร็จแล้ว · ส่งกลับรีเช็ค
                  </Button>
                )}
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-semibold">เปลี่ยนสถานะ</label>
                <AppleSelect
                  fullWidth
                  size="md"
                  value={status}
                  onChange={(v) => setStatus(v as IdeaStatus)}
                  options={Object.entries(IDEA_STATUS_META).map(([slug, meta]) => ({
                    value: slug,
                    label: `${meta.label} — ${meta.thaiLabel}`,
                    description:
                      isDevNonCreator && slug === "completed"
                        ? "ให้ผู้แจ้งกดปิดหลังรีเช็ค"
                        : undefined,
                    dotColor: meta.dotColor,
                    disabled: isDevNonCreator && slug === "completed",
                  }))}
                />
                <input
                  type="text"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="หมายเหตุการเปลี่ยนสถานะ (ไม่บังคับ)"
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

              <div className="space-y-2.5 border-t border-[#F2F2F7] pt-4">
                <label className="flex items-center gap-1.5 text-xs font-semibold">
                  <UserCheck className="h-3.5 w-3.5 text-[#007AFF]" />
                  มอบหมายผู้รับผิดชอบ
                </label>
                <div className="flex flex-wrap gap-2">
                  {members.map((m) => {
                    const active = selectedAssignees.includes(m.id);
                    const roleText =
                      m.role === "super_admin"
                        ? "Super Admin"
                        : m.role === "developer"
                          ? "Dev"
                          : "Admin";
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          setSelectedAssignees((prev) =>
                            prev.includes(m.id)
                              ? prev.filter((x) => x !== m.id)
                              : [...prev, m.id],
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                          active
                            ? "border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF]"
                            : "border-[#E5E5EA] bg-[#F5F5F7]/70 text-[#1D1D1F]"
                        }`}
                      >
                        {active && <Check className="h-3 w-3" />}
                        <span>{m.display_name}</span>
                        <span className="text-[10px] opacity-70">({roleText})</span>
                      </button>
                    );
                  })}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  loading={savingAssign}
                  onClick={() => void handleSaveAssign()}
                >
                  บันทึกผู้รับผิดชอบ
                </Button>
              </div>

              <div className="space-y-2.5 border-t border-[#F2F2F7] pt-4">
                <label className="block text-xs font-semibold">
                  รายละเอียดการแก้ไข & ภาพผลลัพธ์หลังแก้ไข
                </label>
                <textarea
                  rows={3}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="สรุปสิ่งที่แก้ไข แพตช์ หรือวิธีทดสอบ..."
                  className="apple-input w-full p-3 text-sm"
                />
                <ImageDropzone
                  userId={user.id}
                  folder="resolutions"
                  maxFiles={6}
                  compact
                  items={resUploads}
                  onChange={setResUploads}
                />
                {idea.status !== "testing" && idea.status !== "completed" && (
                  <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={submitRecheck}
                      onChange={(e) => setSubmitRecheck(e.target.checked)}
                      className="h-4 w-4 accent-[#AF52DE]"
                    />
                    ส่งกลับให้ผู้แจ้งรีเช็คอัตโนมัติหลังบันทึก
                  </label>
                )}
                <Button
                  size="sm"
                  loading={savingRes}
                  onClick={() => void handleSaveResolution()}
                >
                  <Save className="h-3.5 w-3.5" />
                  {submitRecheck &&
                  idea.status !== "testing" &&
                  idea.status !== "completed"
                    ? "บันทึกและส่งกลับรีเช็ค"
                    : "บันทึกผลลัพธ์การแก้ไข"}
                </Button>
              </div>
            </Card>
          )}

          {/* Status History */}
          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#1D1D1F]">
              ประวัติการเปลี่ยนสถานะ
            </h3>
            <div className="space-y-2.5">
              {idea.status_history.map((h) => {
                const hImages = historyAttachmentsMap.get(h.id) ?? [];
                return (
                  <div
                    key={h.id}
                    className="rounded-xl border border-[#F2F2F7] bg-[#F5F5F7]/50 px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1D1D1F]">
                        {formatAuthorName(h.actor)} →{" "}
                        <span className="text-[#007AFF]">
                          {IDEA_STATUS_META[h.to_status]?.thaiLabel}
                        </span>
                      </span>
                      <span className="text-[11px] text-[#86868B]">
                        {formatRelativeTimeTh(h.created_at)}
                      </span>
                    </div>
                    {h.note && <p className="mt-1 text-[#6E6E73]">{h.note}</p>}
                    {hImages.length > 0 && (
                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {hImages.map((img, i) => (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() =>
                              setCustomLightbox({
                                images: hImages.map((x) => ({
                                  url: x.url,
                                  fileName: x.file_name,
                                })),
                                index: i,
                              })
                            }
                            className="group relative overflow-hidden rounded-[10px] border border-black/[0.08] bg-white cursor-pointer"
                          >
                            <img
                              src={img.url}
                              alt={img.file_name}
                              loading="lazy"
                              className="h-24 w-full object-cover transition-transform duration-150 group-hover:scale-[1.03]"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>

        {/* Right Column: Real-Time Chat */}
        <div className="xl:col-span-5">
          <Card className="sticky top-6 flex h-[calc(100vh-140px)] min-h-[540px] flex-col overflow-hidden">
            <div className="border-b border-[#E5E5EA] px-5 py-3.5">
              <h3 className="text-sm font-semibold text-[#1D1D1F]">
                ห้องสนทนา ({messages.length})
              </h3>
              <p className="text-[11px] text-[#86868B]">
                Real-time Chat สำหรับคุยรายละเอียดและส่งภาพประกอบ
              </p>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-[#F5F5F7]/40 p-4">
              {messages.map((m) => {
                const mine = m.sender_id === user.id;
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${mine ? "items-end" : "items-start"}`}
                  >
                    <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[#86868B]">
                      <span className="font-medium text-[#1D1D1F]">
                        {formatAuthorName(m.sender)}
                      </span>
                      <span>{formatRelativeTimeTh(m.created_at)}</span>
                      {(mine || user.role === "super_admin") && !m.deleted_at && (
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteIdeaMessage(m.id);
                            setMessages(await fetchIdeaMessages(idea.id));
                          }}
                          className="text-[#86868B] hover:text-[#FF3B30] cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <div
                      className={`max-w-[85%] rounded-[16px] px-3.5 py-2.5 text-sm ${
                        m.deleted_at
                          ? "border border-[#E5E5EA] bg-white/70 italic text-[#86868B]"
                          : mine
                            ? "bg-[#007AFF] text-white"
                            : "border border-[#E5E5EA] bg-white text-[#1D1D1F]"
                      }`}
                    >
                      {m.deleted_at ? (
                        "ข้อความถูกลบ"
                      ) : (
                        <>
                          {m.content && (
                            <p className="whitespace-pre-wrap break-words">
                              {m.content}
                            </p>
                          )}
                          {m.attachments.length > 0 && (
                            <div className="mt-2 grid grid-cols-2 gap-1.5">
                              {m.attachments.map((a) => (
                                <img
                                  key={a.id}
                                  src={a.url}
                                  alt={a.file_name}
                                  className="max-h-40 rounded-lg object-cover cursor-pointer"
                                  onClick={() => window.open(a.url, "_blank")}
                                />
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>

            {showChatUpload && (
              <div className="border-t border-[#E5E5EA] bg-[#F5F5F7]/70 p-3">
                <ImageDropzone
                  userId={user.id}
                  folder="messages"
                  maxFiles={5}
                  compact
                  items={chatUploads}
                  onChange={setChatUploads}
                />
              </div>
            )}

            <form
              onSubmit={handleSendChat}
              className="flex items-center gap-2 border-t border-[#E5E5EA] bg-white p-3"
            >
              <button
                type="button"
                onClick={() => setShowChatUpload((p) => !p)}
                className="rounded-xl p-2 text-[#6E6E73] hover:bg-[#F5F5F7] cursor-pointer"
                title="แนบรูปภาพ"
              >
                <ImagePlus className="h-4.5 w-4.5" />
              </button>
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder="พิมพ์ข้อความ..."
                className="apple-input h-10 flex-1 px-3.5 text-sm"
              />
              <Button type="submit" size="md" loading={sendingChat}>
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </Card>
        </div>
      </div>

      <ImageLightbox
        images={customLightbox ? customLightbox.images : lightboxImages}
        index={customLightbox ? customLightbox.index : lightboxIdx}
        onClose={() => {
          setCustomLightbox(null);
          setLightboxIdx(null);
        }}
      />
    </div>
  );
}
