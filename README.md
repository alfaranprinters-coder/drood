# درود شریف مشن (Durood Shareef Mission)

A production-ready, offline-first, privacy-preserving collective Durood Shareef counting platform built with **Next.js (App Router)**, **TypeScript (strict)**, **Tailwind CSS**, **Supabase PostgreSQL + Auth + RLS**, **Dexie (IndexedDB)**, **Zod**, **PWA Service Worker**, and **Playwright**.

---

## Core Architecture

- **Primary UI**: Urdu (`lang="ur"`, `dir="rtl"`), clean white background with dark green accents (`#0f5132`), dignified Arabic typography (`Amiri` + `Noto Naskh Arabic`), tabular numerals for readable counters.
- **Name-Only Member Registration**: Members register using only their display name. Behind the scenes, the server creates a real Supabase Auth user with a unique UUID, synthetic internal credentials (never derived from the member's name), and a high-entropy **private recovery code** (`DRD-XXXX-XXXX-XXXX`) stored only as a peppered HMAC-SHA256 hash.
- **Strict Member Privacy**: Members only ever see the collective aggregate total and their own personal history. PostgreSQL Row Level Security (RLS) and server routes strictly block access to other members' names, counts, or activity.
- **Immutable Accounting Ledger**: All counts live in `recitation_entries` (append-only). Authoritative totals are calculated in PostgreSQL via transactional `SUM(quantity)`. Reversals insert compensating negative entries (`entry_type = 'reversal'`) instead of deleting historical records.
- **Idempotency & Concurrency**: Every submission generates a client UUID (`client_submission_id`) enforced as `UNIQUE` in PostgreSQL. Repeated requests or retries return the existing accepted entry without double-counting.
- **Offline-First & Automatic Sync**: Submissions are always written to IndexedDB (Dexie) *before* sending over the network. Pending items are never deleted until the server explicitly confirms acceptance. Sync runs on startup, `online` events, `visibilitychange`, periodic backoff retry, manual Sync button, and Background Sync API where supported.
- **Durable Serverless Rate Limiting**: Uses PostgreSQL (`check_rate_limit`) instead of in-memory state so limits work consistently across Vercel serverless instances.
- **Protected Admin Panel (`/admin`)**: Separate email/password authentication backed by the `administrators` table (never hardcoded, never trusted from client metadata).

---

## Project Structure

```
src/
  app/
    api/
      health/route.ts               # System health endpoint
      mission/aggregate/route.ts    # Privacy-safe public aggregate
      member/register/route.ts      # Name-only registration + recovery code
      member/recover/route.ts       # Recovery code login
      member/rotate-recovery/route.ts
      member/logout/route.ts
      member/me/route.ts
      recitations/route.ts          # Atomic idempotent submission
      recitations/history/route.ts  # Own history only
      corrections/route.ts          # Member correction requests
      admin/login/route.ts
      admin/overview/route.ts
      admin/mission/route.ts
      admin/members/route.ts
      admin/members/[id]/status/route.ts
      admin/entries/route.ts
      admin/entries/[id]/reverse/route.ts
      admin/corrections/route.ts
      admin/corrections/[id]/review/route.ts
      admin/audit-logs/route.ts
      admin/export/route.ts         # UTF-8 BOM + formula-safe CSV exports
    admin/login/page.tsx
    admin/page.tsx
    dashboard/page.tsx
    offline/page.tsx
    recover/page.tsx
    register/page.tsx
    layout.tsx
    manifest.ts
    page.tsx
  components/                       # Urdu RTL UI components
  lib/
    ledger.ts                       # BigInt deterministic reference calculation
    validation.ts                   # Strict Zod schemas + Urdu/Arabic digit parser
    types.ts
    offline/db.ts                   # Dexie IndexedDB schema
    offline/syncEngine.ts           # Single-flight + Web Locks sync engine
    security/api.ts                 # Auth guards & durable rate limiter
    security/csv.ts                 # CSV injection protection
    security/recovery.ts            # Peppered HMAC recovery codes
    supabase/                       # client, server, admin (service-role), config
  middleware.ts                     # Safe Supabase session refresh
public/
  sw.js                             # Production offline-first Service Worker
  icons/                            # Generated 192, 512, maskable PNG icons
supabase/
  migrations/
    20261220000001_initial_schema.sql
    20261220000002_seed_default_mission.sql
  tests/
    rls_and_ledger_verification.sql # Transactional PostgreSQL verification
  SETUP_ADMIN.sql                   # Promote auth user to super_admin
tests/
  unit/                             # Vitest unit & offline sync engine tests
  e2e/                              # Playwright production build E2E tests
```

---

## 1. Local Development Setup

### Prerequisites
- Node.js 20+ (LTS)
- A Supabase project (free or paid plan)

### Steps

1. Install dependencies:
   ```bash
   npm install
   ```

2. Copy environment template:
   ```bash
   cp .env.example .env.local
   ```

3. Fill in `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL` — from Supabase **Project Settings → API**
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — anon/publishable key
   - `SUPABASE_SERVICE_ROLE_KEY` — **secret** service-role key (server only)
   - `RECOVERY_CODE_PEPPER` — generate a strong random secret:
     ```bash
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```

4. Apply database migrations in Supabase SQL Editor (in order):
   - `supabase/migrations/20261220000001_initial_schema.sql`
   - `supabase/migrations/20261220000002_seed_default_mission.sql`

   *(Or with Supabase CLI: `supabase link --project-ref <ref> && supabase db push`.)*

5. Create your first Administrator:
   - In Supabase Dashboard → **Authentication → Users → Add User**, create an admin user with a strong unique email & password.
   - Copy the user's UUID.
   - Open `supabase/SETUP_ADMIN.sql`, replace `YOUR-ADMIN-USER-UUID-HERE`, and execute it in the SQL Editor.

6. Run the app:
   ```bash
   npm run dev
   ```

---

## 2. Running Automated Tests

- **Unit & Offline Sync Engine Tests (Vitest)**:
  ```bash
  npm run test:unit
  ```

- **Database Verification Suite (PostgreSQL / Supabase SQL Editor)**:
  Execute `supabase/tests/rls_and_ledger_verification.sql` (runs inside `BEGIN ... ROLLBACK` so zero test data persists).

- **Playwright End-to-End Tests against Production Build**:
  ```bash
  npm run build
  npm run test:e2e
  ```
  *(Note: if Chromium is not yet downloaded, run `npx playwright install chromium` once.)*

---

## 3. Vercel Production Deployment

See [DEPLOYMENT.md](./DEPLOYMENT.md) for the complete step-by-step Vercel deployment, environment separation, custom domain, backup, and restoration guide.
