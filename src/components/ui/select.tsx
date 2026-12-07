"use client";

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

export interface AppleSelectProps {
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
}

const SIZE_CLASSES: Record<"sm" | "md" | "lg", string> = {
  sm: "h-9 px-3 text-xs",
  md: "h-10 px-3.5 text-sm",
  lg: "h-11 px-3.5 text-sm",
};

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
}: AppleSelectProps) {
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

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const estimatedH = Math.min(296, options.length * 40 + 16);
    const spaceBelow = viewportH - rect.bottom - 12;
    const openUpward = spaceBelow < estimatedH && rect.top > spaceBelow;
    const width = Math.max(rect.width, menuMinWidth);
    const left = Math.max(
      8,
      Math.min(rect.left, viewportW - width - 8),
    );

    if (openUpward) {
      setMenuStyle({
        position: "fixed",
        left,
        bottom: viewportH - rect.top + 6,
        minWidth: width,
        maxWidth: Math.min(360, viewportW - 16),
        zIndex: 90,
      });
    } else {
      setMenuStyle({
        position: "fixed",
        left,
        top: rect.bottom + 6,
        minWidth: width,
        maxWidth: Math.min(360, viewportW - 16),
        zIndex: 90,
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const idx = options.findIndex((o) => o.value === value && !o.disabled);
    setHighlightedIndex(idx >= 0 ? idx : 0);

    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((prev) => {
          for (let step = 1; step <= options.length; step++) {
            const next = (prev + step) % options.length;
            if (!options[next]?.disabled) return next;
          }
          return prev;
        });
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((prev) => {
          for (let step = 1; step <= options.length; step++) {
            const next = (prev - step + options.length) % options.length;
            if (!options[next]?.disabled) return next;
          }
          return prev;
        });
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setHighlightedIndex((curr) => {
          const opt = options[curr];
          if (opt && !opt.disabled) {
            onChange(opt.value);
            setOpen(false);
            triggerRef.current?.focus();
          }
          return curr;
        });
      }
    };

    const onScrollOrResize = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, options, value]);

  const handleSelect = (opt: SelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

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
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={cn(
          "inline-flex items-center justify-between gap-2 rounded-[12px] border bg-white text-left font-medium text-[#1D1D1F] transition-all duration-150 outline-none select-none",
          open
            ? "border-[#007AFF] ring-[3.5px] ring-[#007AFF]/14"
            : "border-[#D2D2D7] hover:border-[#B8B8BF] focus-visible:border-[#007AFF] focus-visible:ring-[3.5px] focus-visible:ring-[#007AFF]/14",
          disabled
            ? "cursor-not-allowed bg-[#F5F5F7] text-[#86868B] opacity-70"
            : "cursor-pointer",
          SIZE_CLASSES[size],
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
          <span
            className={cn(
              "truncate",
              !selectedOption && "text-[#86868B] font-normal",
            )}
          >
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
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            style={menuStyle}
            className="max-h-[296px] overflow-y-auto rounded-[16px] border border-[#E5E5EA]/90 bg-white/95 p-1.5 backdrop-blur-xl shadow-[0_14px_38px_rgba(0,0,0,0.12),0_2px_8px_rgba(0,0,0,0.05)] animate-in fade-in zoom-in-95 duration-100"
          >
            {options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightedIndex;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onMouseEnter={() => {
                    if (!opt.disabled) setHighlightedIndex(idx);
                  }}
                  onClick={() => handleSelect(opt)}
                  className={cn(
                    "flex w-full items-center justify-between gap-2.5 rounded-[10px] px-3 py-2 text-left transition-colors duration-100",
                    opt.disabled
                      ? "cursor-not-allowed opacity-45 text-[#86868B]"
                      : "cursor-pointer",
                    isSelected
                      ? "bg-[#007AFF]/10 text-[#007AFF]"
                      : isHighlighted && !opt.disabled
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
                            isSelected
                              ? "text-[#007AFF]/75"
                              : "text-[#86868B]",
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
