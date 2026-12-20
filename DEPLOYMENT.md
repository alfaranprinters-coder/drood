# Vercel Deployment, Backup & Production Checklist

## 1. Environment Variables on Vercel

In **Vercel Dashboard → Project → Settings → Environment Variables**, configure:

| Variable | Environment | Secret? | Notes |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Production / Preview / Development | Public | Use separate Supabase projects for Production vs Staging/Preview |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production / Preview / Development | Public | Protected by PostgreSQL RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Production / Preview / Development | **SECRET** | Server-only; never expose in browser code |
| `RECOVERY_CODE_PEPPER` | Production / Preview / Development | **SECRET** | 32+ byte random hex string; **back up safely** — changing it invalidates existing recovery codes |
| `NEXT_PUBLIC_SITE_URL` | Production | Public | Your final HTTPS domain (e.g. `https://durood.example.com`) |

## 2. Deploying to Vercel

1. Push this repository to GitHub / GitLab / Bitbucket.
2. Import the repository in [Vercel](https://vercel.com/new).
3. Framework preset is auto-detected as **Next.js**.
4. Build command: `npm run build` (default).
5. Install command: `npm install` (default).
6. Add the environment variables above.
7. Click **Deploy**.

> **Note:** No `vercel.json` is required because Next.js App Router security headers, service worker cache headers (`Cache-Control: no-cache, no-store, must-revalidate` for `/sw.js`), and API `no-store` headers are already configured in `next.config.ts`.

## 3. Custom Domain & HTTPS

1. Go to **Vercel Project → Settings → Domains**.
2. Add your custom domain (e.g., `durood.yourdomain.com`).
3. Configure the recommended DNS `CNAME` / `A` record at your domain registrar.
4. Vercel automatically provisions and renews TLS/HTTPS certificates (required for PWA installation and Service Worker registration).

## 4. Supabase Database Backups & Recovery

Backup capabilities depend on your selected **Supabase plan**:

- **Free Plan**:
  - Automatic daily backups are **not** included.
  - Use the Administrator Panel CSV exports regularly (**مکمل کھاتہ / Ledger CSV**, **Members CSV**, **Daily CSV**) and run scheduled `pg_dump` backups via GitHub Actions or local secured storage.
  - Free projects pause after inactivity; monitor `/api/health`.
- **Pro Plan**:
  - Automatic **daily physical backups** retained for **7 days**.
  - Optional **Point-in-Time Recovery (PITR)** add-on for continuous WAL archiving and minute-level restoration.
- **Team / Enterprise Plans**:
  - Extended retention periods (14–28+ days) and PITR options.

### Restoration Procedure

1. From **Supabase Dashboard → Database → Backups**, select the target restore point (or restore from your latest `pg_dump` archive into a fresh project using `psql`).
2. Verify schema & counts by running:
   ```sql
   SELECT public.get_public_mission_aggregate();
   SELECT COUNT(*) FROM public.recitation_entries;
   SELECT COUNT(*) FROM public.profiles;
   ```
3. Verify `/api/health` returns `{"status":"ok","database":"connected"}`.
4. Confirm `RECOVERY_CODE_PEPPER` matches the original deployment so member recovery codes remain valid.

## 5. Production Launch Checklist

- [ ] Both SQL migrations (`00001_initial_schema.sql` & `00002_seed_default_mission.sql`) executed on Production Supabase.
- [ ] `supabase/tests/rls_and_ledger_verification.sql` passed on a staging database.
- [ ] Admin user created in Supabase Auth with strong unique password and promoted via `supabase/SETUP_ADMIN.sql`.
- [ ] All 5 environment variables configured on Vercel (with `RECOVERY_CODE_PEPPER` backed up in a password manager).
- [ ] Custom domain connected with valid HTTPS certificate.
- [ ] Test installing the PWA on Android Chrome and iOS Safari.
- [ ] Test submitting one entry online, disconnecting Wi-Fi/data, submitting offline, reloading, and reconnecting to verify auto-sync.
- [ ] Test exporting CSV from `/admin` and verify Urdu/Arabic renders cleanly in Excel.
- [ ] Verify `/api/recitations/history?memberId=<other-uuid>` returns HTTP 401/403.
- [ ] Set up uptime monitoring on `https://<your-domain>/api/health`.
