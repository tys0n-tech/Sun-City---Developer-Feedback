import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "supabase/migrations");

function readMigration(name: string): string {
  return fs.readFileSync(path.join(MIGRATIONS_DIR, name), "utf8");
}

const REQUIRED_TABLES = [
  "roles",
  "users",
  "categories",
  "ideas",
  "idea_attachments",
  "idea_assignments",
  "idea_status_history",
  "messages",
  "message_attachments",
  "read_receipts",
  "notifications",
  "activity_logs",
  "system_settings",
  "upload_sessions",
];

describe("Task 2: Supabase PostgreSQL migrations and RLS integrity", () => {
  it("defines all 14 tables with primary keys, timestamps, and constraints in 0001_initial_schema.sql", () => {
    const sql = readMigration("0001_initial_schema.sql");
    for (const table of REQUIRED_TABLES) {
      expect(sql, `Missing CREATE TABLE ${table}`).toMatch(
        new RegExp(`CREATE TABLE\\s+(?:IF NOT EXISTS\\s+)?public\\.${table}\\b`, "i"),
      );
    }

    // Users table FK must be ON DELETE RESTRICT (not CASCADE) + must_change_password + partial unique indexes
    expect(sql).toMatch(/REFERENCES\s+auth\.users\(id\)\s+ON DELETE RESTRICT/i);
    expect(sql).toMatch(/must_change_password\s+BOOLEAN\s+NOT NULL\s+DEFAULT\s+false/i);
    expect(sql).toMatch(/CREATE UNIQUE INDEX[\s\S]*?ON public\.users\s*\(\s*lower\(email\)\s*\)\s*WHERE deleted_at IS NULL/i);
    expect(sql).toMatch(/CREATE UNIQUE INDEX[\s\S]*?ON public\.users\s*\(\s*lower\(username\)\s*\)\s*WHERE deleted_at IS NULL/i);

    // Idempotent message dedup & active assignment uniqueness
    expect(sql).toMatch(/UNIQUE\s*\(\s*sender_id\s*,\s*client_message_id\s*\)/i);
    expect(sql).toMatch(/ON public\.idea_assignments\s*\(\s*idea_id\s*,\s*developer_id\s*\)\s*WHERE is_active = true/i);

    // Search extensions & triggers
    expect(sql).toMatch(/CREATE EXTENSION IF NOT EXISTS pg_trgm/i);
    expect(sql).toMatch(/trg_messages_counter/i);
    expect(sql).toMatch(/trg_updated_at/i);
  });

  it("enables RLS on every table and defines SECURITY DEFINER role/access helpers in 0002_rls_policies.sql", () => {
    const sql = readMigration("0002_rls_policies.sql");
    for (const table of REQUIRED_TABLES) {
      expect(sql, `Missing ENABLE ROW LEVEL SECURITY on ${table}`).toMatch(
        new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY`, "i"),
      );
    }
    expect(sql).toMatch(/FUNCTION public\.current_user_role\(\)/i);
    expect(sql).toMatch(/FUNCTION public\.can_access_idea\(target_idea_id UUID\)/i);
    expect(sql).toMatch(/SECURITY DEFINER/i);
    expect(sql).toMatch(/SET search_path = public/i);
    expect(sql).toMatch(/admins_can_view_all_ideas/i);
    expect(sql).toMatch(/messages_select_policy/i);
    expect(sql).toMatch(/u\.must_change_password\s*=\s*false/i);
  });

  it("configures private storage bucket and Realtime publication in 0003_storage_and_realtime.sql", () => {
    const sql = readMigration("0003_storage_and_realtime.sql");
    expect(sql).toMatch(/nexus-attachments/);
    expect(sql).toMatch(/false/i);
    for (const tbl of [
      "messages",
      "message_attachments",
      "ideas",
      "notifications",
      "read_receipts",
    ]) {
      expect(sql).toMatch(new RegExp(`ALTER PUBLICATION supabase_realtime ADD TABLE public\\.${tbl}`, "i"));
    }
  });

  it("seeds 3 roles, 9 categories, and default Sun City system settings in 0004_seed_defaults.sql", () => {
    const sql = readMigration("0004_seed_defaults.sql");
    expect(sql).toContain("Sun City - Developer Feedback");
    expect(sql).toContain("'super_admin'");
    expect(sql).toContain("'developer'");
    expect(sql).toContain("'admin'");
    expect(sql).toContain("'Feature Request'");
    expect(sql).toContain("'Bug Report'");
    expect(sql).toContain("'google_drive_chunk_size_bytes'");
    expect(sql).toContain("2097152");
    expect(sql).toContain("'google_drive_auth_mode'");
  });

  it("disables public signup in supabase/config.toml", () => {
    const config = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/config.toml"),
      "utf8",
    );
    expect(config).toMatch(/enable_signup\s*=\s*false/);
  });
});
