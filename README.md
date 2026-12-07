# Sun City - Developer Feedback

Private Internal FiveM Ideas, Bug Tracking & Real-Time Developer Collaboration Platform — designed with an Apple-inspired UI/UX and powered by **Next.js App Router + Supabase + Dual-Auth Google Drive Storage + Chunked Resumable Uploads**.

---

## Core Capabilities

- **Private Internal Access Only:** Zero public registration. Super Admins provision accounts with one-time temporary passwords and forced password change on first login.
- **Role-Based Access Control (RBAC + PostgreSQL RLS):** `Admin`, `Developer`, and `Super Admin` enforced at both Next.js API/Middleware and PostgreSQL Row Level Security layers.
- **Full Idea Lifecycle (8 Statuses):** `Submitted`, `Under Review`, `Approved`, `In Progress`, `Testing`, `Completed`, `Rejected` (reason required), `On Hold` — with immutable status history, multi-developer assignment, resolution notes, and post-fix proof images.
- **Real-Time Collaboration (Supabase Realtime):** Instant messaging without page reload, Admin vs Developer bubbles, optimistic delivery status (`sending`/`sent`/`failed` + retry), idempotent deduplication (`client_message_id`), online/offline presence, typing indicators, read receipts, infinite scroll history, reconnect gap catch-up, emoji picker, `@mention` notifications, multi-image Lightbox.
- **Pluggable Storage & Chunked / Resumable Uploads:**
  - **Supabase Storage:** Direct TUS resumable chunking (6 MB chunks) + post-upload magic-byte verification.
  - **Google Drive:** Resumable Upload API v3 with configurable 1–4 MB chunks (default 2 MB, serverless/Vercel-safe), pre-upload chunk-0 magic-byte validation, pause/resume/retry, automatic offset recovery, optional fallback to Supabase Storage, and **dual authentication modes**:
    - **OAuth 2.0** (works with personal `@gmail.com` My Drive & Workspace My Drive)
    - **Service Account JSON** (works with Google Workspace Shared Drives)
  - All private attachments stream through authenticated RBAC-checked proxy routes (`/api/attachments/[kind]/[id]`) — never made public.
- **Complete 11-Page Workspace:** `/login`, `/dashboard`, `/ideas`, `/ideas/create`, `/ideas/[id]`, `/my-ideas`, `/notifications`, `/profile`, `/admin/users`, `/admin/settings`, `/admin/activity-logs`.

---

## Quick Start & Installation

### 1. Prerequisites
- Node.js 20+ (tested on Node 24)
- `pnpm` 10+
- A [Supabase](https://supabase.com) project

### 2. Install Dependencies
```bash
pnpm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```

Generate a 32-byte hex encryption key for `SETTINGS_ENCRYPTION_KEY`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Fill in `.env.local`:
- `NEXT_PUBLIC_APP_URL` — your local URL (`http://localhost:3000`) or production domain
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anon/public key
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service_role key (server-only, never expose to browser)
- `SETTINGS_ENCRYPTION_KEY` — 64-character hex string generated above

### 4. Disable Public Sign-ups in Supabase Auth
In your Supabase Dashboard:
1. Go to **Authentication → Providers → Email**.
2. Disable **"Allow new users to sign up"** (`enable_signup = false`).

### 5. Run Database Migrations
Run the 4 SQL migrations in order via Supabase SQL Editor (or `supabase db push`):
1. `supabase/migrations/0001_initial_schema.sql` — 14 tables, enums, indexes (`pg_trgm` + `tsvector`), triggers
2. `supabase/migrations/0002_rls_policies.sql` — RLS enabled on all 14 tables + `SECURITY DEFINER` helpers
3. `supabase/migrations/0003_storage_and_realtime.sql` — Private `nexus-attachments` bucket + Realtime publications
4. `supabase/migrations/0004_seed_defaults.sql` — Default roles, 9 categories, and Sun City system settings

### 6. Seed Your First Super Admin Account
Configure `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_USERNAME`, `SEED_ADMIN_NAME` in `.env.local`, then run:
```bash
pnpm seed:admin
```

### 7. Start Development Server
```bash
pnpm dev
```
Open `http://localhost:3000/login` and sign in with your seeded Super Admin account.

---

## Configuring Google Drive Storage (Optional)

Super Admins can switch between **Supabase Storage** and **Google Drive** anytime in `/admin/settings`.

### Mode A: OAuth 2.0 (Recommended for Personal `@gmail.com` Drive)
1. Open [Google Cloud Console](https://console.cloud.google.com/) and enable the **Google Drive API**.
2. Create **OAuth 2.0 Client ID (Web Application)** credentials.
3. Add Authorized Redirect URI:
   ```
   {NEXT_PUBLIC_APP_URL}/api/admin/settings/google-drive/oauth/callback
   ```
4. Create a destination folder in Google Drive and copy its **Folder ID** from the URL (`https://drive.google.com/drive/folders/<FOLDER_ID>`).
5. In `/admin/settings`:
   - Select **Google Drive** and mode **OAuth 2.0 (Gmail)**.
   - Enter Folder ID, OAuth Client ID, and OAuth Client Secret, then click **บันทึกการตั้งค่าทั้งหมด**.
   - Click **เชื่อมต่อ Google Drive** to authorize and store the AES-256-GCM encrypted refresh token.
   - Click **ทดสอบการเชื่อมต่อ** to confirm folder write permissions.

### Mode B: Service Account (For Google Workspace Shared Drive)
> Note: Google Service Accounts have 0 GB personal storage quota and cannot upload into personal `@gmail.com` My Drive folders (`403 storageQuotaExceeded`). Use **Mode A (OAuth 2.0)** for personal Gmail accounts, or use a **Google Workspace Shared Drive** for Service Account mode.

1. Create a Service Account in Google Cloud Console and download its JSON key.
2. Share your **Google Workspace Shared Drive** folder with the Service Account's `client_email` as **Content Manager / Editor**.
3. In `/admin/settings`, select **Service Account (Shared Drive)**, paste the JSON key & Shared Drive Folder ID, save, and click **ทดสอบการเชื่อมต่อ**.

---

## Testing & Verification

```bash
# Run full automated Vitest suite
pnpm test

# Strict TypeScript check
pnpm typecheck

# Production build check
pnpm build
```

---

## Deployment

### Vercel
1. Connect repository to Vercel.
2. Add all required `.env.local` variables in Vercel Project Settings (set `NEXT_PUBLIC_APP_URL` to your production HTTPS domain).
3. Deploy — Google Drive default chunk size (2 MB) fits safely within Vercel's 4.5 MB API payload limit, and Supabase TUS uploads directly from the browser.

### Node.js VPS (Alongside FiveM Server)
```bash
pnpm install --frozen-lockfile
pnpm build
pnpm start
```
Reverse-proxy port `3000` behind Nginx or Caddy with HTTPS enabled.
