import React from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { Bold, Code, Heading2, Italic, List, ListOrdered, Quote } from "lucide-react";

export function RichTextEditor({
  value,
  onChange,
  placeholder = "อธิบายรายละเอียด ขั้นตอนการเกิดบั๊ก หรือสิ่งที่ต้องการให้พัฒนา...",
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
}) {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    onUpdate: ({ editor: ed }) => onChange(ed.getHTML()),
    editorProps: {
      attributes: {
        class: "prose-apple min-h-[150px] px-4 py-3 focus:outline-none text-sm",
      },
    },
  });

  if (!editor) return null;

  const btn = (
    active: boolean,
    onClick: () => void,
    icon: React.ReactNode,
    title: string,
  ) => (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
        active
          ? "bg-[#007AFF]/12 text-[#007AFF]"
          : "text-[#6E6E73] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]"
      }`}
    >
      {icon}
    </button>
  );

  return (
    <div className="overflow-hidden rounded-[14px] border border-[#D2D2D7] bg-white focus-within:border-[#007AFF] focus-within:ring-[3.5px] focus-within:ring-[#007AFF]/14">
      <div className="flex flex-wrap items-center gap-1 border-b border-[#E5E5EA] bg-[#F5F5F7]/60 px-2.5 py-1.5">
        {btn(editor.isActive("bold"), () => editor.chain().focus().toggleBold().run(), <Bold className="h-4 w-4" />, "ตัวหนา")}
        {btn(editor.isActive("italic"), () => editor.chain().focus().toggleItalic().run(), <Italic className="h-4 w-4" />, "ตัวเอียง")}
        {btn(editor.isActive("heading", { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), <Heading2 className="h-4 w-4" />, "หัวข้อ")}
        {btn(editor.isActive("bulletList"), () => editor.chain().focus().toggleBulletList().run(), <List className="h-4 w-4" />, "รายการ")}
        {btn(editor.isActive("orderedList"), () => editor.chain().focus().toggleOrderedList().run(), <ListOrdered className="h-4 w-4" />, "ลำดับเลข")}
        {btn(editor.isActive("blockquote"), () => editor.chain().focus().toggleBlockquote().run(), <Quote className="h-4 w-4" />, "อ้างอิง")}
        {btn(editor.isActive("codeBlock"), () => editor.chain().focus().toggleCodeBlock().run(), <Code className="h-4 w-4" />, "โค้ด")}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
