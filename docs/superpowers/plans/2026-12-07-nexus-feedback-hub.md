# NEXUS – Developer Feedback Hub Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **NEXUS – Developer Feedback Hub**, a private Apple-inspired FiveM Admin ↔ Developer feedback, lifecycle tracking, and real-time collaboration web platform backed by Next.js App Router, Supabase (PostgreSQL + Auth + RLS + Storage + Realtime), dual-mode Google Drive storage (OAuth 2.0 + Service Account), and chunked resumable file uploads.

**Architecture:** Single Next.js App Router full-stack codebase (`src/app/`). Authenticated sessions use `@supabase/ssr` cookies verified server-side via `supabase.auth.getUser()`, backed by PostgreSQL RLS and server-side RBAC in every API route. Real-time chat, presence, typing indicators, read receipts, and notifications run over Supabase Realtime with idempotent `client_message_id` deduplication and reconnect gap catch-up. File uploads route through a pluggable `StorageProvider` supporting Supabase Storage (6 MB direct TUS resumable) and Google Drive (OAuth 2.0 or Service Account, 2 MB proxied resumable API v3) with authenticated media streaming.

**Tech Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide React, TipTap, `@supabase/supabase-js`, `@supabase/ssr`, `tus-js-client`, `zod`, `sanitize-html`, Vitest.

**Spec:** [2026-12-07-nexus-feedback-hub-design.md](file:///c:/Projest/IAP/docs/superpowers/specs/2026-12-07-nexus-feedback-hub-design.md)

## Global Constraints

- Workspace root: `c:\Projest\IAP` (greenfield; initialize Git repository in Task 1).
- Node.js v24 / pnpm; local machine has no PostgreSQL or Docker — all tests must pass offline with deterministic mocks/fixtures, while migrations and runtime code connect to real Supabase + Google Drive when configured.
- Private system only: zero public registration routes or signup UI; Super Admin creates users with one-time temporary passwords + `must_change_password = true`.
- Apple Design System tokens exact values: Background `#F5F5F7`, Surface `#FFFFFF`, Primary `#007AFF`, Text `#1D1D1F`, Secondary Text `#86868B`, Border `#E5E5EA`.
- Thai-first UI copy paired with canonical English status (`Submitted`, `Under Review`, `Approved`, `In Progress`, `Testing`, `Completed`, `Rejected`, `On Hold`), priority (`Low`, `Normal`, `High`, `Critical`), and default category names.
- All 11 routes required: `/login`, `/dashboard`, `/ideas`, `/ideas/create`, `/ideas/[id]`, `/my-ideas`, `/notifications`, `/profile`, `/admin/users`, `/admin/settings`, `/admin/activity-logs`.
- Dual-layer RBAC: every API route checks auth + active user + role/ownership AND PostgreSQL RLS mirrors the same rules.
- Zero mock data as production system, zero dead buttons, zero public ("anyone with link") Google Drive files.
- Consistent API response envelope: `{ data: T }` on success, `{ error: { code: string, message: string, details?: unknown } }` on error.

## Review Focus

1. **Spoofed or empty image upload (e.g., `.png` filename containing HTML/JS bytes or 0-byte payload):** Must fail magic-byte validation on chunk 0 before hitting Google Drive, and fail post-upload range-byte check on Supabase `/complete` (immediately deleting the object) — never linking an attachment row. *(Pinned in Tasks 3 & 5)*
2. **Duplicate or out-of-order chat message during double-click or Realtime reconnect:** Submitting the same `client_message_id` twice or receiving a Realtime `INSERT` concurrently with the POST response must deduplicate cleanly with zero duplicate DB rows and zero duplicate bubbles; reconnecting must fetch missed messages via `?after=`. *(Pinned in Task 8)*
3. **Google Drive Service Account pointed at personal My Drive (`403 storageQuotaExceeded`) or revoked OAuth refresh token:** Health check must surface an actionable error distinguishing Shared Drive vs OAuth mode, and `/api/uploads/init` must fall back cleanly to Supabase Storage when `storage_fallback_enabled = true`. *(Pinned in Task 5)*
4. **Suspended/soft-deleted user with an existing cookie, or `must_change_password = true` user calling non-profile APIs directly:** Middleware and `requireAuth()` must reject suspended/deleted users with `403 ACCOUNT_SUSPENDED` and block `must_change_password` users on non-profile/non-logout routes with `403 PASSWORD_CHANGE_REQUIRED`. *(Pinned in Task 4)*
5. **XSS payloads in Rich Text (`<img onerror=...>`, `javascript:` href) and Thai/English search queries containing PostgREST filter syntax (`%`, `,`, `(`, `)`):** Sanitizer must strip executable vectors before persistence, and search query escaper must neutralize PostgREST operators so search never breaks or injects filters. *(Pinned in Tasks 3 & 7)*

---

## File Structure Map

- `supabase/migrations/` — 4 ordered SQL migration files (`0001_initial_schema.sql`, `0002_rls_policies.sql`, `0003_storage_and_realtime.sql`, `0004_seed_defaults.sql`) + `supabase/config.toml`.
- `scripts/seed-super-admin.ts` — CLI script to provision the initial Super Admin account safely.
- `src/types/` — `database.ts` (DB row types & enums), `domain.ts` (API DTOs, labels, status/priority metadata).
- `src/lib/security/` — `crypto.ts` (AES-256-GCM secret encryption), `magic-bytes.ts` (binary signature verification), `sanitize.ts` (strict HTML allowlist + plain text extraction), `rate-limit.ts` (sliding-window limiter), `rbac.ts` (pure permission matrix predicates).
- `src/lib/validation/schemas.ts` — Shared Zod schemas for Auth, Ideas, Workflow, Messages, Uploads, Admin Users, Categories, Settings.
- `src/lib/chat/` — `mentions.ts` (`@username` parser), `reconcile.ts` (optimistic/Realtime message merge & dedup).
- `src/lib/search/escape.ts` — PostgREST filter & `ILIKE` escaper.
- `src/lib/supabase/` — `client.ts` (browser client), `server.ts` (SSR cookie client), `admin.ts` (`service_role` client).
- `src/lib/auth/session.ts` — `requireAuth()`, `requireRole()`, `getOptionalSession()`.
- `src/lib/settings/service.ts` — Cached `system_settings` reader/writer with secret decryption & masking.
- `src/lib/audit/logger.ts` — `logActivity()` helper writing to `activity_logs`.
- `src/lib/notifications/dispatcher.ts` — `dispatchNotifications()` deduplicating recipients per trigger event.
- `src/lib/storage/` — `types.ts`, `supabase-provider.ts`, `google-drive-auth.ts`, `google-drive-provider.ts`, `factory.ts`.
- `src/lib/upload/` — `chunk-math.ts` (256 KB-aligned slicing & Content-Range parser), `chunked-uploader.ts` (client upload controller supporting Supabase TUS 6 MB + Google Drive 2 MB chunks with progress, pause, resume, retry).
- `src/app/api/**` — All REST API Route Handlers grouped by resource (`auth`, `profile`, `dashboard`, `ideas`, `uploads`, `attachments`, `avatars`, `notifications`, `categories`, `users/directory`, `admin/*`).
- `src/hooks/` — `use-presence.ts`, `use-notifications.ts`, `use-idea-chat.ts`.
- `src/components/` — Apple UI primitives (`ui/*`), layout shell (`layout/*`), chunked upload dropzone (`upload/*`), idea components (`ideas/*`), real-time chat components (`chat/*`), providers (`providers/*`).
- `src/app/(auth)/login/page.tsx` & `src/app/(app)/**` — All 11 required pages.
- `tests/unit/` — Vitest unit & route-handler test suites.

---

### Task 1: Project Scaffold, Tooling & Shared Domain Types

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `.env.example`, `.gitignore`
- Create: `src/types/database.ts`, `src/types/domain.ts`, `src/lib/env.ts`, `src/lib/errors.ts`, `src/lib/format.ts`
- Test: `tests/unit/domain-and-env.test.ts`

**Interfaces:**
- Consumes: None
- Produces:
  - `src/types/database.ts`: `RoleSlug`, `IdeaPriority`, `IdeaStatus`, `StorageProviderType`, `GoogleDriveAuthMode`, `UploadContext`, `UploadSessionStatus`, `NotificationType`, `AttachmentKind`, `ActivityAction`, and row interfaces `UserRow`, `CategoryRow`, `IdeaRow`, `IdeaAttachmentRow`, `IdeaAssignmentRow`, `IdeaStatusHistoryRow`, `MessageRow`, `MessageAttachmentRow`, `ReadReceiptRow`, `NotificationRow`, `ActivityLogRow`, `UploadSessionRow`, `SystemSettingRow`.
  - `src/types/domain.ts`: `IDEA_STATUS_META`, `IDEA_PRIORITY_META`, `ROLE_META`, `DEFAULT_CATEGORIES`, `ApiSuccess<T>`, `ApiErrorBody`, `UserProfile`, `IdeaSummary`, `IdeaDetail`, `ChatMessageDTO`.
  - `src/lib/env.ts`: `getPublicEnv(): { supabaseUrl: string; supabaseAnonKey: string; appUrl: string }`, `getServerEnv(): { supabaseUrl: string; supabaseAnonKey: string; supabaseServiceRoleKey: string; settingsEncryptionKey: string; appUrl: string }`, `isSupabaseConfigured(): boolean`.
  - `src/lib/errors.ts`: `AppError` class, `jsonOk<T>(data: T, status?: number): NextResponse`, `jsonError(error: unknown): NextResponse`.
  - `src/lib/format.ts`: `formatIdeaCode(ideaNumber: number): string`, `formatFileSize(bytes: number): string`, `sanitizeFileName(name: string): string`, `formatAuthorName(user: { display_name: string; deleted_at: string | null }): string`.

- [ ] **Step 1: Initialize Git repo & create Next.js + TypeScript + Tailwind + Vitest configuration files**
  Create `package.json` (Next 15, React 19, TypeScript 5, Tailwind CSS v4, `@tailwindcss/postcss`, `framer-motion`, `lucide-react`, `@supabase/supabase-js`, `@supabase/ssr`, `tus-js-client`, `zod`, `sanitize-html`, `@types/sanitize-html`, `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-link`, `@tiptap/extension-placeholder`, `clsx`, `tailwind-merge`, devDeps: `vitest`, `tsx`, `@types/node`, `@types/react`, `@types/react-dom`, `eslint`, `eslint-config-next`), `tsconfig.json`, `next.config.ts` (security headers + `images: { unoptimized: true }`), `postcss.config.mjs`, `vitest.config.ts`, `.env.example`, `.gitignore`, and run `git init` + `pnpm install`.

- [ ] **Step 2: Write the failing test in `tests/unit/domain-and-env.test.ts`**
  Assert:
  - `formatIdeaCode(1)` returns `'NX-0001'` and `formatIdeaCode(12345)` returns `'NX-12345'`.
  - `formatAuthorName({ display_name: 'Somchai', deleted_at: '2026-12-01T00:00:00Z' })` returns `'Somchai (บัญชีถูกลบ)'` and active user returns `'Somchai'`.
  - `sanitizeFileName('../../evil name (1).png')` returns `'evil_name_1.png'` (no path traversal).
  - `IDEA_STATUS_META` contains all 8 statuses (`submitted`, `under_review`, `approved`, `in_progress`, `testing`, `completed`, `rejected`, `on_hold`) and `IDEA_PRIORITY_META` contains all 4 priorities (`low`, `normal`, `high`, `critical`).
  - `AppError('FORBIDDEN', 'Denied', 403)` serializes via `jsonError()` to HTTP 403 `{ error: { code: 'FORBIDDEN', message: 'Denied' } }`.

- [ ] **Step 3: Run test to verify it fails**
  Run: `pnpm vitest run tests/unit/domain-and-env.test.ts`
  Expected: FAIL (modules not found).

- [ ] **Step 4: Implement `src/types/database.ts`, `src/types/domain.ts`, `src/lib/env.ts`, `src/lib/errors.ts`, `src/lib/format.ts`**
  Implement exact types and helpers matching the Interfaces block and spec tokens (`#F5F5F7`, `#FFFFFF`, `#007AFF`, `#1D1D1F`, `#86868B`, `#E5E5EA`).

- [ ] **Step 5: Run tests & typecheck to verify pass**
  Run: `pnpm vitest run tests/unit/domain-and-env.test.ts && pnpm exec tsc --noEmit`
  Expected: PASS with 0 TS errors.

- [ ] **Step 6: Commit**
  ```bash
  git add -A && git commit -m "chore: scaffold Next.js app, config, and shared domain types"
  ```

---

### Task 2: Supabase SQL Migrations, RLS Policies, Realtime Setup & Super Admin Seed Script

**Files:**
- Create: `supabase/config.toml`
- Create: `supabase/migrations/0001_initial_schema.sql`
- Create: `supabase/migrations/0002_rls_policies.sql`
- Create: `supabase/migrations/0003_storage_and_realtime.sql`
- Create: `supabase/migrations/0004_seed_defaults.sql`
- Create: `scripts/seed-super-admin.ts`
- Test: `tests/unit/migrations-integrity.test.ts`

**Interfaces:**
- Consumes: `src/types/database.ts` (enum and column names must match SQL 1:1)
- Produces:
  - Reproducible SQL schema defining all 14 tables (`roles`, `users`, `categories`, `ideas`, `idea_attachments`, `idea_assignments`, `idea_status_history`, `messages`, `message_attachments`, `read_receipts`, `notifications`, `activity_logs`, `system_settings`, `upload_sessions`), indexes (including `pg_trgm` & `tsvector`), triggers (`trg_messages_counter`, `trg_updated_at`), RLS helper functions (`current_user_role()`, `can_access_idea(UUID)`), private bucket `nexus-attachments`, Realtime publication tables, and default seeds.
  - `scripts/seed-super-admin.ts`: executable via `pnpm seed:admin` reading `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_NAME`.

- [ ] **Step 1: Write the failing test in `tests/unit/migrations-integrity.test.ts`**
  Read all 4 SQL files and assert:
  - Every one of the 14 required tables has a `CREATE TABLE` statement AND `ENABLE ROW LEVEL SECURITY`.
  - `users` references `auth.users(id) ON DELETE RESTRICT` (NOT `ON DELETE CASCADE`) and has `must_change_password`, plus partial unique indexes `WHERE deleted_at IS NULL` on `email` and `username`.
  - `messages` has `UNIQUE (sender_id, client_message_id)`.
  - `idea_assignments` has partial unique index `WHERE is_active = true`.
  - `0002_rls_policies.sql` defines `current_user_role()` and `can_access_idea(` with `SECURITY DEFINER` and `SET search_path = public`, checks `admins_can_view_all_ideas`, and enforces message delete for sender or `super_admin`.
  - `0003_storage_and_realtime.sql` creates private bucket `nexus-attachments` (`public = false`) and adds `messages`, `message_attachments`, `ideas`, `notifications`, `read_receipts` to `supabase_realtime`.
  - `0004_seed_defaults.sql` seeds all 3 roles, all 9 default categories, and all default `system_settings` keys (including `storage_provider = 'supabase'`, `google_drive_auth_mode = 'oauth'`, `google_drive_chunk_size_bytes = 2097152`).

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm vitest run tests/unit/migrations-integrity.test.ts`
  Expected: FAIL (migration files missing).

- [ ] **Step 3: Write `supabase/config.toml` (`enable_signup = false`), the 4 SQL migrations, and `scripts/seed-super-admin.ts`**
  Ensure idempotent seeding (`ON CONFLICT DO NOTHING`), `pg_trgm` extension enabled, clean `SECURITY DEFINER` RLS functions, storage object RLS policies restricting `nexus-attachments` uploads to `${context}/${auth.uid()}/%`, and add `"seed:admin": "tsx scripts/seed-super-admin.ts"` to `package.json`.

- [ ] **Step 4: Run test to verify pass**
  Run: `pnpm vitest run tests/unit/migrations-integrity.test.ts && pnpm exec tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add supabase scripts package.json tests/unit/migrations-integrity.test.ts
  git commit -m "feat(db): add Supabase PostgreSQL migrations, RLS policies, realtime config, and seed script"
  ```

---

### Task 3: Security Core — Crypto, Magic Bytes, HTML Sanitizer, Zod Schemas, Mentions, Search Escaper & RBAC

**Files:**
- Create: `src/lib/security/crypto.ts`
- Create: `src/lib/security/magic-bytes.ts`
- Create: `src/lib/security/sanitize.ts`
- Create: `src/lib/security/rate-limit.ts`
- Create: `src/lib/security/rbac.ts`
- Create: `src/lib/validation/schemas.ts`
- Create: `src/lib/chat/mentions.ts`
- Create: `src/lib/search/escape.ts`
- Test: `tests/unit/security-core.test.ts`

**Interfaces:**
- Consumes: `src/types/database.ts`, `src/lib/errors.ts`
- Produces:
  - `encryptSecret(plaintext: string, hexKey: string): string` & `decryptSecret(payload: string, hexKey: string): string` (AES-256-GCM, format `v1:<ivHex>:<tagHex>:<cipherHex>`).
  - `detectImageMimeFromBytes(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif' | null` & `assertValidImageMagicBytes(bytes: Uint8Array, declaredMime: string, allowedMimes: string[]): void`.
  - `sanitizeIdeaHtml(rawHtml: string): { html: string; text: string }`.
  - `checkRateLimit(key: string, limit: number, windowMs: number): { allowed: boolean; remaining: number; resetAt: number }`.
  - `canViewIdea(role: RoleSlug, userId: string, ideaCreatedBy: string, adminsCanViewAll: boolean): boolean`, `canEditIdea(...)`, `canDeleteIdea(...)`, `canManageWorkflow(role: RoleSlug): boolean`, `canDeleteMessage(role: RoleSlug, userId: string, senderId: string): boolean`, `canManageAdmin(role: RoleSlug): boolean`.
  - `extractMentionUsernames(content: string): string[]`.
  - `escapePostgrestSearch(term: string): string`.
  - Zod schemas: `loginSchema`, `createIdeaSchema`, `updateIdeaSchema`, `changeStatusSchema` (enforces `note` ≥ 5 chars when `status === 'rejected'`), `updateAssignmentsSchema`, `updateResolutionSchema`, `createMessageSchema`, `initUploadSchema`, `updateProfileSchema`, `changePasswordSchema`, `adminCreateUserSchema`, `adminUpdateUserSchema`, `adminResetPasswordSchema`, `adminCategorySchema`, `adminSettingsSchema`.

- [ ] **Step 1: Write the failing tests in `tests/unit/security-core.test.ts`**
  Include tests pinning **Review Focus #1** and **Review Focus #5**:
  - Round-trip AES-256-GCM encryption/decryption + tampered ciphertext rejection.
  - Magic-byte detection accepts real JPEG/PNG/WebP/GIF headers, **rejects HTML `<script>` spoofed as `image/png`**, **rejects empty 0-byte buffer**, and rejects MIME mismatch (JPEG bytes declared as `image/png`).
  - `sanitizeIdeaHtml('<p>Hello</p><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a><a href="https://example.com">ok</a>')` strips `<img>`, `onerror`, and `javascript:` link while preserving safe `<p>` and `https://` link with `rel="noopener noreferrer"`, and extracts plain text `'Hello bad ok'`.
  - `escapePostgrestSearch('บั๊ก 50%, (test)_job')` neutralizes `%`, `_`, `,`, `(`, `)`, `*` safely without breaking Thai characters.
  - `changeStatusSchema` rejects `{ status: 'rejected', note: '' }` and accepts `{ status: 'rejected', note: 'ซ้ำกับงาน NX-0012' }` and `{ status: 'in_progress' }`.
  - `extractMentionUsernames('สวัสดี @dev_alex และ @Admin_01! email@test.com @dev_alex')` returns `['dev_alex', 'admin_01']` (lowercased, deduplicated, ignores email addresses).
  - RBAC matrix assertions for `admin` (with `adminsCanViewAll = true` and `false`), `developer`, and `super_admin` across view/edit/delete idea, workflow, delete message, and admin routes.
  - Rate limiter allows up to `limit` requests and blocks request `limit + 1`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm vitest run tests/unit/security-core.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement all 8 security/validation/helper modules**
  Implement exact signatures cleanly using `node:crypto`, `sanitize-html`, and `zod`.

- [ ] **Step 4: Run tests to verify pass**
  Run: `pnpm vitest run tests/unit/security-core.test.ts && pnpm exec tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/security src/lib/validation src/lib/chat/mentions.ts src/lib/search tests/unit/security-core.test.ts
  git commit -m "feat(security): add crypto, magic-byte validation, HTML sanitization, RBAC, and Zod schemas"
  ```

---

### Task 4: Supabase Clients, Auth Guard, Settings Service, Activity Logger, Notification Dispatcher & Middleware

**Files:**
- Create: `src/lib/supabase/client.ts`
- Create: `src/lib/supabase/server.ts`
- Create: `src/lib/supabase/admin.ts`
- Create: `src/lib/auth/session.ts`
- Create: `src/lib/settings/service.ts`
- Create: `src/lib/audit/logger.ts`
- Create: `src/lib/notifications/dispatcher.ts`
- Create: `src/middleware.ts`
- Test: `tests/unit/auth-and-notifications.test.ts`

**Interfaces:**
- Consumes: `src/lib/env.ts`, `src/lib/errors.ts`, `src/lib/security/crypto.ts`, `src/types/database.ts`, `src/types/domain.ts`
- Produces:
  - `createBrowserSupabaseClient()` (`src/lib/supabase/client.ts`)
  - `createServerSupabaseClient()` (`src/lib/supabase/server.ts`)
  - `createAdminSupabaseClient()` (`src/lib/supabase/admin.ts`)
  - `requireAuth(options?: { allowForcePasswordChange?: boolean }): Promise<{ user: UserProfile; supabase: SupabaseClient }>` (throws `401 UNAUTHORIZED`, `403 ACCOUNT_SUSPENDED`, or `403 PASSWORD_CHANGE_REQUIRED`).
  - `requireRole(allowed: RoleSlug[], options?: { allowForcePasswordChange?: boolean }): Promise<{ user: UserProfile; supabase: SupabaseClient }>`.
  - `getSystemSettings(): Promise<ResolvedSystemSettings>`, `getPublicSystemSettings(): Promise<PublicSystemSettings>`, `updateSystemSettings(updates: SettingsPatch, actorId: string): Promise<PublicSystemSettings>`.
  - `logActivity(params: LogActivityParams): Promise<void>`.
  - `buildNotificationPayloads(input: DispatchInput): NotificationInsert[]` & `dispatchNotifications(input: DispatchInput): Promise<void>`.

- [ ] **Step 1: Write the failing tests in `tests/unit/auth-and-notifications.test.ts`**
  Pin **Review Focus #4** and notification deduplication:
  - `evaluateUserGate()` (pure helper used by both `middleware.ts` and `requireAuth()`):
    - Suspended user (`is_active: false`) → `{ ok: false, code: 'ACCOUNT_SUSPENDED', status: 403 }`.
    - Soft-deleted user (`deleted_at: '2026-12-01T00:00:00Z'`) → `{ ok: false, code: 'ACCOUNT_SUSPENDED', status: 403 }`.
    - Active user with `must_change_password: true` calling `/api/ideas` → `{ ok: false, code: 'PASSWORD_CHANGE_REQUIRED', status: 403 }`, calling `/api/profile/password` or `/api/auth/logout` → `{ ok: true }`.
  - `buildNotificationPayloads()`:
    - Never includes `actorId` as a recipient.
    - When a Developer mentions the idea author in a reply, emits `mention` and does NOT duplicate `developer_reply` + `new_message` for the same recipient on the same message.
    - `new_idea` notifies all active `developer` and `super_admin` IDs except actor.
  - `maskSystemSettings()` never leaks `google_drive_oauth_client_secret_enc`, `google_drive_oauth_refresh_token_enc`, or `google_drive_service_account_enc`, returning only boolean `configured` flags and `google_drive_oauth_account_email`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm vitest run tests/unit/auth-and-notifications.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement Supabase clients, `session.ts`, `settings/service.ts`, `audit/logger.ts`, `notifications/dispatcher.ts`, and `src/middleware.ts`**
  In `middleware.ts`: bypass static assets, `/login`, and `/api/auth/login`; if Supabase env isn't configured yet, let `/login` render setup notice cleanly; otherwise refresh session via `@supabase/ssr`, redirect unauthenticated page requests to `/login`, redirect suspended users to `/login?error=suspended`, redirect `must_change_password` users to `/profile?forcePasswordChange=1`, and block `/admin/*` pages for non-`super_admin`.

- [ ] **Step 4: Run tests to verify pass**
  Run: `pnpm vitest run tests/unit/auth-and-notifications.test.ts && pnpm exec tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/supabase src/lib/auth src/lib/settings src/lib/audit src/lib/notifications src/middleware.ts tests/unit/auth-and-notifications.test.ts
  git commit -m "feat(core): add Supabase clients, auth/middleware guards, settings store, audit logger, and notifications"
  ```

---

### Task 5: Pluggable Storage Layer & Chunked/Resumable Upload Engine (Supabase TUS 6 MB + Google Drive OAuth & Service Account 2 MB)

**Files:**
- Create: `src/lib/storage/types.ts`
- Create: `src/lib/storage/supabase-provider.ts`
- Create: `src/lib/storage/google-drive-auth.ts`
- Create: `src/lib/storage/google-drive-provider.ts`
- Create: `src/lib/storage/factory.ts`
- Create: `src/lib/upload/chunk-math.ts`
- Create: `src/lib/upload/chunked-uploader.ts`
- Create: `src/app/api/uploads/init/route.ts`
- Create: `src/app/api/uploads/[sessionId]/chunk/route.ts`
- Create: `src/app/api/uploads/[sessionId]/status/route.ts`
- Create: `src/app/api/uploads/[sessionId]/complete/route.ts`
- Create: `src/app/api/uploads/[sessionId]/route.ts`
- Create: `src/app/api/attachments/[kind]/[id]/route.ts`
- Create: `src/app/api/avatars/[userId]/route.ts`
- Test: `tests/unit/storage-and-chunking.test.ts`

**Interfaces:**
- Consumes: `src/lib/auth/session.ts`, `src/lib/settings/service.ts`, `src/lib/security/magic-bytes.ts`, `src/lib/security/rbac.ts`, `src/lib/audit/logger.ts`, `src/lib/format.ts`
- Produces:
  - `StorageProvider` interface: `provider`, `initResumableUpload()`, `uploadChunk?()`, `queryResumableOffset?()`, `verifyUploadedObject?()`, `getReadStream()`, `deleteObject()`, `healthCheck()`.
  - `getStorageProvider(provider: StorageProviderType, settings: ResolvedSystemSettings): StorageProvider` & `initUploadWithFallback(settings, params)`.
  - `normalizeDriveChunkSize(bytes: number): number` (enforces exact multiple of `262144` bytes, clamped to 1–4 MB, default `2097152`), `parseContentRangeHeader(header: string): { start: number; end: number; total: number }`, `computeChunkRanges(totalSize: number, chunkSize: number, startOffset?: number)`.
  - `uploadFileChunked(options: ChunkedUploadOptions): ChunkedUploadHandle` (`pause()`, `resume()`, `abort()`, progress callback `{ uploadedBytes, totalBytes, percent, chunkIndex, totalChunks, state }`).
  - Upload & private attachment API routes.

- [ ] **Step 1: Write the failing tests in `tests/unit/storage-and-chunking.test.ts`**
  Pin **Review Focus #1** and **Review Focus #3**:
  - `normalizeDriveChunkSize()` clamps and rounds to exact 256 KB multiples (e.g., `2097152` → `2097152`, `300000` → `1048576`, `10000000` → `4194304`).
  - `computeChunkRanges(5_000_000, 2_097_152, 2_097_152)` resumes cleanly from byte `2097152` → `[{start: 2097152, end: 4194303}, {start: 4194304, end: 4999999}]`.
  - `GoogleDriveStorageProvider.uploadChunk()` rejects spoofed HTML bytes on chunk 0 (`start === 0`) BEFORE calling Google Drive `fetch`!
  - `SupabaseStorageProvider.verifyUploadedObject()` checks first 16 bytes; when bytes are invalid HTML, immediately invokes `deleteObject()` and throws `400 INVALID_FILE_SIGNATURE`.
  - `GoogleDriveStorageProvider.healthCheck()` / `initResumableUpload()` translates Google `403 storageQuotaExceeded` in Service Account mode into an explicit actionable error explaining personal My Drive requires OAuth 2.0 mode (or Shared Drive).
  - `initUploadWithFallback()`: when active provider is `google_drive`, `storage_fallback_enabled = true`, and Drive init fails with quota/auth error, falls back cleanly to `supabase` provider and sets `fallbackUsed: true`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm vitest run tests/unit/storage-and-chunking.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement storage providers, Google Drive OAuth + Service Account JWT signer (`crypto.subtle` RS256), chunk math, client `chunked-uploader.ts`, and all upload/attachment API routes**
  - `SupabaseStorageProvider`: 6 MB (`6_291_456`) fixed TUS chunk size, bucket `nexus-attachments`, Range-header first-16-byte inspection on `/complete`, 60s signed URL or stream on read.
  - `GoogleDriveStorageProvider`: supports both `oauth` (refresh token exchange) and `service_account` (WebCrypto RS256 JWT assertion), Drive Resumable API v3 (`supportsAllDrives=true`), 2 MB default chunks with `308 Resume Incomplete` + offset probe (`Content-Range: bytes */{total}`), authenticated `alt=media` read stream.
  - `GET /api/attachments/[kind]/[id]`: checks `requireAuth()` + `canViewIdea()`, streams private attachment with `Cache-Control: private, max-age=3600`.

- [ ] **Step 4: Run tests & typecheck to verify pass**
  Run: `pnpm vitest run tests/unit/storage-and-chunking.test.ts && pnpm exec tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/storage src/lib/upload src/app/api/uploads src/app/api/attachments src/app/api/avatars tests/unit/storage-and-chunking.test.ts
  git commit -m "feat(storage): implement pluggable Supabase TUS and dual-auth Google Drive chunked upload engine"
  ```

---

### Task 6: Auth, Profile, Lookups, Notifications & Dashboard API Routes

**Files:**
- Create: `src/app/api/auth/login/route.ts`
- Create: `src/app/api/auth/logout/route.ts`
- Create: `src/app/api/auth/me/route.ts`
- Create: `src/app/api/profile/route.ts`
- Create: `src/app/api/profile/password/route.ts`
- Create: `src/app/api/categories/route.ts`
- Create: `src/app/api/users/directory/route.ts`
- Create: `src/app/api/notifications/route.ts`
- Create: `src/app/api/notifications/[id]/read/route.ts`
- Create: `src/app/api/notifications/read-all/route.ts`
- Create: `src/app/api/dashboard/route.ts`
- Test: `tests/unit/auth-and-dashboard-api.test.ts`

**Interfaces:**
- Consumes: `src/lib/auth/session.ts`, `src/lib/validation/schemas.ts`, `src/lib/security/rate-limit.ts`, `src/lib/audit/logger.ts`, `src/lib/settings/service.ts`
- Produces:
  - `POST /api/auth/login` → `{ data: { user: UserProfile } }`
  - `POST /api/auth/logout` → `{ data: { ok: true } }`
  - `GET /api/auth/me` → `{ data: { user: UserProfile, settings: PublicSystemSettings } }`
  - `PATCH /api/profile`, `POST /api/profile/password` (verifies current password, clears `must_change_password = false`, logs `password_changed`).
  - `GET /api/dashboard` → `{ data: { stats: { totalIdeas, pendingRequests, inProgress, completed, rejected, newMessages }, recentIdeas, recentlyUpdated, activityTimeline, latestConversations } }`.
  - `GET /api/notifications`, `PATCH /api/notifications/[id]/read`, `POST /api/notifications/read-all`.
  - `GET /api/categories`, `GET /api/users/directory`.

- [ ] **Step 1: Write the failing tests in `tests/unit/auth-and-dashboard-api.test.ts`**
  Test pure/injectable route handlers:
  - Login rejects invalid schema (400), rejects suspended account (signs out + 403 `ACCOUNT_SUSPENDED`), enforces rate limit (429).
  - `computeDashboardStats()` accurately aggregates `totalIdeas`, `pendingRequests` (`submitted` + `under_review`), `inProgress` (`approved` + `in_progress` + `testing`), `completed`, `rejected`, and `newMessages` (unread messages across accessible ideas based on `read_receipts`).
  - `POST /api/profile/password` rejects when `newPassword === currentPassword` or wrong current password, and clears `must_change_password` on success.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm vitest run tests/unit/auth-and-dashboard-api.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement all Auth, Profile, Lookups, Notifications, and Dashboard API routes**
  Include helper `src/lib/dashboard/stats.ts` for clean testable KPI aggregation and unread conversation calculation.

- [ ] **Step 4: Run tests & typecheck to verify pass**
  Run: `pnpm vitest run tests/unit/auth-and-dashboard-api.test.ts && pnpm exec tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/dashboard src/app/api/auth src/app/api/profile src/app/api/categories src/app/api/users src/app/api/notifications src/app/api/dashboard tests/unit/auth-and-dashboard-api.test.ts
  git commit -m "feat(api): add auth, profile, dashboard, notifications, and directory endpoints"
  ```

---

### Task 7: Ideas CRUD, Search/Filter, Workflow Status, Assignments & Resolution API Routes

**Files:**
- Create: `src/app/api/ideas/route.ts`
- Create: `src/app/api/ideas/[id]/route.ts`
- Create: `src/app/api/ideas/[id]/status/route.ts`
- Create: `src/app/api/ideas/[id]/assignments/route.ts`
- Create: `src/app/api/ideas/[id]/resolution/route.ts`
- Test: `tests/unit/ideas-workflow-api.test.ts`

**Interfaces:**
- Consumes: `src/lib/auth/session.ts`, `src/lib/security/rbac.ts`, `src/lib/security/sanitize.ts`, `src/lib/search/escape.ts`, `src/lib/validation/schemas.ts`, `src/lib/audit/logger.ts`, `src/lib/notifications/dispatcher.ts`
- Produces:
  - `GET /api/ideas` (query: `q`, `categoryId`, `status`, `priority`, `developerId`, `sort` [`latest`|`oldest`|`priority`], `scope` [`all`|`mine`|`assigned`], `page`, `limit`).
  - `POST /api/ideas` (sanitizes HTML, links completed `uploadSessionIds` into `idea_attachments` with `attachment_kind = 'initial'`, writes initial `idea_status_history`, dispatches `new_idea` notification, logs `create_idea`).
  - `GET /api/ideas/[id]`, `PATCH /api/ideas/[id]` (Admin editable only while `submitted`), `DELETE /api/ideas/[id]` (soft-delete).
  - `PATCH /api/ideas/[id]/status` (Developer/Super Admin only; validates `note` required for `rejected`, writes `idea_status_history`, dispatches `status_changed`, logs `change_status`).
  - `PUT /api/ideas/[id]/assignments` (Developer/Super Admin only; syncs active `idea_assignments`, preserves history by setting `is_active = false, unassigned_at = now()`, dispatches `assigned`, logs `assign_developer`).
  - `PATCH /api/ideas/[id]/resolution` (Developer/Super Admin only; updates `resolution_notes`, attaches completed `uploadSessionIds` with `attachment_kind = 'resolution'`, logs `edit_idea`).

- [ ] **Step 1: Write the failing tests in `tests/unit/ideas-workflow-api.test.ts`**
  Pin **Review Focus #5** (sanitization & escaped search) and workflow RBAC:
  - `buildIdeasFilterSpec()` escapes `%`, `,`, `(`, `)` in Thai/English search strings and applies `created_by = userId` automatically when `role === 'admin' && !adminsCanViewAll`.
  - `PATCH /api/ideas/[id]/status` rejects `admin` role with `403 FORBIDDEN`, rejects `rejected` without reason with `400 VALIDATION_ERROR`, and records `from_status` → `to_status` in `idea_status_history` for `developer`.
  - `PATCH /api/ideas/[id]` rejects Admin editing own idea once status moved to `in_progress` (403) and allows while `submitted`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm vitest run tests/unit/ideas-workflow-api.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `src/lib/ideas/query.ts` and all 5 Ideas & Workflow API routes**
  Sort by priority maps `critical=4, high=3, normal=2, low=1`. Mark consumed `upload_sessions.status = 'consumed'` upon attaching.

- [ ] **Step 4: Run tests & typecheck to verify pass**
  Run: `pnpm vitest run tests/unit/ideas-workflow-api.test.ts && pnpm exec tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/ideas src/app/api/ideas tests/unit/ideas-workflow-api.test.ts
  git commit -m "feat(ideas): add ideas CRUD, search/filter, status workflow, assignments, and resolution APIs"
  ```

---

### Task 8: Real-Time Chat Messages & Read Receipts API + Client Realtime Hooks

**Files:**
- Create: `src/app/api/ideas/[id]/messages/route.ts`
- Create: `src/app/api/ideas/[id]/messages/[messageId]/route.ts`
- Create: `src/app/api/ideas/[id]/read/route.ts`
- Create: `src/lib/chat/reconcile.ts`
- Create: `src/hooks/use-presence.ts`
- Create: `src/hooks/use-notifications.ts`
- Create: `src/hooks/use-idea-chat.ts`
- Test: `tests/unit/chat-and-reconcile.test.ts`

**Interfaces:**
- Consumes: `src/lib/auth/session.ts`, `src/lib/security/rbac.ts`, `src/lib/chat/mentions.ts`, `src/lib/notifications/dispatcher.ts`, `src/lib/audit/logger.ts`, `src/lib/supabase/client.ts`
- Produces:
  - `GET /api/ideas/[id]/messages` (supports `?before=<iso>&limit=40` pagination and `?after=<iso>` reconnect catch-up).
  - `POST /api/ideas/[id]/messages` (idempotent on `(sender_id, client_message_id)`, links `uploadSessionIds` to `message_attachments`, resolves `@mention`, dispatches notifications, logs `send_message`).
  - `DELETE /api/ideas/[id]/messages/[messageId]` (soft-deletes message for sender or `super_admin`, logs `delete_message`).
  - `POST /api/ideas/[id]/read` (upserts `read_receipts`).
  - `reconcileMessages(current: ClientChatMessage[], incoming: ClientChatMessage[]): ClientChatMessage[]` (deduplicates by `id` and `clientMessageId`, preserves chronological order, transitions `'sending'` → `'sent'`).
  - Hooks: `usePresence(currentUser)`, `useNotifications(currentUser)`, `useIdeaChat(ideaId, currentUser, initialMessages, initialReadReceipts)`.

- [ ] **Step 1: Write the failing tests in `tests/unit/chat-and-reconcile.test.ts`**
  Pin **Review Focus #2**:
  - `reconcileMessages()` merges an incoming Realtime message matching an optimistic bubble's `clientMessageId` without creating a duplicate, flips `deliveryState` to `'sent'`, and keeps chronological order when `?after=` catch-up returns overlapping messages.
  - `reconcileMessages()` updates soft-deleted messages (`deletedAt !== null`) in place.
  - `POST /api/ideas/[id]/messages` called twice with the same `clientMessageId` returns the existing message cleanly (HTTP 200/201, zero duplicate insert, zero 500 error).
  - `DELETE /api/ideas/[id]/messages/[messageId]` allows sender and `super_admin`, rejects another `admin` or `developer` with `403 FORBIDDEN`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm vitest run tests/unit/chat-and-reconcile.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement chat API routes, `reconcile.ts`, and the 3 Supabase Realtime hooks**
  - `usePresence`: joins `nexus:presence`, tracks online users `Set<string>`.
  - `useNotifications`: subscribes to `nexus:notifications:${userId}`, tracks live unread count + toast trigger.
  - `useIdeaChat`: subscribes to `nexus:idea:${ideaId}` (`messages`, `message_attachments`, `ideas`, `read_receipts`, `typing` broadcast), handles `sendMessage`, `retryMessage`, `deleteMessage`, `loadOlder`, reconnect gap catch-up (`?after=`), throttled `emitTyping`, and debounced `markRead`.

- [ ] **Step 4: Run tests & typecheck to verify pass**
  Run: `pnpm vitest run tests/unit/chat-and-reconcile.test.ts && pnpm exec tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/app/api/ideas/[id]/messages src/app/api/ideas/[id]/read src/lib/chat/reconcile.ts src/hooks tests/unit/chat-and-reconcile.test.ts
  git commit -m "feat(chat): add idempotent chat APIs, read receipts, and Supabase Realtime hooks"
  ```

---

### Task 9: Super Admin API Routes (Users, Categories, Settings, Google Drive OAuth & Activity Logs)

**Files:**
- Create: `src/app/api/admin/users/route.ts`
- Create: `src/app/api/admin/users/[id]/route.ts`
- Create: `src/app/api/admin/users/[id]/suspend/route.ts`
- Create: `src/app/api/admin/users/[id]/reset-password/route.ts`
- Create: `src/app/api/admin/categories/route.ts`
- Create: `src/app/api/admin/categories/[id]/route.ts`
- Create: `src/app/api/admin/settings/route.ts`
- Create: `src/app/api/admin/settings/storage/test/route.ts`
- Create: `src/app/api/admin/settings/google-drive/oauth/start/route.ts`
- Create: `src/app/api/admin/settings/google-drive/oauth/callback/route.ts`
- Create: `src/app/api/admin/settings/google-drive/disconnect/route.ts`
- Create: `src/app/api/admin/activity-logs/route.ts`
- Test: `tests/unit/admin-api.test.ts`

**Interfaces:**
- Consumes: `src/lib/auth/session.ts` (`requireRole(['super_admin'])`), `src/lib/supabase/admin.ts`, `src/lib/settings/service.ts`, `src/lib/storage/factory.ts`, `src/lib/security/crypto.ts`, `src/lib/audit/logger.ts`
- Produces:
  - Complete Super Admin REST endpoints:
    - `POST /api/admin/users`: creates Supabase Auth user + `users` row with `must_change_password = true`, returns `{ user, temporaryPassword }` once.
    - `POST /api/admin/users/[id]/reset-password`: sets new temporary password + `must_change_password = true`, returns `{ temporaryPassword }` once.
    - `POST /api/admin/users/[id]/suspend`: toggles suspend/reactivate + Supabase Auth ban/unban (prevents suspending self).
    - `DELETE /api/admin/users/[id]`: soft-deletes `users`, bans Auth user, renames Auth email to `deleted+{id}@deleted.nexus.local` (prevents deleting self).
    - Google Drive OAuth 2.0 flow with signed CSRF `state` cookie, token exchange, encrypted refresh token persistence, and disconnect route.
    - `POST /api/admin/settings/storage/test`: runs `healthCheck()` on selected provider and returns structured diagnostic message.
    - `GET /api/admin/activity-logs`: filters by `action`, `actorId`, `from`, `to`, `q`, paginated.

- [ ] **Step 1: Write the failing tests in `tests/unit/admin-api.test.ts`**
  Assert:
  - Non-`super_admin` (`admin` / `developer`) receives `403 FORBIDDEN` on admin endpoints.
  - `generateTemporaryPassword()` produces ≥ 14-char strong password containing upper, lower, digit, and symbol.
  - Self-suspension and self-deletion are rejected with `400 CANNOT_MODIFY_SELF`.
  - OAuth callback rejects missing/mismatched CSRF `state` cookie with `400 INVALID_OAUTH_STATE`.
  - `buildDeletedAuthEmail(id)` returns `deleted+${id}@deleted.nexus.local`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm vitest run tests/unit/admin-api.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement helper `src/lib/admin/passwords.ts` and all 12 Super Admin API routes**
  Log every mutation (`user_created`, `user_updated`, `user_role_changed`, `user_suspended`, `user_reactivated`, `user_deleted`, `password_reset`, `category_updated`, `settings_updated`) to `activity_logs`.

- [ ] **Step 4: Run tests & typecheck to verify pass**
  Run: `pnpm vitest run tests/unit/admin-api.test.ts && pnpm exec tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/lib/admin src/app/api/admin tests/unit/admin-api.test.ts
  git commit -m "feat(admin): add user management, categories, storage settings, Drive OAuth, and audit log APIs"
  ```

---

### Task 10: Apple Design System Foundation, Navigation Shell, Shared UX Primitives & `/login`

**Files:**
- Create: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`
- Create: `src/components/providers/app-providers.tsx`
- Create: `src/components/ui/button.tsx`, `src/components/ui/card.tsx`, `src/components/ui/badge.tsx`, `src/components/ui/modal.tsx`, `src/components/ui/confirm-dialog.tsx`, `src/components/ui/toast.tsx`, `src/components/ui/skeleton.tsx`, `src/components/ui/empty-state.tsx`, `src/components/ui/avatar.tsx`, `src/components/ui/lightbox.tsx`
- Create: `src/components/upload/chunked-dropzone.tsx`
- Create: `src/components/layout/app-shell.tsx`, `src/components/layout/sidebar.tsx`, `src/components/layout/mobile-nav.tsx`
- Create: `src/app/(auth)/login/page.tsx`, `src/app/(app)/layout.tsx`
- Test: `tests/unit/ui-tokens-and-routes.test.ts`

**Interfaces:**
- Consumes: `src/types/domain.ts`, `src/hooks/use-presence.ts`, `src/hooks/use-notifications.ts`, `src/lib/upload/chunked-uploader.ts`
- Produces:
  - Reusable Apple-styled primitives (`Button`, `Card`, `StatusBadge`, `PriorityBadge`, `RoleBadge`, `Modal`, `ConfirmDialog`, `ToastProvider`/`useToast`, `Skeleton`, `EmptyState`, `UserAvatar` with online dot, `ImageLightbox`, `ChunkedDropzone`).
  - `AppProviders` context exposing `{ user, setUser, settings, onlineUserIds, unreadNotifications, refreshNotifications }`.
  - Responsive `AppShell` (frosted glass desktop sidebar + mobile drawer + mobile bottom nav + real-time notification toast popups) and `/login` page (zero signup link; shows clear setup checklist if Supabase env vars aren't configured yet).

- [ ] **Step 1: Write failing test in `tests/unit/ui-tokens-and-routes.test.ts`**
  Assert `src/app/globals.css` defines the exact Apple palette CSS tokens (`#F5F5F7`, `#FFFFFF`, `#007AFF`, `#1D1D1F`, `#86868B`, `#E5E5EA`), and `src/components/layout/sidebar.tsx` role navigation helper returns admin links ONLY for `super_admin`.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm vitest run tests/unit/ui-tokens-and-routes.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement Apple design tokens, UI primitives, `ChunkedDropzone` (drag & drop, multi-file chunk progress bar, pause/retry/remove, thumbnail preview), `AppShell`, and `/login`**
  Configure `Inter` + `Noto_Sans_Thai` in `src/app/layout.tsx`, Framer Motion smooth transitions, and `/` redirecting authenticated users to `/dashboard` (unauthenticated to `/login`).

- [ ] **Step 4: Run tests & typecheck to verify pass**
  Run: `pnpm vitest run tests/unit/ui-tokens-and-routes.test.ts && pnpm exec tsc --noEmit`
  Expected: PASS.

- [ ] **Step 5: Commit**
  ```bash
  git add src/app/globals.css src/app/layout.tsx src/app/page.tsx "src/app/(auth)" "src/app/(app)/layout.tsx" src/components tests/unit/ui-tokens-and-routes.test.ts
  git commit -m "feat(ui): build Apple design system primitives, chunked upload dropzone, app shell, and login page"
  ```

---

### Task 11: Dashboard, Ideas Explorer, My Ideas & Create Idea Pages

**Files:**
- Create: `src/components/ideas/rich-text-editor.tsx`
- Create: `src/components/ideas/idea-card.tsx`
- Create: `src/components/ideas/idea-list-row.tsx`
- Create: `src/components/ideas/idea-filters.tsx`
- Create: `src/components/ideas/idea-preview-modal.tsx`
- Create: `src/app/(app)/dashboard/page.tsx`
- Create: `src/app/(app)/ideas/page.tsx`
- Create: `src/app/(app)/my-ideas/page.tsx`
- Create: `src/app/(app)/ideas/create/page.tsx`

**Interfaces:**
- Consumes: UI primitives from Task 10, `ChunkedDropzone`, API routes from Tasks 5–7.
- Produces:
  - `/dashboard`: Welcome Header, 6 Apple KPI cards (`Total Ideas`, `Pending Requests`, `In Progress`, `Completed`, `Rejected`, `New Messages`), Recent Ideas, Recently Updated, Activity Timeline, Latest Conversations (clickable to `/ideas/[id]`).
  - `/ideas`: Live search (Title & Description), filters (Category, Status, Priority, Developer), sort (Latest, Oldest, Priority), **List View / Card View toggle**, pagination, skeleton/empty/error states.
  - `/my-ideas`: Personal submissions ("ข้อเสนอของฉัน") + Developer tab ("ที่ได้รับมอบหมาย"), List/Card toggle.
  - `/ideas/create`: TipTap Rich Text Editor, Category & Priority selectors, `ChunkedDropzone` with progress & pre-submit image previews/remove, **Pre-Submit Preview Modal**, submit → redirect to `/ideas/[id]`.

- [ ] **Step 1: Implement TipTap `RichTextEditor`, `IdeaCard`, `IdeaListRow`, `IdeaFilters`, and `IdeaPreviewModal`**
  Ensure every button performs a real action, keyboard accessibility is clean, and Apple minimalism is maintained (no harsh gradients or heavy shadows).

- [ ] **Step 2: Implement `/dashboard`, `/ideas`, `/my-ideas`, and `/ideas/create`**
  Wire every section strictly to live API endpoints (`/api/dashboard`, `/api/ideas`, `/api/categories`, `/api/users/directory`) with skeleton loaders, error banners + Retry buttons, and empty states.

- [ ] **Step 3: Run typecheck & test suite**
  Run: `pnpm exec tsc --noEmit && pnpm vitest run`
  Expected: PASS with 0 errors.

- [ ] **Step 4: Commit**
  ```bash
  git add src/components/ideas "src/app/(app)/dashboard" "src/app/(app)/ideas/page.tsx" "src/app/(app)/ideas/create" "src/app/(app)/my-ideas"
  git commit -m "feat(pages): implement dashboard, ideas explorer, my-ideas, and create idea with rich editor"
  ```

---

### Task 12: Idea Detail + Real-Time Chat Workspace, Notifications, Profile, Super Admin Pages & README

**Files:**
- Create: `src/components/chat/idea-chat-panel.tsx`
- Create: `src/components/chat/message-bubble.tsx`
- Create: `src/components/chat/emoji-popover.tsx`
- Create: `src/components/chat/mention-popover.tsx`
- Create: `src/components/ideas/developer-triage-panel.tsx`
- Create: `src/components/ideas/status-history-list.tsx`
- Create: `src/app/(app)/ideas/[id]/page.tsx`
- Create: `src/app/(app)/notifications/page.tsx`
- Create: `src/app/(app)/profile/page.tsx`
- Create: `src/app/(app)/admin/users/page.tsx`
- Create: `src/app/(app)/admin/settings/page.tsx`
- Create: `src/app/(app)/admin/activity-logs/page.tsx`
- Create: `README.md`

**Interfaces:**
- Consumes: All hooks (`useIdeaChat`, `usePresence`, `useNotifications`), all UI primitives (`ChunkedDropzone`, `ImageLightbox`, `Modal`, `ConfirmDialog`), all API routes from Tasks 5–9.
- Produces:
  - `/ideas/[id]`: Full detail header, attachments Lightbox, Developer Triage Panel (8-status selector with mandatory reason on `Rejected`, developer multi-assign, resolution notes + post-fix chunked image upload), Status History timeline, and full Real-Time Chat Panel (own right-aligned `#007AFF` bubbles, Admin/Dev badges, presence dot, typing indicator, read receipts, Enter/Shift+Enter, emoji picker, `@mention` autocomplete, chunked multi-image upload with preview, infinite scroll upward, floating "ข้อความใหม่ ↓" pill, delivery states `sending`/`sent`/`failed`+Retry, soft-delete button for owner/Super Admin, reconnect banner).
  - `/notifications`: Real-time notification feed (All/Unread filter, Mark all read, click-through to `/ideas/[id]`).
  - `/profile`: Display name/username edit, avatar chunked upload, password change form (with prominent forced-change banner when `must_change_password = true`).
  - `/admin/users`: Super Admin user table, Create User modal (one-time copyable temp password display), Edit/Role modal, Suspend/Reactivate confirm dialog, Soft-Delete confirm dialog, Reset Password modal, per-user recent activity drawer.
  - `/admin/settings`: Workspace name, `admins_can_view_all_ideas`, Storage Provider switcher (`Supabase Storage` vs `Google Drive`), Google Drive Auth Mode (`OAuth 2.0` with "เชื่อมต่อ Google Drive" / "ยกเลิกการเชื่อมต่อ" OR `Service Account JSON`), Folder ID, **"ทดสอบการเชื่อมต่อ (Test Connection)"** button, Google Drive chunk size (1–4 MB), max file size & MIME settings, Category Manager CRUD.
  - `/admin/activity-logs`: Filterable audit log table (Action, Actor, Date range, Search) with expandable JSON details.
  - `README.md`: Complete installation guide (Supabase setup, disabling public signup, running migrations, seeding Super Admin, configuring Google Drive OAuth 2.0 & Service Account, Vercel/VPS deployment, testing).

- [ ] **Step 1: Implement Chat components (`idea-chat-panel.tsx`, `message-bubble.tsx`, `emoji-popover.tsx`, `mention-popover.tsx`) and Triage components (`developer-triage-panel.tsx`, `status-history-list.tsx`)**

- [ ] **Step 2: Implement `/ideas/[id]`, `/notifications`, `/profile`, `/admin/users`, `/admin/settings`, `/admin/activity-logs`**
  Ensure every single button, filter, modal, confirmation dialog, and upload action connects to its live API route with full loading/error/empty states.

- [ ] **Step 3: Write comprehensive `README.md`**
  Include exact Supabase setup instructions, migration steps, `.env` reference (including generating `SETTINGS_ENCRYPTION_KEY`), `pnpm seed:admin`, Google Drive OAuth 2.0 & Shared Drive Service Account setup guides, and deployment instructions.

- [ ] **Step 4: Run complete end-to-end verification suite**
  Run:
  ```bash
  pnpm vitest run
  pnpm exec tsc --noEmit
  pnpm build
  ```
  Expected: All unit & integration tests PASS, 0 TypeScript errors, Next.js production build succeeds with all 11 pages and all API routes compiled cleanly.

- [ ] **Step 5: Commit**
  ```bash
  git add src/components/chat src/components/ideas/developer-triage-panel.tsx src/components/ideas/status-history-list.tsx "src/app/(app)/ideas/[id]" "src/app/(app)/notifications" "src/app/(app)/profile" "src/app/(app)/admin" README.md
  git commit -m "feat(app): complete idea detail real-time chat, notifications, profile, admin panels, and README"
  ```
