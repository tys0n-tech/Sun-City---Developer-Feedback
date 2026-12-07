"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, Bell, CheckCircle2, Info, X } from "lucide-react";

export type ToastVariant = "success" | "error" | "info" | "notification";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  href?: string;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue>({
  pushToast: () => {},
});

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, "id">) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : String(Date.now() + Math.random());
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => dismiss(id), 4600);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-4 z-[70] flex w-full max-w-sm flex-col gap-2.5"
      >
        <AnimatePresence>
          {toasts.map((t) => {
            const Icon = {
              success: CheckCircle2,
              error: AlertCircle,
              info: Info,
              notification: Bell,
            }[t.variant];

            const iconColor = {
              success: "text-[#34C759]",
              error: "text-[#FF3B30]",
              info: "text-[#007AFF]",
              notification: "text-[#007AFF]",
            }[t.variant];

            return (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: -12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="pointer-events-auto apple-glass flex items-start gap-3 rounded-[16px] border border-[#E5E5EA] px-4 py-3.5 shadow-[0_12px_36px_rgba(0,0,0,0.1)]"
              >
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconColor}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#1D1D1F]">
                    {t.title}
                  </p>
                  {t.description && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-[#6E6E73]">
                      {t.description}
                    </p>
                  )}
                  {t.href && (
                    <a
                      href={t.href}
                      className="mt-1 inline-block text-xs font-medium text-[#007AFF] hover:underline"
                    >
                      เปิดดูรายละเอียด →
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  className="rounded-full p-1 text-[#86868B] hover:bg-black/5 hover:text-[#1D1D1F] cursor-pointer"
                  aria-label="ปิดการแจ้งเตือน"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
