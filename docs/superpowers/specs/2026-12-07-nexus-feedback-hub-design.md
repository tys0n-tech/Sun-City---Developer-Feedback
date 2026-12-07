# NEXUS – Developer Feedback Hub: System Design Specification

**Date:** 2026-12-07  
**Project Workspace:** `c:\Projest\IAP`  
**Status:** Ready for Approval

---

## 1. Intent & Why

**NEXUS – Developer Feedback Hub** is a private internal collaboration platform for a FiveM server team. Admins submit structured ideas, feature requests, and bug reports with screenshots; Developers triage, assign owners, update lifecycle statuses, attach post-fix visual proof, and collaborate directly with Admins in real-time chat; Super Admins govern membership, roles, storage settings, categories, and audit logs.

The platform replaces scattered chat messages and clunky admin templates with a single calm, Apple-inspired workspace built for long-term operational reliability, strict private access control, and real-time communication.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Strictly Private Access:** Zero public registration. Only Super Admins can provision, modify, suspend, delete, or reset user accounts (using one-time temporary passwords with forced password change on next login—no external SMTP required).
- **True Real-Time Collaboration:** Instant messaging per idea without page reloads, including online/offline presence, typing indicators, read receipts, message delivery states, deduplication, reconnect catch-up, and multi-image attachments with Lightbox.
- **Structured Idea Lifecycle:** Complete 8-status workflow (`submitted`, `under_review`, `approved`, `in_progress`, `testing`, `completed`, `rejected`, `on_hold`), developer assignment, resolution notes, post-fix attachments, and full immutable status history.
- **Pluggable Storage + Chunked Resumable Uploads:** Support both **Supabase Storage** and **Google Drive** (supporting BOTH **OAuth 2.0** for personal `@gmail.com` / My Drive AND **Service Account JSON** for Google Workspace Shared Drive), switchable and configurable by Super Admin in `/admin/settings`, with chunked/resumable uploads, progress bars, retry/resume, and serverless-safe operation.
- **Apple-Inspired Design System:** Clean, restrained, tactile UI across all 11 required routes, responsive on Desktop, Tablet, and Mobile.
- **Production-Grade Security & Auditability:** Dual-layer RBAC (PostgreSQL RLS + Next.js server-side authorization), magic-byte upload validation, server-side HTML sanitization, rate limiting, and comprehensive activity logging.

### Non-Goals
- Public user registration, self-service signup, email invite links/SMTP flows, or external OAuth user login for NEXUS accounts.
- Direct FiveM game server RCON / txAdmin integration (no FiveM server assumptions; categories and workspace display name remain customizable in `/admin/settings`).
- Client-side Google Drive Picker or embedding external Drive links (Google Drive is strictly a backend storage provider configured by Super Admin).
- Storage-level split-and-reassemble across multiple objects (chunking is used strictly for resumable chunked uploading into a single final object in Supabase Storage or Google Drive).
- Chat message editing in v1 (`edited_at` column is retained for future extensibility).
- Mock data masquerading as a live backend.

### Anti-Goals
- Generic dashboard template aesthetics, heavy drop shadows, loud gradients, or distracting motion.
- Non-functional placeholder buttons or unimplemented states.
- Making Google Drive files publicly readable ("anyone with link"); all private attachments must pass authenticated RBAC checks.
- Fake real-time built on full-page refreshes or naive interval polling.

---

## 3. Environment & Constraints

- **Workspace:** `c:\Projest\IAP` is currently empty (greenfield Next.js application).
- **Local Tooling:** Node.js v24, npm, pnpm, and Git are available locally; **PostgreSQL and Docker are not installed locally**.
- **Deployment Targets:** Must run cleanly on both **Vercel** (serverless, 4.5 MB API request body cap) and a **Node.js VPS** using environment variables and reproducible Supabase SQL migrations.
- **Initial Setup Without Live Credentials:** Because live Supabase and Google Drive credentials may be connected after scaffolding, the codebase must include:
  - Complete SQL migrations in `supabase/migrations/` (tables, indexes, RLS policies, triggers, publication setup, default seed data).
  - A bootstrap CLI script (`scripts/seed-super-admin.ts`) to create the initial Super Admin account via `SUPABASE_SERVICE_ROLE_KEY`.
  - A clear setup/configuration guide (`README.md`) and `.env.example`.
  - Automated unit and integration tests (Vitest) verifying all core domain logic, RBAC checks, storage adapters, chunking state machine, mention parser, validation schemas, and API handlers independently of live credentials.

---

## 4. Approaches Considered

### Approach 1: Next.js App Router (Full-Stack) + Supabase Native Realtime + Unified Chunked Upload *(Selected)*
- **Architecture:** Single Next.js (App Router, TypeScript) codebase with API Route Handlers for validated mutations, RBAC enforcement, activity logging, and Google Drive chunk proxying; Supabase provides PostgreSQL, Auth (`@supabase/ssr`), RLS, Storage (with native TUS resumable uploads), and Realtime (`Postgres Changes`, `Presence`, `Broadcast`).
- **Trade-offs:** Single deployable unit (works on Vercel or VPS), zero separate WebSocket server to operate, native Supabase security model. Google Drive uploads pass 2 MB chunks through Next.js API routes (safely under Vercel's 4.5 MB cap), adding slight API bandwidth compared to direct browser-to-Drive uploads while keeping OAuth refresh tokens and Service Account keys completely server-side.

### Approach 2: Next.js Frontend + Separate Node.js Worker (Socket.IO + Disk Chunk Buffer) + Supabase DB Only *(Rejected)*
- **Architecture:** Separate persistent Express/Fastify + Socket.IO server buffering upload chunks to local disk before forwarding to Supabase/Google Drive.
- **Trade-offs:** Allows arbitrary disk buffering for multi-GB files, but requires operating two services, breaks Vercel-only deployment, duplicates session/RBAC verification across services, and discards Supabase Auth/Realtime capabilities already chosen by the user.

**Decision:** User selected **Approach 1**.

---

## 5. Architecture Overview

```
Browser (Next.js React Client + Framer Motion + TipTap + Chunked Uploader)
  │
  ├── HTTP (Standard @supabase/ssr Session Cookies) ──▶ Next.js Middleware (Auth, Active & Password-Change Guard)
  │                                                         │
  │                                                         ▼
  │                                                  Next.js API Route Handlers (server-verified via auth.getUser())
  │                                                    ├── Zod Input Validation & HTML Sanitization
  │                                                    ├── Role & Ownership RBAC Checks
  │                                                    ├── Service-Role Admin Operations (Users/Settings)
  │                                                    ├── Activity Logger & Notification Dispatcher
  │                                                    └── Storage Service (Adapter Pattern)
  │                                                          ├── Supabase Storage Provider (6 MB Direct TUS / Signed URL)
  │                                                          └── Google Drive Provider (OAuth 2.0 or Service Account,
  │                                                                2 MB Proxied Resumable v3 API + Auth Stream Proxy)
  │
  ├── Direct TUS Chunked Upload (6 MB chunks when provider = supabase) ──▶ Supabase Storage
  │
  └── WebSocket (Authenticated via @supabase/ssr browser client) ──▶ Supabase Realtime
                                                                        ├── nexus:presence (Online / Offline)
                                                                        ├── nexus:notifications:{userId} (Postgres Changes)
                                                                        └── nexus:idea:{ideaId} (Messages, Status, Read Receipts, Typing)
```

---

## 6. Security, Authentication & RBAC

### Authentication & Session Management
- **Provider:** Supabase Auth (Email + Password) with `@supabase/ssr`.
  - *Architect's Call:* Uses standard `@supabase/ssr` session cookies (`Secure; SameSite=Lax`, non-`HttpOnly`) so `createBrowserClient` natively authenticates Supabase Realtime WebSockets without custom token-bridge plumbing. Every server API route verifies identity via `supabase.auth.getUser()` (server-side JWT validation against Supabase Auth), backed by strict HTML sanitization, CSP headers, and PostgreSQL RLS.
- **No Public Registration:** No `/register` route or signup button. Supabase project configuration documents disabling public signup (`enable_signup = false`).
- **Temporary Passwords & Forced Password Change (User Decision 2A):**
  - When Super Admin creates a user (`POST /api/admin/users`) or resets a password (`POST /api/admin/users/[id]/reset-password`), the server sets a secure generated (or Super Admin–specified) **one-time temporary password**, sets `users.must_change_password = true`, and returns the plaintext temporary password **once** in the API response so Super Admin can copy and deliver it out-of-band (e.g. Discord).
  - Middleware intercepts any authenticated user with `must_change_password = true` and redirects all app routes to `/profile?forcePasswordChange=1` (allowing only `/profile` and `/api/profile/password` + `/api/auth/logout` until changed). Changing the password clears `must_change_password = false` and logs `password_changed`.
- **Login/Logout Endpoints:**
  - `POST /api/auth/login`: Validates email/password via Zod, enforces sliding-window rate limit, signs in via Supabase Auth, verifies `users.is_active === true && users.deleted_at === null` (immediately signs out if suspended/deleted), updates `last_seen_at`, and records `login` in `activity_logs`.
  - `POST /api/auth/logout`: Clears session cookies and records `logout` in `activity_logs`.
- **Account Suspension vs. Deletion (*Architect's Call*):**
  - **Suspend (`POST /api/admin/users/[id]/suspend`):** Reversible. Sets `users.is_active = false`, `users.suspended_at = now()`, and bans the user in Supabase Auth (`ban_duration: '876000h'`) so active refresh tokens are invalidated. Original email/username stay reserved. Reactivating clears `suspended_at`, sets `is_active = true`, and lifts the Auth ban (`ban_duration: 'none'`).
  - **Delete (`DELETE /api/admin/users/[id]`):** Permanent **soft-delete** (never hard-deletes rows referenced by historical ideas/messages/logs). Sets `users.deleted_at = now()`, `is_active = false`, `suspended_at = now()`, bans the user in `auth.users`, AND renames their `auth.users` email to `deleted+{uuid}@deleted.nexus.local` so the original email/username are released for future reuse via partial unique indexes (`WHERE deleted_at IS NULL`). Historical content displays `"{display_name} (บัญชีถูกลบ)"`.

### Role-Based Access Control (RBAC)
Three roles stored in `roles` (`admin`, `developer`, `super_admin`) and referenced by `users.role_id`:

| Capability | Admin | Developer | Super Admin |
|---|---|---|---|
| View own ideas (`/my-ideas`) | Yes | Yes | Yes |
| View all ideas (`/ideas`) | Configurable via `admins_can_view_all_ideas` (Default: **Yes** — *Architect's Call*) | Yes | Yes |
| Create idea & upload initial attachments | Yes | Yes | Yes |
| Edit / soft-delete own idea | Only while status = `submitted` | Only while status = `submitted` | Anytime (any idea) |
| Change idea status & add status note | No | Yes | Yes |
| Assign / unassign developers | No | Yes | Yes |
| Add resolution notes & post-fix attachments | No | Yes | Yes |
| Send & read chat messages on accessible ideas | Yes | Yes | Yes |
| Soft-delete chat message (*Architect's Call*) | Own messages only | Own messages only | Any message |
| Manage users (create/edit/role/suspend/delete/reset) | No | No | Yes |
| Manage categories & system/storage settings | No | No | Yes |
| View Activity Logs (`/admin/activity-logs`) | No | No | Yes |

### Idea Status Workflow Rules (*Architect's Call*)
- Developers and Super Admins may transition an idea freely between any of the 8 statuses (`submitted`, `under_review`, `approved`, `in_progress`, `testing`, `completed`, `rejected`, `on_hold`), including reopening `completed` or `rejected` items.
- Every transition writes an immutable row in `idea_status_history` and `activity_logs`.
- A transition `note` is **required** when setting status to `rejected` (minimum 5 characters) and optional for all other transitions.
- Chat remains **open** on all statuses (including `completed` and `rejected`) so Admins can verify fixes in-game or report follow-ups without needing a separate ticket.

### Input, Upload & Secret Security
- **Validation:** Zod schemas shared between client forms and API routes.
- **XSS Prevention:** Rich text is authored via TipTap and sanitized server-side with `sanitize-html` using a strict allowlist (`p`, `br`, `strong`, `em`, `u`, `s`, `code`, `pre`, `blockquote`, `ul`, `ol`, `li`, `h2`, `h3`, `a[href,target,rel]`). Plain text is extracted into `description_text` for search.
- **SQL Injection Prevention:** 100% parameterized Supabase queries / PostgreSQL functions; zero raw string SQL interpolation.
- **Upload Validation:** Server validates file extension, MIME type against `system_settings.allowed_mime_types`, max file size against `system_settings.max_file_size_mb`, and **magic bytes** (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF....WEBP`, GIF `GIF87a`/`GIF89a`).
- **Encrypted Secrets:** Google Drive credentials stored via `/admin/settings` (either OAuth 2.0 Client Secret + Refresh Token OR Service Account JSON) are encrypted at rest with **AES-256-GCM** using `SETTINGS_ENCRYPTION_KEY` (32-byte hex env var) and never returned in plaintext to the browser.

---

## 7. Database Schema (PostgreSQL / Supabase)

All 12 required domain tables plus `system_settings` and `upload_sessions`. Every table uses UUID primary keys (`gen_random_uuid()`), foreign keys with referential integrity, timestamps (`TIMESTAMPTZ`), soft deletes (`deleted_at`) where appropriate, and RLS enabled.

### Core Tables

1. **`roles`**
   - `id` UUID PK, `slug` TEXT UNIQUE NOT NULL (`'admin'`, `'developer'`, `'super_admin'`), `name` TEXT NOT NULL, `description` TEXT, `created_at` TIMESTAMPTZ.
2. **`users`** (extends `auth.users`)
   - `id` UUID PK REFERENCES `auth.users(id)` ON DELETE RESTRICT
   - `email` TEXT NOT NULL (partial unique index `WHERE deleted_at IS NULL`)
   - `username` TEXT NOT NULL (lowercase alphanumeric + underscore, partial unique index `WHERE deleted_at IS NULL`)
   - `display_name` TEXT NOT NULL
   - `avatar_url` TEXT
   - `role_id` UUID NOT NULL REFERENCES `roles(id)`
   - `is_active` BOOLEAN NOT NULL DEFAULT true
   - `must_change_password` BOOLEAN NOT NULL DEFAULT false
   - `suspended_at` TIMESTAMPTZ
   - `last_seen_at` TIMESTAMPTZ
   - `created_by` UUID REFERENCES `users(id)`
   - `created_at`, `updated_at`, `deleted_at` TIMESTAMPTZ
3. **`categories`**
   - `id` UUID PK, `slug` TEXT UNIQUE NOT NULL, `name` TEXT NOT NULL, `description` TEXT, `color` TEXT NOT NULL DEFAULT `'#007AFF'`, `icon` TEXT NOT NULL DEFAULT `'Folder'`, `sort_order` INT NOT NULL DEFAULT 0, `is_active` BOOLEAN NOT NULL DEFAULT true, `created_at`, `updated_at`, `deleted_at` TIMESTAMPTZ
   - Seeded with: `Feature Request`, `Bug Report`, `UI/UX Improvement`, `Gameplay System`, `Job System`, `Vehicle System`, `Economy System`, `Security`, `Other`.
4. **`ideas`**
   - `id` UUID PK
   - `idea_number` BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE (formatted in UI as `NX-0001`)
   - `title` TEXT NOT NULL
   - `description_html` TEXT NOT NULL
   - `description_text` TEXT NOT NULL (plain text for search)
   - `category_id` UUID NOT NULL REFERENCES `categories(id)`
   - `priority` ENUM `idea_priority` (`'low'`, `'normal'`, `'high'`, `'critical'`) NOT NULL DEFAULT `'normal'`
   - `status` ENUM `idea_status` (`'submitted'`, `'under_review'`, `'approved'`, `'in_progress'`, `'testing'`, `'completed'`, `'rejected'`, `'on_hold'`) NOT NULL DEFAULT `'submitted'`
   - `resolution_notes` TEXT
   - `created_by` UUID NOT NULL REFERENCES `users(id)`
   - `message_count` INT NOT NULL DEFAULT 0
   - `last_message_at` TIMESTAMPTZ
   - `created_at`, `updated_at`, `deleted_at` TIMESTAMPTZ
5. **`idea_attachments`**
   - `id` UUID PK, `idea_id` UUID NOT NULL REFERENCES `ideas(id)` ON DELETE CASCADE
   - `uploaded_by` UUID NOT NULL REFERENCES `users(id)`
   - `attachment_kind` ENUM `attachment_kind` (`'initial'`, `'resolution'`) NOT NULL DEFAULT `'initial'`
   - `storage_provider` ENUM `storage_provider_type` (`'supabase'`, `'google_drive'`) NOT NULL
   - `storage_key` TEXT NOT NULL (Supabase object path or Google Drive file ID)
   - `file_name` TEXT NOT NULL, `mime_type` TEXT NOT NULL, `file_size` BIGINT NOT NULL
   - `width` INT, `height` INT, `checksum_sha256` TEXT
   - `created_at`, `deleted_at` TIMESTAMPTZ
6. **`idea_assignments`**
   - `id` UUID PK, `idea_id` UUID NOT NULL REFERENCES `ideas(id)` ON DELETE CASCADE
   - `developer_id` UUID NOT NULL REFERENCES `users(id)`
   - `assigned_by` UUID NOT NULL REFERENCES `users(id)`
   - `is_active` BOOLEAN NOT NULL DEFAULT true
   - `assigned_at` TIMESTAMPTZ NOT NULL DEFAULT now()
   - `unassigned_at` TIMESTAMPTZ
   - Partial unique index: `UNIQUE (idea_id, developer_id) WHERE is_active = true`
7. **`idea_status_history`**
   - `id` UUID PK, `idea_id` UUID NOT NULL REFERENCES `ideas(id)` ON DELETE CASCADE
   - `from_status` `idea_status` (nullable for initial creation)
   - `to_status` `idea_status` NOT NULL
   - `changed_by` UUID NOT NULL REFERENCES `users(id)`
   - `note` TEXT
   - `created_at` TIMESTAMPTZ NOT NULL DEFAULT now()
8. **`messages`**
   - `id` UUID PK, `idea_id` UUID NOT NULL REFERENCES `ideas(id)` ON DELETE CASCADE
   - `sender_id` UUID NOT NULL REFERENCES `users(id)`
   - `client_message_id` UUID NOT NULL
   - `content` TEXT NOT NULL DEFAULT `''`
   - `mentioned_user_ids` UUID[] NOT NULL DEFAULT `'{}'`
   - `edited_at` TIMESTAMPTZ (reserved for future v2 editing)
   - `created_at`, `updated_at`, `deleted_at` TIMESTAMPTZ
   - `UNIQUE (sender_id, client_message_id)` for idempotent deduplication
9. **`message_attachments`**
   - `id` UUID PK, `message_id` UUID NOT NULL REFERENCES `messages(id)` ON DELETE CASCADE
   - `idea_id` UUID NOT NULL REFERENCES `ideas(id)` ON DELETE CASCADE
   - `uploaded_by` UUID NOT NULL REFERENCES `users(id)`
   - `storage_provider` `storage_provider_type` NOT NULL
   - `storage_key` TEXT NOT NULL
   - `file_name` TEXT NOT NULL, `mime_type` TEXT NOT NULL, `file_size` BIGINT NOT NULL
   - `width` INT, `height` INT, `checksum_sha256` TEXT
   - `created_at`, `deleted_at` TIMESTAMPTZ
10. **`read_receipts`**
    - `id` UUID PK, `idea_id` UUID NOT NULL REFERENCES `ideas(id)` ON DELETE CASCADE
    - `user_id` UUID NOT NULL REFERENCES `users(id)` ON DELETE CASCADE
    - `last_read_message_id` UUID REFERENCES `messages(id)` ON DELETE SET NULL
    - `last_read_at` TIMESTAMPTZ NOT NULL DEFAULT now()
    - `updated_at` TIMESTAMPTZ NOT NULL DEFAULT now()
    - `UNIQUE (idea_id, user_id)` (high-water mark per user per thread)
11. **`notifications`**
    - `id` UUID PK, `recipient_id` UUID NOT NULL REFERENCES `users(id)` ON DELETE CASCADE
    - `actor_id` UUID REFERENCES `users(id)` ON DELETE SET NULL
    - `idea_id` UUID REFERENCES `ideas(id)` ON DELETE CASCADE
    - `message_id` UUID REFERENCES `messages(id)` ON DELETE CASCADE
    - `type` ENUM `notification_type` (`'new_idea'`, `'developer_reply'`, `'new_message'`, `'status_changed'`, `'assigned'`, `'mention'`) NOT NULL
    - `title` TEXT NOT NULL, `body` TEXT NOT NULL
    - `is_read` BOOLEAN NOT NULL DEFAULT false, `read_at` TIMESTAMPTZ
    - `created_at` TIMESTAMPTZ NOT NULL DEFAULT now()
12. **`activity_logs`**
    - `id` UUID PK, `actor_id` UUID REFERENCES `users(id)` ON DELETE SET NULL
    - `action` TEXT NOT NULL (`login`, `logout`, `create_idea`, `edit_idea`, `delete_idea`, `send_message`, `delete_message`, `upload_attachment`, `change_status`, `assign_developer`, `user_created`, `user_updated`, `user_role_changed`, `user_suspended`, `user_reactivated`, `user_deleted`, `password_reset`, `password_changed`, `category_updated`, `settings_updated`)
    - `target_type` TEXT, `target_id` UUID
    - `metadata` JSONB NOT NULL DEFAULT `'{}'::jsonb`
    - `ip_address` TEXT, `user_agent` TEXT
    - `created_at` TIMESTAMPTZ NOT NULL DEFAULT now()

### Supporting System Tables

13. **`system_settings`**
    - `key` TEXT PK, `value` JSONB NOT NULL, `is_secret` BOOLEAN NOT NULL DEFAULT false, `updated_by` UUID REFERENCES `users(id)`, `updated_at` TIMESTAMPTZ NOT NULL DEFAULT now()
    - Default keys:
      - `workspace_name`: `"NEXUS – Developer Feedback Hub"`
      - `admins_can_view_all_ideas`: `true`
      - `storage_provider`: `"supabase"` (`"supabase"` | `"google_drive"`)
      - `storage_fallback_enabled`: `true`
      - `google_drive_auth_mode`: `"oauth"` (`"oauth"` | `"service_account"`)
      - `google_drive_folder_id`: `""`
      - `google_drive_oauth_client_id`: `""`
      - `google_drive_oauth_client_secret_enc`: `null` (`is_secret = true`)
      - `google_drive_oauth_refresh_token_enc`: `null` (`is_secret = true`)
      - `google_drive_oauth_account_email`: `""`
      - `google_drive_service_account_enc`: `null` (`is_secret = true`)
      - `google_drive_chunk_size_bytes`: `2097152` (2 MB, configurable 1–4 MB, exact multiple of 256 KB)
      - `max_file_size_mb`: `25`
      - `allowed_mime_types`: `["image/jpeg", "image/png", "image/webp", "image/gif"]`
14. **`upload_sessions`**
    - `id` UUID PK, `user_id` UUID NOT NULL REFERENCES `users(id)` ON DELETE CASCADE
    - `context` ENUM `upload_context` (`'idea'`, `'idea_resolution'`, `'message'`, `'avatar'`) NOT NULL
    - `idea_id` UUID REFERENCES `ideas(id)` ON DELETE CASCADE
    - `storage_provider` `storage_provider_type` NOT NULL
    - `file_name` TEXT NOT NULL, `mime_type` TEXT NOT NULL
    - `total_size` BIGINT NOT NULL, `chunk_size` INT NOT NULL, `uploaded_bytes` BIGINT NOT NULL DEFAULT 0
    - `external_session_uri` TEXT (Google Drive resumable URI)
    - `storage_key` TEXT (Supabase object path or resulting Google Drive `fileId`)
    - `width` INT, `height` INT
    - `status` ENUM `upload_session_status` (`'initiated'`, `'uploading'`, `'completed'`, `'consumed'`, `'failed'`, `'expired'`) NOT NULL DEFAULT `'initiated'`
    - `expires_at` TIMESTAMPTZ NOT NULL DEFAULT now() + interval '2 hours'
    - `created_at`, `updated_at` TIMESTAMPTZ

### Key Indexes, Triggers & RLS Helpers
- `ideas_search_idx`: GIN `to_tsvector('simple', coalesce(title,'') || ' ' || coalesce(description_text,''))` plus `pg_trgm` GIN indexes on `title` and `description_text` (ensures Thai & English substring search work accurately).
- `ideas_status_priority_created_idx`: `(status, priority, created_at DESC) WHERE deleted_at IS NULL`.
- `messages_idea_created_idx`: `(idea_id, created_at DESC) WHERE deleted_at IS NULL`.
- `notifications_recipient_unread_idx`: `(recipient_id, is_read, created_at DESC)`.
- `activity_logs_created_idx`: `(created_at DESC)`, `(actor_id, created_at DESC)`, `(action)`.
- Trigger `trg_messages_counter`: updates `ideas.message_count` and `ideas.last_message_at` on message insert.
- Trigger `trg_updated_at`: maintains `updated_at` across mutable tables.
- Helper SQL functions (`SECURITY DEFINER`, `SET search_path = public`):
  - `current_user_role()` → returns active user's role slug (`admin`/`developer`/`super_admin`) or `NULL` if suspended/deleted.
  - `can_access_idea(target_idea_id UUID)` → centralizes idea visibility rule for RLS across `ideas`, `idea_attachments`, `messages`, `message_attachments`, `read_receipts`, `idea_status_history`, and `idea_assignments`.
  - RLS on `users` allows authenticated users to read active **and** soft-deleted author stubs (`id`, `display_name`, `username`, `avatar_url`, `role_id`, `deleted_at`) so historical ideas/messages never break joins.

---

## 8. Pluggable Storage & Chunked / Resumable Upload Design

### Provider Abstraction (`src/lib/storage/`)

1. **`SupabaseStorageProvider`** (Private bucket: `nexus-attachments`)
   - **Chunked Resumable Upload (*Architect's Call*):** Uses hosted Supabase Storage's native **TUS Resumable Upload** endpoint (`/storage/v1/upload/resumable`) with Supabase's mandatory **6 MB (`6,291,456` bytes)** chunk size (S3 multipart minimum).
   - `POST /api/uploads/init` generates a unique object path (`{context}/{userId}/{sessionId}-{sanitizedName}`), creates an `upload_sessions` record, and returns `{ uploadMode: 'tus', tusEndpoint, bucketName, objectName, chunkSize: 6291456 }`.
   - Client uploads directly via `tus-js-client` (with authenticated user JWT, progress %, pause/resume, automatic retry backoff).
   - `POST /api/uploads/[sessionId]/complete` verifies the uploaded object exists, checks exact size, reads the first 16 bytes via authenticated download to verify **magic bytes** (immediately deleting the object and failing if spoofed!), and marks `upload_sessions.status = 'completed'`.

2. **`GoogleDriveStorageProvider`** (User Decision 1C — Dual Auth Modes)
   - Supports **both** Google Drive authentication modes selectable in `/admin/settings` (or configured via `.env`):
     - **Mode 1: OAuth 2.0 (for Personal `@gmail.com` / My Drive or Workspace My Drive):**
       - Super Admin enters OAuth Client ID + Client Secret (or configures via env vars) and clicks **"เชื่อมต่อ Google Drive"**.
       - `GET /api/admin/settings/google-drive/oauth/start` generates a CSRF-protected `state` token (stored in signed cookie) and redirects to Google OAuth consent screen (`scope=https://www.googleapis.com/auth/drive.file`, `access_type=offline`, `prompt=consent`).
       - `GET /api/admin/settings/google-drive/oauth/callback` exchanges `code` for `refresh_token`, fetches connected Google email, encrypts `refresh_token` with AES-256-GCM into `system_settings`, and redirects back to `/admin/settings?drive=connected`.
       - Server exchanges `refresh_token` for short-lived `access_token` automatically (cached in memory until expiry).
     - **Mode 2: Service Account (for Google Workspace Shared Drive):**
       - Super Admin uploads/pastes Service Account JSON (encrypted at rest) + Shared Drive Folder ID (or configures via env vars).
       - Server signs RS256 JWT using native Node WebCrypto (`crypto.subtle`) to obtain short-lived Google OAuth access token.
   - **Chunked Resumable Upload (Google Drive Resumable API v3):**
     - `POST /api/uploads/init` initiates a Drive resumable upload session (`POST https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true`) into the configured `google_drive_folder_id` and stores the returned `Location` URI in `upload_sessions.external_session_uri`.
     - Client slices `File` into chunks of `google_drive_chunk_size_bytes` (default **2 MB = `2,097,152` bytes**, configurable 1–4 MB in `/admin/settings`, enforced as an exact multiple of `262,144` bytes per Google Drive API rules & safely below Vercel's 4.5 MB cap).
     - Client uploads each chunk via `PUT /api/uploads/[sessionId]/chunk` with `Content-Range: bytes {start}-{end}/{total}`.
     - On **chunk 0**, server validates **magic bytes BEFORE forwarding** to Google Drive; spoofed files are rejected immediately before a single byte hits Drive.
     - Server streams each chunk to `external_session_uri` with `Content-Range`. Drive returns `308 Resume Incomplete` until the final chunk, when Drive returns `200 OK` with `{ id: "<driveFileId>" }`. Server persists `uploaded_bytes` after each chunk and marks `status = 'completed'` with `storage_key = driveFileId` upon completion.
     - **Resume / Recovery:** On network drop, client queries `GET /api/uploads/[sessionId]/status`; server probes Google Drive (`PUT external_session_uri`, `Content-Range: bytes */{total}`), syncs confirmed byte offset, and client resumes from the exact next chunk with exponential backoff + manual Retry button.
   - **Fallback & Health Check:**
     - If active provider is `google_drive`, `storage_fallback_enabled` is `true`, and `init` fails (e.g. token revoked, quota full), server falls back to `supabase` seamlessly and logs a warning.
     - `POST /api/admin/settings/storage/test` verifies active storage connectivity and folder write/metadata access (specifically detecting Personal Drive vs Shared Drive quota errors when testing Service Account mode!).

### Private Attachment Retrieval
- Every image URL in UI routes through `/api/attachments/{kind}/{attachmentId}` (`kind` = `idea` | `message`) or `/api/avatars/{userId}`.
- Verifies authentication and `can_access_idea` RBAC:
  - `supabase`: redirects to a 60-second signed Supabase Storage URL (or streams).
  - `google_drive`: fetches authenticated media stream (`GET https://www.googleapis.com/drive/v3/files/{fileId}?alt=media&supportsAllDrives=true`) and streams to browser with `Content-Type`, `Content-Disposition: inline`, and `Cache-Control: private, max-age=3600`.
- Switching providers never breaks older attachments because each attachment row records its own `storage_provider` and `storage_key`.

---

## 9. Real-Time Chat, Presence & Notifications

### Supabase Realtime Channels
1. **`nexus:presence` (Global):** Tracks online users `{ userId, displayName, role, onlineAt }` for live green Online/Offline dots.
2. **`nexus:idea:{ideaId}` (Per-Idea Room):**
   - `postgres_changes` on `messages` (`idea_id=eq.{ideaId}`): live insert & soft-delete updates.
   - `postgres_changes` on `message_attachments` (`idea_id=eq.{ideaId}`): attachment hydration.
   - `postgres_changes` on `ideas` (`id=eq.{ideaId}`): live status/priority/resolution updates.
   - `postgres_changes` on `read_receipts` (`idea_id=eq.{ideaId}`): live "อ่านแล้วโดย ..." indicators.
   - `broadcast` (`event: 'typing'`): throttled (1.5s) typing signals auto-expiring after 3s.
3. **`nexus:notifications:{userId}` (Personal):**
   - `postgres_changes` on `notifications` (`recipient_id=eq.{userId}`): live unread badge counter + Apple-style toast with direct click-through to `/ideas/[id]`.

### Message Sending, Reliability & Reconnection
- **Optimistic UI & Idempotency:** Client creates `client_message_id = crypto.randomUUID()`, renders bubble immediately with `deliveryState: 'sending'`, calls `POST /api/ideas/[id]/messages`. Server inserts message + links completed `upload_sessions`, parses `@username` mentions, dispatches notifications, logs `send_message`, and returns canonical message.
- **Deduplication:** Both client state and PostgreSQL (`UNIQUE(sender_id, client_message_id)`) deduplicate by `client_message_id` across retries and simultaneous Realtime events.
- **Failed Delivery:** Error flips bubble to `'failed'` with a 1-click **ลองส่งอีกครั้ง (Retry)** button reusing the same `client_message_id`.
- **Reconnection & Gap Catch-Up:** Tracks Realtime channel state; displays subtle Apple pill ("กำลังเชื่อมต่อใหม่...") when disconnected; on reconnect, fetches `GET /api/ideas/[id]/messages?after={lastTimestamp}` and merges cleanly so zero messages are lost.
- **Pagination & Scroll UX:** Initial load fetches latest 40 messages; scrolling near top loads older messages (`?before={cursor}&limit=40`) preserving scroll offset. Auto-scrolls when near bottom; shows floating "ข้อความใหม่ ↓" pill if user is reading older history.
- **Read Receipts:** Debounced `POST /api/ideas/[id]/read` upserts `read_receipts` when the thread is active and focused.

### Notification Triggers
Server-side dispatcher (`src/lib/notifications/dispatcher.ts`) creates notifications (never notifying the actor):
- `new_idea` → all active `developer` and `super_admin` users.
- `developer_reply` → idea creator (when a `developer` or `super_admin` posts a message).
- `new_message` → assigned developers + recent participants + idea creator (deduplicated with `developer_reply` and `mention`).
- `status_changed` → idea creator + assigned developers.
- `assigned` → newly assigned developer(s) + idea creator.
- `mention` → every active `@username` matched who has read access to that idea.

---

## 10. API Surface Summary

All routes under `src/app/api/` authenticate via `supabase.auth.getUser()`, check `users.is_active` & `must_change_password`, validate with Zod, enforce RBAC, and return `{ data }` or `{ error: { code, message, details? } }`:

- **Auth & Profile:** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/profile`, `POST /api/profile/password`
- **Dashboard:** `GET /api/dashboard`
- **Ideas:** `GET /api/ideas`, `POST /api/ideas`, `GET /api/ideas/[id]`, `PATCH /api/ideas/[id]`, `DELETE /api/ideas/[id]`
- **Workflow & Triage:** `PATCH /api/ideas/[id]/status`, `PUT /api/ideas/[id]/assignments`, `PATCH /api/ideas/[id]/resolution`
- **Chat & Read Receipts:** `GET /api/ideas/[id]/messages`, `POST /api/ideas/[id]/messages`, `DELETE /api/ideas/[id]/messages/[messageId]`, `POST /api/ideas/[id]/read`
- **Chunked Uploads & Private Media:** `POST /api/uploads/init`, `PUT /api/uploads/[sessionId]/chunk`, `GET /api/uploads/[sessionId]/status`, `POST /api/uploads/[sessionId]/complete`, `DELETE /api/uploads/[sessionId]`, `GET /api/attachments/[kind]/[id]`, `GET /api/avatars/[userId]`
- **Notifications:** `GET /api/notifications`, `PATCH /api/notifications/[id]/read`, `POST /api/notifications/read-all`
- **Lookups:** `GET /api/categories`, `GET /api/users/directory`
- **Super Admin Only:**
  - `GET /api/admin/users`, `POST /api/admin/users`, `PATCH /api/admin/users/[id]`, `POST /api/admin/users/[id]/suspend`, `POST /api/admin/users/[id]/reset-password`, `DELETE /api/admin/users/[id]`
  - `POST /api/admin/categories`, `PATCH /api/admin/categories/[id]`, `DELETE /api/admin/categories/[id]`
  - `GET /api/admin/settings`, `PATCH /api/admin/settings`, `POST /api/admin/settings/storage/test`, `GET /api/admin/settings/google-drive/oauth/start`, `GET /api/admin/settings/google-drive/oauth/callback`, `POST /api/admin/settings/google-drive/disconnect`
  - `GET /api/admin/activity-logs`

---

## 11. Apple-Inspired UI/UX & All 11 Pages

### Design Tokens
- **Colors:** Background `#F5F5F7`, Surface `#FFFFFF`, Primary `#007AFF`, Text `#1D1D1F`, Secondary Text `#86868B`, Border `#E5E5EA`, Apple semantic accents (`#34C759`, `#FF9500`, `#FF3B30`, `#5856D6`, `#30B0C7`, `#AF52DE`).
- **Typography:** Apple system font stack paired with `Inter` + `Noto Sans Thai` (`next/font/google`).
- **Language:** Thai-first UI labels paired with canonical English workflow badges/categories (`Submitted`, `Under Review`, `Approved`, `In Progress`, `Testing`, `Completed`, `Rejected`, `On Hold`, `Low`, `Normal`, `High`, `Critical`).
- **Motion & Polish:** Framer Motion spring physics, skeleton loaders, glassmorphic sticky headers/sidebars (`bg-white/75 backdrop-blur-xl`), hairline 1px borders, interactive cards, confirmation dialogs, toast notifications, empty/error states, full-screen Lightbox.

### Required Routes (All 11 Pages)
1. **`/login`** — Minimal Apple-style glass sign-in card (no registration link; shows suspension notice if redirected).
2. **`/dashboard`** — Welcome header, 6 KPI cards (`Total Ideas`, `Pending Requests`, `In Progress`, `Completed`, `Rejected`, `New Messages`), Recent Ideas, Recently Updated, Activity Timeline, Latest Conversations.
3. **`/ideas`** — Search (title/description), filters (Category, Status, Priority, Developer), sort (Latest, Oldest, Priority), List View & Card View toggle.
4. **`/ideas/create`** — Rich Text Editor (TipTap), Category/Priority selectors, Drag & Drop multi-image chunked uploader with live progress/retry/remove, **Pre-Submit Preview Modal**.
5. **`/ideas/[id]`** — Full Idea Detail + Lightbox gallery + Developer Triage/Status/Assignment/Resolution panel + Status History timeline + **Real-Time Chat Panel** (Admin/Dev separation, self vs others sides, online presence, typing indicator, read receipts, emoji, `@mention`, chunked image upload, infinite scroll, reconnect pill, delete own/admin message).
6. **`/my-ideas`** — Personal ideas hub ("ที่ฉันสร้าง" and for Developers "ที่ได้รับมอบหมาย" tab).
7. **`/notifications`** — Real-time Notification Center (All/Unread filter, Mark all read, click-through to `/ideas/[id]`).
8. **`/profile`** — Profile editor (display name, username, avatar upload, password change with forced-change banner when `must_change_password = true`, role badge).
9. **`/admin/users`** — Super Admin user management (Create User with copyable one-time temporary password modal, Edit/Change Role, Suspend/Reactivate, Soft-Delete confirmation, Reset Password modal, per-user recent activity view).
10. **`/admin/settings`** — Workspace name, `admins_can_view_all_ideas` toggle, Storage Provider switcher (`Supabase Storage` vs `Google Drive`), Google Drive Auth Mode (`OAuth 2.0` with "เชื่อมต่อ Google Drive" button OR `Service Account JSON`), Folder ID, Test Connection button, Google Drive chunk size (1–4 MB) & max file size/MIME settings, Category Manager CRUD.
11. **`/admin/activity-logs`** — Super Admin audit log explorer with filters (Action, Actor, Date range, Search) and expandable metadata details.

---

## 12. What's Left to the Builder

- Exact directory organization under `src/` (components, hooks, services, validation schemas).
- Choice of lightweight emoji dataset & TipTap extension bundle.
- Exact micro-interaction spring constants and responsive breakpoint adjustments.
- Vitest test organization and mock fixtures for Supabase/Google Drive providers.
- Implementation sequencing and task breakdown (to be defined in the implementation plan).
