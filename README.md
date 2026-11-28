# POMS — Personal Office Management System

A private, single-admin productivity workspace: tasks (with Kanban), daily planner & calendar, rich-text notes, projects, a flexible data manager, income/expense tracking, file storage, reports (PDF/CSV/Excel) and an automatic activity log.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · shadcn/ui-style components (Radix) · Lucide · Supabase PostgreSQL + Storage · Recharts · Zod · Vercel

---

## 1. Features

| Module | Highlights |
| --- | --- |
| Dashboard | Live clock, today's/overdue tasks, productivity %, active projects, notes, monthly income/expenses, charts, deadlines, recent activity, quick actions |
| My Tasks | CRUD, priorities, statuses, categories, attachments, search/filter/sort, daily/weekly/monthly views, drag-and-drop Kanban |
| Daily Planner & Calendar | Timed activities, reminders (in-app notifications), completion tracking, month/week/day calendar incl. task deadlines |
| My Notes | Rich-text (Tiptap), folders & categories, tags, pin/favorite/archive, instant search, **auto-save** |
| Projects | Status, priority, budget, progress, per-project tasks/notes/files and a report tab |
| Data Manager | Custom categories and fields (text, number, date, email, phone, dropdown), search + field filters, pagination, CSV/Excel import & export |
| Finance | Income/expenses, categories, payment methods, filters, charts, CSV/Excel export. Default currency BDT (৳) |
| File Manager | Private Supabase Storage bucket, folders, descriptions, links to projects/tasks, signed download links |
| Reports | Daily/weekly/monthly productivity, project progress, finance, custom date range, PDF/CSV/Excel export |
| Activity History | Automatic, timestamped log of important actions |
| Settings | Profile + photo, password change, light/dark theme, currency, date format, notification toggles, JSON backup |

---

## 2. Security model

* **Single admin.** Credentials live in the `admin_users` table; the password is stored only as a **bcrypt hash** (cost 12).
* **No secrets in the repo.** The initial password is read from `ADMIN_PASSWORD` in your *local* `.env.local` when you run `npm run init-admin`. `.env*` files are git-ignored; only `.env.example` (placeholders) is committed.
* **Sessions:** signed JWT (HS256) in an **HTTP-only, SameSite=Lax, Secure (in production)** cookie with a configurable lifetime (`SESSION_MAX_AGE_HOURS`, default 12 h). Changing the password bumps `token_version`, which invalidates every other session.
* **Server-side protection:** `src/proxy.ts` blocks unauthenticated requests at the edge, and every page, layout, server action and API route re-verifies the session against the database (`requireAdmin()` / `getAdmin()`).
* **Brute-force protection:** failed logins are stored in `login_attempts`; 5 failures per account or 20 per IP within 15 minutes locks sign-in (works on serverless because it is DB-backed). Unknown usernames take the same time as wrong passwords.
* **Row Level Security:** RLS is enabled on every table with **no policies** for `anon`/`authenticated`, and their table privileges are revoked. The browser can never talk to the database directly. Only the Next.js server, using the **service-role key** (server-only, never prefixed `NEXT_PUBLIC_`), reads/writes data after verifying the admin session.
* **Storage:** the `poms-files` bucket is private; downloads use short-lived signed URLs.
* **Input validation:** all server actions validate with Zod. Exports neutralise spreadsheet formula injection. Rich text is rendered through Tiptap's schema (no raw HTML injection).
* Security headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) are set in `next.config.ts`.

---

## 3. Local setup

### Prerequisites
* Node.js 20.9+
* A free [Supabase](https://supabase.com) project

### Step 1 — Install
```bash
git clone https://github.com/shoyaib-dh/personalwork.git
cd personalwork
npm install
```

### Step 2 — Create the database (Supabase)
1. In Supabase, open **SQL Editor → New query**.
2. Paste the contents of [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) and run it. It creates all tables, indexes, foreign keys, triggers, RLS, and the private `poms-files` storage bucket.
3. Open **Project Settings → API** and copy:
   * **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   * **service_role key** → `SUPABASE_SERVICE_ROLE_KEY` (keep it secret!)

### Step 3 — Configure environment variables
```bash
cp .env.example .env.local
```
Edit `.env.local`:

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key (server-only) |
| `SUPABASE_STORAGE_BUCKET` | Storage bucket name (default `poms-files`) |
| `SESSION_SECRET` | ≥ 32 random chars. Generate: `openssl rand -base64 48` |
| `SESSION_MAX_AGE_HOURS` | Session lifetime in hours (default 12) |
| `ADMIN_USERNAME` | Admin username (e.g. `shoyaibwork`) |
| `ADMIN_PASSWORD` | Your chosen strong password (≥ 10 chars). Used only by the init script |
| `NEXT_PUBLIC_APP_TIMEZONE` | IANA timezone for "today" and times (default `Asia/Dhaka`) |

### Step 4 — Create the admin account
```bash
npm run init-admin
```
This hashes `ADMIN_PASSWORD` with bcrypt and creates the admin (or resets its password if it already exists). After it succeeds you can **remove `ADMIN_PASSWORD` from `.env.local`**. You can change the password any time in **Settings → Security**.

### Step 5 — Run
```bash
npm run dev      # http://localhost:3000
npm run build && npm start   # production mode
npm run lint     # type-check
```

---

## 4. Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit: POMS"
git branch -M main
git remote add origin https://github.com/shoyaib-dh/personalwork.git
git push -u origin main
```
Before pushing, confirm no secrets are staged: `git status` must not list `.env.local`.

---

## 5. Deploy to Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and **import** the `personalwork` GitHub repository (Framework preset: Next.js).
2. Under **Environment Variables**, add (for Production, and Preview if you use it):
   * `NEXT_PUBLIC_SUPABASE_URL`
   * `SUPABASE_SERVICE_ROLE_KEY`
   * `SUPABASE_STORAGE_BUCKET` (`poms-files`)
   * `SESSION_SECRET` (a *different* long random value from local is recommended)
   * `SESSION_MAX_AGE_HOURS`
   * `NEXT_PUBLIC_APP_TIMEZONE`
   Do **not** add `ADMIN_PASSWORD` to Vercel; the admin is created locally in step 4 against the same Supabase project.
3. Click **Deploy**. Every push to `main` redeploys automatically.
4. Open the deployed URL and sign in with `ADMIN_USERNAME` and the password you set.

> Vercel's request body limit (~4.5 MB for serverless functions) applies to file uploads on the hosted app. For larger files, upload from a dev/self-hosted instance or add direct-to-Supabase signed uploads.

---

## 6. Project structure

```
supabase/migrations/0001_init.sql   Database schema, RLS, storage bucket
scripts/init-admin.ts               Creates/resets the admin account
src/proxy.ts                        Edge route protection
src/app/
  login/                            Sign-in page
  (app)/                            Protected area (dashboard, tasks, planner, calendar,
                                    notes, projects, data, finance, files, reports,
                                    activity, settings)
  api/export/                       CSV / Excel / JSON export endpoints (auth-checked)
src/lib/
  auth/                             Token, session cookie, guards
  actions/                          Server actions (all validated with Zod)
  queries/                          Dashboard & report aggregations
src/components/                     UI primitives and feature components
```

## 7. Troubleshooting

* **`permission denied for table admin_users` when running `init-admin`** — run this once in the Supabase SQL Editor (it is also part of the migration now):
  ```sql
  grant usage on schema public to service_role;
  grant all on all tables in schema public to service_role;
  grant all on all sequences in schema public to service_role;
  alter default privileges in schema public grant all on tables to service_role;
  alter default privileges in schema public grant all on sequences to service_role;
  ```
  If it still fails, make sure `SUPABASE_SERVICE_ROLE_KEY` holds the **secret** key (`sb_secret_...` or the legacy `service_role` JWT), not the publishable/anon key.

## 8. Notes & limitations

* Reminders are delivered as **in-app notifications** generated when you load the app (no background worker/email).
* The date-format preference applies across the interface; timestamps always use the configured timezone.
* The JSON backup contains database rows only; uploaded files live in Supabase Storage.
