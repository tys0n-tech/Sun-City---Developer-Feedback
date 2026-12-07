"use client";

import React from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Code,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/cn";

export function RichTextEditor({
  value,
  onChange,
  placeholder = "อธิบายรายละเอียดไอเดีย ขั้นตอนที่พบปัญหา หรือสิ่งที่ต้องการให้ทีม Developer พัฒนา...",
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
      }),
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          rel: "noopener noreferrer",
          target: "_blank",
        },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    onUpdate: ({ editor: ed }) => {
      onChange(ed.getHTML());
    },
    editorProps: {
      attributes: {
        class:
          "prose-apple min-h-[200px] px-4 py-3.5 focus:outline-none text-sm",
      },
    },
  });

  const setLink = () => {
    if (!editor) return;
    const previousUrl = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("ใส่ลิงก์ (https://...)", previousUrl || "https://");
    if (url === null) return;
    if (url.trim() === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    if (!/^https?:\/\//i.test(url.trim())) return;
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({ href: url.trim() })
      .run();
  };

  if (!editor) {
    return (
      <div className="min-h-[248px] rounded-[14px] border border-[#D2D2D7] bg-white animate-pulse" />
    );
  }

  const tools = [
    {
      label: "ตัวหนา",
      icon: Bold,
      active: editor.isActive("bold"),
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "ตัวเอียง",
      icon: Italic,
      active: editor.isActive("italic"),
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "ขีดฆ่า",
      icon: Strikethrough,
      active: editor.isActive("strike"),
      run: () => editor.chain().focus().toggleStrike().run(),
    },
    {
      label: "หัวข้อย่อย",
      icon: Heading2,
      active: editor.isActive("heading", { level: 2 }),
      run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "รายการแบบจุด",
      icon: List,
      active: editor.isActive("bulletList"),
      run: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "รายการแบบตัวเลข",
      icon: ListOrdered,
      active: editor.isActive("orderedList"),
      run: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "อ้างอิง",
      icon: Quote,
      active: editor.isActive("blockquote"),
      run: () => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      label: "โค้ด",
      icon: Code,
      active: editor.isActive("codeBlock"),
      run: () => editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      label: "แนบลิงก์",
      icon: Link2,
      active: editor.isActive("link"),
      run: setLink,
    },
  ];

  return (
    <div className="overflow-hidden rounded-[14px] border border-[#D2D2D7] bg-white focus-within:border-[#007AFF] focus-within:ring-4 focus-within:ring-[#007AFF]/12 transition-all">
      <div className="flex flex-wrap items-center gap-0.5 border-b border-[#E5E5EA] bg-[#F5F5F7]/70 px-2.5 py-2">
        {tools.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.label}
              type="button"
              onClick={t.run}
              title={t.label}
              className={cn(
                "rounded-lg p-1.5 transition-colors cursor-pointer",
                t.active
                  ? "bg-[#007AFF]/12 text-[#007AFF]"
                  : "text-[#6E6E73] hover:bg-black/5 hover:text-[#1D1D1F]",
              )}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
        <div className="mx-1 h-4 w-px bg-[#D2D2D7]" />
        <button
          type="button"
          onClick={() => editor.chain().focus().undo().run()}
          disabled={!editor.can().undo()}
          title="ย้อนกลับ"
          className="rounded-lg p-1.5 text-[#6E6E73] hover:bg-black/5 disabled:opacity-35 cursor-pointer"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().redo().run()}
          disabled={!editor.can().redo()}
          title="ทำซ้ำ"
          className="rounded-lg p-1.5 text-[#6E6E73] hover:bg-black/5 disabled:opacity-35 cursor-pointer"
        >
          <Redo2 className="h-4 w-4" />
        </button>
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
