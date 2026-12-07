import { describe, expect, it } from "vitest";
import {
  reconcileMessages,
  type ClientChatMessage,
} from "@/lib/chat/reconcile";

function makeMsg(overrides: Partial<ClientChatMessage>): ClientChatMessage {
  return {
    id: overrides.id ?? "msg-1",
    idea_id: "idea-1",
    sender_id: "u1",
    client_message_id: overrides.client_message_id ?? "cid-1",
    content: overrides.content ?? "Hello",
    mentioned_user_ids: [],
    edited_at: null,
    created_at: overrides.created_at ?? "2026-12-07T10:00:00Z",
    deleted_at: overrides.deleted_at ?? null,
    sender: {
      id: "u1",
      username: "admin1",
      display_name: "Admin One",
      avatar_url: null,
      role: "admin",
      deleted_at: null,
    },
    attachments: overrides.attachments ?? [],
    deliveryState: overrides.deliveryState ?? "sent",
  };
}

describe("Task 8: Real-time chat reconciliation, deduplication, and reconnect catch-up", () => {
  it("Review Focus #2: deduplicates optimistic sending bubble against concurrent Realtime INSERT by client_message_id", () => {
    const optimistic = makeMsg({
      id: "temp-cid-1",
      client_message_id: "cid-1",
      deliveryState: "sending",
      created_at: "2026-12-07T10:00:00.500Z",
    });

    const canonical = makeMsg({
      id: "db-uuid-1",
      client_message_id: "cid-1",
      deliveryState: "sent",
      created_at: "2026-12-07T10:00:01.000Z",
    });

    const merged = reconcileMessages([optimistic], [canonical]);
    expect(merged).toHaveLength(1);
    expect(merged[0].id).toBe("db-uuid-1");
    expect(merged[0].deliveryState).toBe("sent");
  });

  it("Review Focus #2: merges reconnect catch-up batch with overlaps in chronological order without duplicates", () => {
    const existing = [
      makeMsg({ id: "m1", client_message_id: "c1", created_at: "2026-12-07T10:00:00Z" }),
      makeMsg({ id: "m3", client_message_id: "c3", created_at: "2026-12-07T10:02:00Z" }),
    ];

    const catchUp = [
      makeMsg({ id: "m1", client_message_id: "c1", created_at: "2026-12-07T10:00:00Z" }),
      makeMsg({ id: "m2", client_message_id: "c2", created_at: "2026-12-07T10:01:00Z" }),
      makeMsg({ id: "m4", client_message_id: "c4", created_at: "2026-12-07T10:03:00Z" }),
    ];

    const merged = reconcileMessages(existing, catchUp);
    expect(merged.map((m) => m.id)).toEqual(["m1", "m2", "m3", "m4"]);
  });

  it("applies soft-delete update in place while preserving attachments cleared", () => {
    const existing = [makeMsg({ id: "m1", client_message_id: "c1", content: "secret" })];
    const deletedUpdate = makeMsg({
      id: "m1",
      client_message_id: "c1",
      content: "",
      deleted_at: "2026-12-07T10:05:00Z",
    });

    const merged = reconcileMessages(existing, [deletedUpdate]);
    expect(merged).toHaveLength(1);
    expect(merged[0].deleted_at).toBe("2026-12-07T10:05:00Z");
  });
});
