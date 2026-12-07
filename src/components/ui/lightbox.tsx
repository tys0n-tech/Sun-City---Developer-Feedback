"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

export interface LightboxImage {
  url: string;
  fileName: string;
}

export function ImageLightbox({
  images,
  initialIndex,
  onClose,
}: {
  images: LightboxImage[];
  initialIndex: number | null;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex ?? 0);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (initialIndex !== null) {
      setIndex(initialIndex);
      setZoomed(false);
    }
  }, [initialIndex]);

  useEffect(() => {
    if (initialIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && images.length > 1) {
        setIndex((i) => (i - 1 + images.length) % images.length);
        setZoomed(false);
      }
      if (e.key === "ArrowRight" && images.length > 1) {
        setIndex((i) => (i + 1) % images.length);
        setZoomed(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [images.length, initialIndex, onClose]);

  const current = initialIndex !== null ? images[index] : null;

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] flex flex-col bg-black/88 backdrop-blur-md"
          onClick={onClose}
        >
          <div
            className="flex items-center justify-between px-5 py-3.5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{current.fileName}</p>
              {images.length > 1 && (
                <p className="text-xs text-white/60">
                  {index + 1} / {images.length}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="rounded-full bg-white/10 p-2 hover:bg-white/20 transition-colors cursor-pointer"
                aria-label="ซูมรูปภาพ"
              >
                {zoomed ? (
                  <ZoomOut className="h-4 w-4" />
                ) : (
                  <ZoomIn className="h-4 w-4" />
                )}
              </button>
              <a
                href={current.url}
                download={current.fileName}
                className="rounded-full bg-white/10 p-2 hover:bg-white/20 transition-colors"
                aria-label="ดาวน์โหลดรูปภาพ"
              >
                <Download className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full bg-white/10 p-2 hover:bg-white/20 transition-colors cursor-pointer"
                aria-label="ปิดหน้าต่างรูปภาพ"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="relative flex flex-1 items-center justify-center overflow-auto p-6">
            {images.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIndex((i) => (i - 1 + images.length) % images.length);
                  setZoomed(false);
                }}
                className="absolute left-4 z-10 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25 cursor-pointer"
                aria-label="รูปก่อนหน้า"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.url}
              alt={current.fileName}
              onClick={(e) => {
                e.stopPropagation();
                setZoomed((z) => !z);
              }}
              className={`rounded-xl transition-transform duration-200 select-none ${
                zoomed
                  ? "max-w-none scale-125 cursor-zoom-out"
                  : "max-h-[82vh] max-w-[90vw] object-contain cursor-zoom-in"
              }`}
            />

            {images.length > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIndex((i) => (i + 1) % images.length);
                  setZoomed(false);
                }}
                className="absolute right-4 z-10 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25 cursor-pointer"
                aria-label="รูปถัดไป"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
