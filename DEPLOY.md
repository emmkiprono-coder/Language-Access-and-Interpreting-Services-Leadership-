# LA&IS Portal — Deploy Runbook

Three services, done in parallel where possible. I've pre-generated your secrets and a
setup script; you provision the accounts. Total time: ~25 minutes.

Your secrets are already in `.env.local.START` (rename to `.env.local`). Two values are
baked in and unique to you: `NEXTAUTH_SECRET` and `CRON_SECRET`. Don't regenerate them.

---

## Track A — Supabase (database + file storage)

**A1. Create the project.** supabase.com → New project. Pick a strong database password
and SAVE IT. Choose a region close to your users (US East is fine for the Midwest/Southeast).

**A2. Grab four values** into `.env.local`:

- Settings → Database → Connection string → **URI**, "Connection pooling" tab (port **6543**).
  Paste into `DATABASE_URL`, then append `?pgbouncer=true`.
- Same screen, the **direct** connection (port **5432**) → `DIRECT_URL`.
- Settings → API → **Project URL** → `SUPABASE_URL`.
- Settings → API → **service_role** secret → `SUPABASE_SERVICE_ROLE_KEY` (server-only, never commit).

> Password gotcha: if your DB password contains `@ # ? /` etc., URL-encode it in the
> connection strings (`#` → `%23`, `@` → `%40`). This is the #1 cause of "connection failed".

**A3. Verify + provision storage** (creates the private attachments bucket for you):

```bash
npm install
npm run setup:supabase
```

Green checks mean the DB connects and the `lais-attachments` bucket exists.

**A4. Create the tables and seed the roster + your admin account:**

```bash
npx prisma db push
npm run db:seed
```

Supabase is done.

---

## Track B — GitHub (you drive this)

**B1.** Create a new repo (private): `lais-portal`, under `emmkiprono-coder`.

**B2.** From the unzipped project folder:

```bash
git init
git add .
git commit -m "LA&IS Leadership Portal"
git branch -M main
git remote add origin https://github.com/emmkiprono-coder/lais-portal.git
git push -u origin main
```

> `.gitignore` already excludes `.env*` and `node_modules`. Confirm `.env.local` is NOT in
> the push (`git status` should not list it). Your service-role key must never hit GitHub.

---

## Track C — Vercel (after B is pushed)

**C1.** vercel.com → Add New → Project → import `lais-portal` from GitHub
(the `emmkip` Vercel account). Framework auto-detects as Next.js.

**C2. Environment Variables** — add every line from your `.env.local` EXCEPT change one:
set `NEXTAUTH_URL` to your real Vercel URL. You get that URL after the first deploy, so:

- First deploy will show a URL like `https://lais-portal-xxxx.vercel.app`.
- Put that into `NEXTAUTH_URL`, then redeploy (Deployments → ⋯ → Redeploy).
  (Or add a custom domain first and use that.)

Add all of these:

```
DATABASE_URL, DIRECT_URL,
NEXTAUTH_URL, NEXTAUTH_SECRET,
EMAIL_SERVER_HOST, EMAIL_SERVER_PORT, EMAIL_SERVER_USER, EMAIL_SERVER_PASSWORD, EMAIL_FROM,
ALLOWED_EMAILS, ADMIN_EMAIL,
SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
CRON_SECRET
```

**C3.** The `build` script already runs `prisma generate`, and `vercel.json` already
registers the two cron jobs (Monday digest, daily due-soon). Nothing extra to configure.

**C4.** Deploy. Visit the URL, click sign in, enter your admin email, click the magic link.
You're in as ADMIN.

---

## Sequencing (so nothing blocks)

1. Start **A1** (Supabase project spins up while you work) and **B1** at the same time.
2. Do **B2** (push to GitHub) while Supabase finishes provisioning.
3. Do **A2–A4** (env + verify + migrate).
4. Do **C1–C2** (import + env). Deploy, capture URL, set `NEXTAUTH_URL`, redeploy.

## If something breaks

- **"Can't reach database"** → wrong `DIRECT_URL` or unencoded password char. Re-run `npm run setup:supabase`.
- **Sign-in link never arrives** → `EMAIL_SERVER_PASSWORD` blank or unverified sender domain in Resend.
- **"prisma generate" fails on Vercel** → ensure `DATABASE_URL` + `DIRECT_URL` are set in Vercel env.
- **Attachments fail to upload** → bucket missing; re-run `npm run setup:supabase`.
- **Signed in but no roster** → you skipped `npm run db:seed`.
