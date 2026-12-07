const ALLOWED_PREVIEW_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "code",
  "pre",
  "blockquote",
  "ul",
  "ol",
  "li",
  "h2",
  "h3",
  "a",
  "span",
]);

/**
 * Lightweight browser-safe HTML allowlist sanitizer for client-side Preview modal.
 * Strips dangerous elements (script/style/iframe/img/svg/object), event handlers,
 * and non-http(s) links before rendering.
 */
export function sanitizePreviewHtml(rawHtml: string): string {
  if (!rawHtml) return "";

  // Remove entire script/style/iframe/object/embed/svg blocks first
  const withoutDangerousBlocks = rawHtml.replace(
    /<(script|style|iframe|object|embed|svg|math|form|textarea)[^>]*>[\s\S]*?<\/\1>/gi,
    "",
  );

  // Filter every remaining HTML tag against the strict allowlist
  return withoutDangerousBlocks.replace(
    /<\/?([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g,
    (full, rawTag: string, rawAttrs: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_PREVIEW_TAGS.has(tag)) return "";
      if (full.startsWith("</")) return `</${tag}>`;
      if (tag === "br") return "<br />";

      if (tag === "a") {
        const hrefMatch =
          /href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/i.exec(rawAttrs);
        const href = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "").trim();
        if (!/^https?:\/\//i.test(href)) {
          return "<span>";
        }
        const escapedHref = href.replace(/"/g, "&quot;");
        return `<a href="${escapedHref}" target="_blank" rel="noopener noreferrer">`;
      }

      return `<${tag}>`;
    },
  );
}
