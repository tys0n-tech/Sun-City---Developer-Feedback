import type { ChatMessageDTO } from "@/types/domain";

export type MessageDeliveryState = "sending" | "sent" | "failed";

export interface ClientChatMessage extends ChatMessageDTO {
  deliveryState: MessageDeliveryState;
  errorText?: string;
  retryUploadSessionIds?: string[];
}

export function shouldMarkMessageRead(
  lastMessageId: string | null | undefined,
  lastMarkedId: string | null,
  visibilityState: string,
): boolean {
  if (!lastMessageId || lastMessageId.startsWith("temp-")) return false;
  if (visibilityState !== "visible") return false;
  return lastMessageId !== lastMarkedId;
}

export function reconcileMessages(
  current: ClientChatMessage[],
  incoming: ClientChatMessage[],
): ClientChatMessage[] {
  const byClientKey = new Map<string, ClientChatMessage>();
  const byId = new Map<string, string>();

  const upsert = (msg: ClientChatMessage, preferIncoming: boolean) => {
    const clientKey = `${msg.sender_id}:${msg.client_message_id}`;
    const existingKeyById = byId.get(msg.id);
    const targetKey = existingKeyById ?? clientKey;
    const prev = byClientKey.get(targetKey);

    if (!prev) {
      byClientKey.set(targetKey, msg);
      if (!msg.id.startsWith("temp-")) {
        byId.set(msg.id, targetKey);
      }
      return;
    }

    // Prefer canonical DB record over temp optimistic record
    const prevIsTemp = prev.id.startsWith("temp-");
    const nextIsTemp = msg.id.startsWith("temp-");

    let merged: ClientChatMessage;
    if (prevIsTemp && !nextIsTemp) {
      merged = {
        ...msg,
        deliveryState: "sent",
        errorText: undefined,
      };
    } else if (!prevIsTemp && nextIsTemp) {
      merged = prev;
    } else if (preferIncoming) {
      merged = {
        ...prev,
        ...msg,
        // Preserve already-hydrated attachments if incoming partial event had none and message wasn't deleted
        attachments:
          msg.deleted_at
            ? []
            : msg.attachments.length > 0
              ? msg.attachments
              : prev.attachments,
      };
    } else {
      merged = prev;
    }

    byClientKey.set(targetKey, merged);
    if (!merged.id.startsWith("temp-")) {
      byId.set(merged.id, targetKey);
    }
  };

  for (const m of current) {
    upsert(m, false);
  }
  for (const m of incoming) {
    upsert(m, true);
  }

  return Array.from(byClientKey.values()).sort((a, b) => {
    const diff =
      new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });
}
