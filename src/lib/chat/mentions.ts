const MENTION_REGEX = /(?:^|[\s([{"'.,!?])@([a-zA-Z0-9_]{3,32})\b/g;

export function extractMentionUsernames(content: string): string[] {
  if (!content) return [];
  const seen = new Set<string>();
  const matches = content.matchAll(MENTION_REGEX);
  for (const match of matches) {
    const username = match[1]?.toLowerCase();
    if (username) {
      seen.add(username);
    }
  }
  return Array.from(seen);
}
