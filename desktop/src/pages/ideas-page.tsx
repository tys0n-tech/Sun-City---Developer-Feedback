import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  LayoutGrid,
  Lightbulb,
  List,
  MessageCircle,
  Paperclip,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useApp } from "@/context/app-context";
import {
  fetchCategories,
  fetchIdeaDetail,
  fetchIdeas,
  fetchUserDirectory,
} from "@/lib/api";
import { fetchWithSWR, getCached } from "@/lib/cache";
import {
  Button,
  Card,
  CategoryPill,
  EmptyState,
  PriorityBadge,
  Skeleton,
  StatusBadge,
  UserAvatar,
} from "@/components/ui";
import { AppleSelect } from "@/components/select";
import { formatAuthorName, formatRelativeTimeTh } from "@/lib/format";
import {
  IDEA_PRIORITY_META,
  IDEA_STATUS_META,
  type CategoryRow,
  type IdeaSummary,
  type UserStub,
} from "@/lib/types";

export function IdeasPage({
  defaultScope = "all",
}: {
  defaultScope?: "all" | "mine";
}) {
  const { user, onlineUserIds } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [scope, setScope] = useState<"all" | "mine" | "assigned">(defaultScope);
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [categoryId, setCategoryId] = useState(searchParams.get("categoryId") || "");
  const [status, setStatus] = useState(searchParams.get("status") || "");
  const [priority, setPriority] = useState(searchParams.get("priority") || "");
  const [developerId, setDeveloperId] = useState(searchParams.get("developerId") || "");
  const [unread, setUnread] = useState(searchParams.get("unread") === "1");
  const [sort, setSort] = useState<"latest" | "oldest" | "priority">("latest");
  const [viewMode, setViewMode] = useState<"card" | "list">("card");

  const allIdeasKey = user ? `ideas:all:${user.id}` : "";
  const [categories, setCategories] = useState<CategoryRow[]>(
    () => getCached<CategoryRow[]>("categories") ?? [],
  );
  const [members, setMembers] = useState<UserStub[]>(
    () => getCached<UserStub[]>("directory") ?? [],
  );
  const [rawIdeas, setRawIdeas] = useState<IdeaSummary[]>(
    () => (allIdeasKey ? getCached<IdeaSummary[]>(allIdeasKey) ?? [] : []),
  );
  const [unreadIdeas, setUnreadIdeas] = useState<IdeaSummary[] | null>(null);
  const [loading, setLoading] = useState(
    () => (allIdeasKey ? !getCached(allIdeasKey) : true),
  );

  useEffect(() => {
    setScope(defaultScope);
  }, [defaultScope]);

  useEffect(() => {
    if (defaultScope !== "all") return;
    setStatus(searchParams.get("status") || "");
    setUnread(searchParams.get("unread") === "1");
  }, [searchParams, defaultScope]);

  useEffect(() => {
    void Promise.all([
      fetchWithSWR("categories", () => fetchCategories(), 60_000),
      fetchWithSWR("directory", () => fetchUserDirectory(), 60_000),
    ])
      .then(([cats, dir]) => {
        setCategories(cats);
        setMembers(dir);
      })
      .catch(() => {});
  }, []);

  const loadBaseIdeas = useCallback(async () => {
    if (!user) return;
    const key = `ideas:all:${user.id}`;
    if (!getCached(key)) setLoading(true);
    try {
      const list = await fetchWithSWR(
        key,
        () => fetchIdeas(user, { scope: "all" }),
        15_000,
      );
      setRawIdeas(list);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadBaseIdeas();
  }, [loadBaseIdeas]);

  // Only hit network when unread filter is explicitly toggled on
  useEffect(() => {
    if (!unread || !user) {
      setUnreadIdeas(null);
      return;
    }
    let cancelled = false;
    void fetchIdeas(user, { scope: "all", unread: true })
      .then((list) => {
        if (!cancelled) setUnreadIdeas(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [unread, user]);

  // Ultra-fast <1ms client-side filtering & sorting (zero network round-trips)
  const ideas = useMemo(() => {
    const base = unread && unreadIdeas ? unreadIdeas : rawIdeas;
    let items = base;

    if (scope === "mine" && user) {
      items = items.filter((i) => i.author.id === user.id);
    } else if (scope === "assigned" && user) {
      items = items.filter((i) => i.assignees.some((a) => a.id === user.id));
    }

    if (categoryId) {
      items = items.filter((i) => i.category?.id === categoryId);
    }
    if (priority) {
      items = items.filter((i) => i.priority === priority);
    }
    if (status) {
      const allowed = new Set(
        status
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      );
      items = items.filter((i) => allowed.has(i.status));
    }
    if (developerId) {
      items = items.filter((i) =>
        i.assignees.some((a) => a.id === developerId),
      );
    }
    if (q.trim()) {
      const needle = q.trim().toLowerCase();
      items = items.filter(
        (i) =>
          i.title.toLowerCase().includes(needle) ||
          i.description_text.toLowerCase().includes(needle) ||
          i.idea_code.toLowerCase().includes(needle),
      );
    }

    const sorted = [...items];
    if (sort === "oldest") {
      sorted.sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      );
    } else if (sort === "priority") {
      sorted.sort((a, b) => {
        const diff =
          (IDEA_PRIORITY_META[b.priority]?.weight ?? 0) -
          (IDEA_PRIORITY_META[a.priority]?.weight ?? 0);
        if (diff !== 0) return diff;
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
    }
    return sorted;
  }, [
    rawIdeas,
    unread,
    unreadIdeas,
    scope,
    user,
    categoryId,
    priority,
    status,
    developerId,
    q,
    sort,
  ]);

  const hasFilter = Boolean(
    q || categoryId || status || priority || developerId || unread,
  );

  const clearFilters = () => {
    setQ("");
    setCategoryId("");
    setStatus("");
    setPriority("");
    setDeveloperId("");
    setUnread(false);
    if (searchParams.toString()) setSearchParams({});
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-semibold tracking-[-0.03em] text-[#1D1D1F]">
            {defaultScope === "mine" ? "ข้อเสนอของฉัน" : "ข้อเสนอทั้งหมด"}
          </h1>
          <p className="mt-0.5 text-sm text-[#86868B]">
            ค้นหา กรองตามสถานะ หมวดหมู่ ระดับความสำคัญ และผู้รับผิดชอบ
          </p>
        </div>
        <Link to="/ideas/create">
          <Button>
            <Plus className="h-4 w-4" /> สร้างข้อเสนอใหม่
          </Button>
        </Link>
      </div>

      {defaultScope === "mine" && (
        <div className="inline-flex rounded-[12px] border border-[#E5E5EA] bg-white p-1">
          <button
            type="button"
            onClick={() => setScope("mine")}
            className={`rounded-[9px] px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              scope === "mine"
                ? "bg-[#007AFF] text-white"
                : "text-[#6E6E73] hover:text-[#1D1D1F]"
            }`}
          >
            ที่ฉันส่งไว้
          </button>
          <button
            type="button"
            onClick={() => setScope("assigned")}
            className={`rounded-[9px] px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
              scope === "assigned"
                ? "bg-[#007AFF] text-white"
                : "text-[#6E6E73] hover:text-[#1D1D1F]"
            }`}
          >
            ที่ได้รับมอบหมาย
          </button>
        </div>
      )}

      <Card className="p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ค้นหาตามหัวข้อ รหัสงาน หรือรายละเอียด..."
              className="apple-input h-10 w-full pl-10 pr-9 text-sm"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#86868B] hover:bg-[#F5F5F7] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <AppleSelect
              size="md"
              value={sort}
              onChange={(v) => setSort(v as "latest" | "oldest" | "priority")}
              menuMinWidth={170}
              options={[
                { value: "latest", label: "ล่าสุดก่อน" },
                { value: "oldest", label: "เก่าสุดก่อน" },
                { value: "priority", label: "ความสำคัญสูงสุด" },
              ]}
            />
            <div className="flex rounded-[12px] border border-[#E5E5EA] bg-[#F5F5F7] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("card")}
                className={`rounded-[9px] p-1.5 cursor-pointer ${
                  viewMode === "card"
                    ? "bg-white text-[#1D1D1F] shadow-sm"
                    : "text-[#86868B]"
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                className={`rounded-[9px] p-1.5 cursor-pointer ${
                  viewMode === "list"
                    ? "bg-white text-[#1D1D1F] shadow-sm"
                    : "text-[#86868B]"
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AppleSelect
            size="sm"
            value={categoryId}
            onChange={setCategoryId}
            menuMinWidth={200}
            options={[
              { value: "", label: "ทุกหมวดหมู่" },
              ...categories.map((c) => ({
                value: c.id,
                label: c.name,
                dotColor: c.color,
              })),
            ]}
          />

          <AppleSelect
            size="sm"
            value={status}
            onChange={setStatus}
            menuMinWidth={240}
            options={[
              { value: "", label: "ทุกสถานะ" },
              {
                value: "submitted,under_review",
                label: "Pending Requests",
                description: "รอตรวจสอบทั้งหมด",
                dotColor: "#5856D6",
              },
              {
                value: "approved,in_progress",
                label: "In Progress",
                description: "กำลังดำเนินการทั้งหมด",
                dotColor: "#007AFF",
              },
              ...Object.entries(IDEA_STATUS_META).map(([slug, meta]) => ({
                value: slug,
                label: meta.label,
                description: meta.thaiLabel,
                dotColor: meta.dotColor,
              })),
            ]}
          />

          <AppleSelect
            size="sm"
            value={priority}
            onChange={setPriority}
            menuMinWidth={190}
            options={[
              { value: "", label: "ทุกระดับความสำคัญ" },
              ...Object.entries(IDEA_PRIORITY_META).map(([slug, meta]) => ({
                value: slug,
                label: meta.label,
                description: meta.thaiLabel,
                dotColor: meta.dotColor,
              })),
            ]}
          />

          <AppleSelect
            size="sm"
            value={developerId}
            onChange={setDeveloperId}
            menuMinWidth={220}
            options={[
              { value: "", label: "ผู้รับผิดชอบทั้งหมด" },
              ...members.map((m) => ({
                value: m.id,
                label: m.display_name,
                description: `@${m.username}`,
              })),
            ]}
          />

          {unread && (
            <button
              type="button"
              onClick={() => setUnread(false)}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-[#FF9500]/30 bg-[#FF9500]/10 px-2.5 text-xs font-medium text-[#B25000] cursor-pointer"
            >
              มีข้อความยังไม่อ่าน <X className="h-3.5 w-3.5" />
            </button>
          )}

          {hasFilter && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-9 items-center gap-1 rounded-[10px] px-2.5 text-xs font-medium text-[#007AFF] hover:bg-[#007AFF]/10 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" /> ล้างตัวกรอง
            </button>
          )}
        </div>
      </Card>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-[18px]" />
          ))}
        </div>
      ) : ideas.length === 0 ? (
        <EmptyState
          icon={<Lightbulb className="h-6 w-6" />}
          title="ไม่พบข้อเสนอที่ตรงกับเงื่อนไข"
          description="ลองปรับตัวกรองหรือสร้างข้อเสนอใหม่"
        />
      ) : viewMode === "card" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {ideas.map((idea) => (
            <Link
              key={idea.id}
              to={`/ideas/${idea.id}`}
              onMouseEnter={() => {
                void fetchWithSWR(
                  `idea:${idea.id}`,
                  () => fetchIdeaDetail(idea.id),
                  15_000,
                ).catch(() => {});
              }}
              className="perf-card block h-full"
            >
              <Card interactive className="flex h-full flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#86868B]">
                      {idea.idea_code}
                    </span>
                    <StatusBadge status={idea.status} />
                  </div>
                  <h3 className="mt-2.5 line-clamp-2 text-[15px] font-semibold text-[#1D1D1F]">
                    {idea.title}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs text-[#6E6E73]">
                    {idea.description_text}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {idea.category && (
                      <CategoryPill
                        name={idea.category.name}
                        color={idea.category.color}
                      />
                    )}
                    <PriorityBadge priority={idea.priority} />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-[#F2F2F7] pt-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <UserAvatar
                      name={idea.author.display_name}
                      avatarUrl={idea.author.avatar_url}
                      size="xs"
                      online={onlineUserIds.has(idea.author.id)}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-[#1D1D1F]">
                        {formatAuthorName(idea.author)}
                      </p>
                      <p className="text-[11px] text-[#86868B]">
                        {formatRelativeTimeTh(idea.created_at)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5 text-xs text-[#86868B]">
                    {idea.attachment_count > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Paperclip className="h-3.5 w-3.5" />
                        {idea.attachment_count}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="h-3.5 w-3.5" />
                      {idea.message_count}
                    </span>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <Card className="divide-y divide-[#F2F2F7] overflow-hidden">
          {ideas.map((idea) => (
            <Link
              key={idea.id}
              to={`/ideas/${idea.id}`}
              className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#F5F5F7]/70 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#86868B]">
                    {idea.idea_code}
                  </span>
                  <StatusBadge status={idea.status} />
                  <PriorityBadge priority={idea.priority} />
                  {idea.category && (
                    <CategoryPill
                      name={idea.category.name}
                      color={idea.category.color}
                    />
                  )}
                </div>
                <p className="mt-1 truncate text-sm font-semibold text-[#1D1D1F]">
                  {idea.title}
                </p>
              </div>
              <div className="shrink-0 text-right text-xs text-[#86868B]">
                <p>{formatAuthorName(idea.author)}</p>
                <p className="text-[11px]">{formatRelativeTimeTh(idea.created_at)}</p>
              </div>
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
