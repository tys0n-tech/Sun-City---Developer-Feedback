import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SelectOption {
  value: string;
  label: string;
  description?: string;
  dotColor?: string;
  disabled?: boolean;
}

export function AppleSelect({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = "เลือก...",
  size = "md",
  fullWidth = false,
  disabled = false,
  className,
  menuMinWidth = 200,
}: {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
  disabled?: boolean;
  className?: string;
  menuMinWidth?: number;
}) {
  const reactId = useId();
  const listboxId = `${id || reactId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value],
  );

  const sizeClass = {
    sm: "h-9 px-3 text-xs",
    md: "h-10 px-3.5 text-sm",
    lg: "h-11 px-3.5 text-sm",
  }[size];

  useEffect(() => {
    if (!open || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const estimatedH = Math.min(296, options.length * 40 + 16);
    const spaceBelow = viewportH - rect.bottom - 12;
    const openUpward = spaceBelow < estimatedH && rect.top > spaceBelow;
    const width = Math.max(rect.width, menuMinWidth);
    const left = Math.max(8, Math.min(rect.left, viewportW - width - 8));

    setMenuStyle(
      openUpward
        ? {
            position: "fixed",
            left,
            bottom: viewportH - rect.top + 6,
            minWidth: width,
            maxWidth: Math.min(360, viewportW - 16),
            zIndex: 90,
          }
        : {
            position: "fixed",
            left,
            top: rect.bottom + 6,
            minWidth: width,
            maxWidth: Math.min(360, viewportW - 16),
            zIndex: 90,
          },
    );

    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setHighlightedIndex(idx >= 0 ? idx : 0);

    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, options, value, menuMinWidth]);

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listboxId}
        disabled={disabled}
        onClick={() => !disabled && setOpen((p) => !p)}
        className={cn(
          "inline-flex items-center justify-between gap-2 rounded-[12px] border bg-white text-left font-medium text-[#1D1D1F] transition-all duration-150 outline-none select-none",
          open
            ? "border-[#007AFF] ring-[3.5px] ring-[#007AFF]/14"
            : "border-[#D2D2D7] hover:border-[#B8B8BF]",
          disabled ? "cursor-not-allowed bg-[#F5F5F7] opacity-60" : "cursor-pointer",
          sizeClass,
          fullWidth ? "w-full" : "w-auto",
          className,
        )}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {selectedOption?.dotColor && (
            <span
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ backgroundColor: selectedOption.dotColor }}
            />
          )}
          <span className={cn("truncate", !selectedOption && "text-[#86868B]")}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-[#86868B] transition-transform duration-150",
            open && "rotate-180 text-[#007AFF]",
          )}
        />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={menuStyle}
            className="max-h-[296px] overflow-y-auto rounded-[16px] border border-[#E5E5EA] bg-white/95 p-1.5 backdrop-blur-xl shadow-[0_14px_38px_rgba(0,0,0,0.12)]"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  disabled={opt.disabled}
                  onMouseEnter={() => !opt.disabled && setHighlightedIndex(idx)}
                  onClick={() => {
                    if (opt.disabled) return;
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn(
                    "flex w-full items-center justify-between gap-2.5 rounded-[10px] px-3 py-2 text-left transition-colors",
                    opt.disabled
                      ? "cursor-not-allowed opacity-45 text-[#86868B]"
                      : "cursor-pointer",
                    isSelected
                      ? "bg-[#007AFF]/10 text-[#007AFF]"
                      : idx === highlightedIndex && !opt.disabled
                        ? "bg-[#F5F5F7] text-[#1D1D1F]"
                        : "text-[#1D1D1F]",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {opt.dotColor && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: opt.dotColor }}
                      />
                    )}
                    <span className="min-w-0">
                      <span
                        className={cn(
                          "block truncate text-[13px]",
                          isSelected ? "font-semibold" : "font-medium",
                        )}
                      >
                        {opt.label}
                      </span>
                      {opt.description && (
                        <span
                          className={cn(
                            "block truncate text-[11px]",
                            isSelected ? "text-[#007AFF]/75" : "text-[#86868B]",
                          )}
                        >
                          {opt.description}
                        </span>
                      )}
                    </span>
                  </span>
                  {isSelected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#007AFF]" />
                  )}
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
