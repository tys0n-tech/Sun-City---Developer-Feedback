"use client";

import React from "react";

const EMOJI_GROUPS = [
  "👍", "👏", "🔥", "🎉", "✅", "❌", "⚠️", "🐛",
  "💡", "🚀", "🛠️", "⚡", "🚗", "💰", "🛡️", "🎮",
  "😀", "😅", "😂", "🤔", "🙏", "👌", "👀", "❤️",
];

export function EmojiPopover({
  open,
  onSelect,
  onClose,
}: {
  open: boolean;
  onSelect: (emoji: string) => void;
  onClose: () => void;
}) {
  if (!open) return null;

  return (
    <div className="absolute bottom-14 left-2 z-30 w-64 rounded-[16px] border border-[#E5E5EA] bg-white p-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
      <div className="mb-1.5 flex items-center justify-between px-1">
        <span className="text-[11px] font-semibold text-[#86868B]">อิโมจิ</span>
        <button
          type="button"
          onClick={onClose}
          className="text-[11px] text-[#007AFF] hover:underline cursor-pointer"
        >
          ปิด
        </button>
      </div>
      <div className="grid grid-cols-8 gap-1">
        {EMOJI_GROUPS.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              onSelect(emoji);
              onClose();
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-base hover:bg-[#F5F5F7] transition-colors cursor-pointer"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
