import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, ChevronLeft, ChevronRight, Info, Loader2, X, XCircle } from "lucide-react";
import { getSignedAttachmentUrl } from "@/lib/api";
import { cn } from "@/lib/cn";
import {
  IDEA_PRIORITY_META,
  IDEA_STATUS_META,
  ROLE_META,
  type IdeaPriority,
  type IdeaStatus,
  type RoleSlug,
} from "@/lib/types";

export function Card({
  className,
  interactive = false,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        "apple-surface rounded-[16px] bg-white",
        interactive &&
          "will-change-transform transition-[transform,border-color,box-shadow] duration-150 ease-out hover:-translate-y-[1px] hover:border-[#D4D4D8] hover:shadow-[0_6px_18px_rgba(0,0,0,0.05)]",
        className,
      )}
      {...props}
    />
  );
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  className,
  children,
  disabled,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}) {
  const variants = {
    primary:
      "bg-[#007AFF] text-white hover:bg-[#0066D6] shadow-[0_2px_8px_rgba(0,122,255,0.24)]",
    secondary:
      "bg-white text-[#1D1D1F] border border-[#D2D2D7] hover:bg-[#F5F5F7]",
    danger: "bg-[#FF3B30] text-white hover:bg-[#D70015]",
    ghost: "bg-transparent text-[#1D1D1F] hover:bg-black/[0.05]",
  };
  const sizes = {
    sm: "h-8 px-3 text-xs rounded-[10px]",
    md: "h-10 px-4 text-sm rounded-[12px]",
    lg: "h-11 px-5 text-sm rounded-[14px]",
  };
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 font-medium transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.985]",
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function StatusBadge({
  status,
  showThai = false,
}: {
  status: IdeaStatus;
  showThai?: boolean;
}) {
  const meta = IDEA_STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
        meta.bgClass,
        meta.textClass,
      )}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: meta.dotColor }}
      />
      {showThai ? `${meta.label} · ${meta.thaiLabel}` : meta.thaiLabel}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: IdeaPriority }) {
  const meta = IDEA_PRIORITY_META[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        meta.bgClass,
        meta.textClass,
      )}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: meta.dotColor }}
      />
      {meta.label}
    </span>
  );
}

export function RoleBadge({ role }: { role: RoleSlug }) {
  const meta = ROLE_META[role];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold",
        meta.bgClass,
        meta.textClass,
      )}
    >
      {meta.label}
    </span>
  );
}

export function CategoryPill({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5E5EA] bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[#1D1D1F]">
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: color || "#007AFF" }}
      />
      {name}
    </span>
  );
}

export function UserAvatar({
  name,
  avatarUrl,
  size = "sm",
  online = false,
}: {
  name: string;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  online?: boolean;
}) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(() => {
    if (!avatarUrl) return null;
    return avatarUrl.startsWith("http://") || avatarUrl.startsWith("https://")
      ? avatarUrl
      : null;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!avatarUrl) {
      setResolvedUrl(null);
      return;
    }
    if (avatarUrl.startsWith("http://") || avatarUrl.startsWith("https://")) {
      setResolvedUrl(avatarUrl);
      return;
    }
    let cancelled = false;
    void getSignedAttachmentUrl(avatarUrl)
      .then((url) => {
        if (!cancelled) setResolvedUrl(url || null);
      })
      .catch(() => {
        if (!cancelled) setResolvedUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [avatarUrl]);

  const dims = {
    xs: "h-6 w-6 text-[10px]",
    sm: "h-8 w-8 text-xs",
    md: "h-10 w-10 text-sm",
    lg: "h-14 w-14 text-lg",
  }[size];
  const initial = (name?.trim()?.[0] || "?").toUpperCase();
  const showImg = Boolean(resolvedUrl && !failed);
  return (
    <div className="relative inline-flex shrink-0">
      {showImg ? (
        <img
          src={resolvedUrl!}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={cn(
            "rounded-full object-cover border border-black/[0.08] bg-[#F4F4F5]",
            dims,
          )}
        />
      ) : (
        <div
          className={cn(
            "flex items-center justify-center rounded-full bg-[#007AFF]/12 font-semibold text-[#007AFF] border border-[#007AFF]/20",
            dims,
          )}
        >
          {initial}
        </div>
      )}
      {online && (
        <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#34C759]" />
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div className={cn("animate-pulse rounded-[12px] bg-[#E5E5EA]/70", className)} />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center p-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F5F7] text-[#86868B]">
        {icon}
      </div>
      <p className="text-sm font-semibold text-[#1D1D1F]">{title}</p>
      {description && (
        <p className="mt-1 max-w-sm text-xs text-[#86868B]">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[4px]"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md rounded-[22px] border border-[#E5E5EA] bg-white p-6 shadow-[0_24px_60px_rgba(0,0,0,0.18)]">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#1D1D1F]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-[#86868B] hover:bg-[#F5F5F7] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ImageLightbox({
  images,
  index,
  onClose,
}: {
  images: Array<{ url: string; fileName: string }>;
  index: number | null;
  onClose: () => void;
}) {
  const [activeIdx, setActiveIdx] = useState<number>(index ?? 0);

  useEffect(() => {
    if (index !== null) setActiveIdx(index);
  }, [index]);

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && images.length > 1) {
        setActiveIdx((i) => (i - 1 + images.length) % images.length);
      } else if (e.key === "ArrowRight" && images.length > 1) {
        setActiveIdx((i) => (i + 1) % images.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, images.length, onClose]);

  if (index === null || typeof document === "undefined") return null;
  const img = images[activeIdx] ?? images[index];
  if (!img) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/85 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        title="ปิด (Esc)"
        className="fixed right-5 top-5 z-10 rounded-full bg-white/15 p-2 text-white transition-colors hover:bg-white/25 cursor-pointer"
      >
        <X className="h-5 w-5" />
      </button>

      {images.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveIdx((i) => (i - 1 + images.length) % images.length);
            }}
            className="fixed left-5 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/15 p-2.5 text-white transition-colors hover:bg-white/25 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setActiveIdx((i) => (i + 1) % images.length);
            }}
            className="fixed right-5 top-1/2 z-10 -translate-y-1/2 rounded-full bg-white/15 p-2.5 text-white transition-colors hover:bg-white/25 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      <div
        className="flex max-h-[90vh] max-w-[92vw] flex-col items-center gap-2.5"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={img.url}
          alt={img.fileName}
          className="max-h-[84vh] max-w-[92vw] h-auto w-auto rounded-[12px] object-contain shadow-2xl"
        />
        <div className="rounded-full bg-black/55 px-3 py-1 text-[11px] font-medium text-white/90">
          {img.fileName}
          {images.length > 1 ? ` · ${activeIdx + 1} / ${images.length}` : ""}
        </div>
      </div>
    </div>,
    document.body,
  );
}

interface ToastItem {
  id: string;
  variant: "success" | "error" | "info";
  title: string;
  description?: string;
}

const ToastContext = createContext<{
  pushToast: (t: Omit<ToastItem, "id">) => void;
}>({ pushToast: () => {} });

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((t: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setToasts((prev) => [...prev.slice(-3), { ...t, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div className="fixed bottom-4 right-4 z-[95] flex w-[340px] max-w-[calc(100vw-2rem)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="flex items-start gap-2.5 rounded-[16px] border border-[#E5E5EA] bg-white/95 p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.12)] backdrop-blur-xl"
          >
            {t.variant === "success" && (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#34C759]" />
            )}
            {t.variant === "error" && (
              <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF3B30]" />
            )}
            {t.variant === "info" && (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#007AFF]" />
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#1D1D1F]">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-[11px] text-[#6E6E73]">
                  {t.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((x) => x.id !== t.id))
              }
              className="rounded-full p-0.5 text-[#86868B] hover:bg-[#F5F5F7] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
