# LAIS Leadership Portal

A multi-user governance portal for Language Access & Interpreter Services leadership. Meetings, a persistent item register (issues / projects / workgroups / follow-ups), the daily Look Back / Look Ahead huddle with a safety-event counter, decision logging, and the regional report-out roster.

Stack: Next.js 14 (App Router), Supabase Postgres, Prisma, NextAuth (email magic-link), per-person roles.

## What it enforces

- Every tracked item requires an owner and a due/review date before it can be saved.
- Open items automatically carry forward into every later meeting until closed.
- Items untouched 14+ days flag amber; 30+ days escalate red, on the item and the dashboard.
- Decisions are logged separately from action items on each meeting.

## Roles

- ADMIN: full control, manages roster. (Seeded from `ADMIN_EMAIL`.)
- LEADER: create meetings and items, edit items they own or created.
- VIEWER: read-only.

Sign-in is restricted to the emails in `ALLOWED_EMAILS`.

---

## Deploy (about 20 minutes)

### 1. Supabase database
1. In your Supabase project, open Settings, then Database.
2. Copy two connection strings:
   - Pooled (Transaction mode, port 6543) becomes `DATABASE_URL`. Add `?pgbouncer=true`.
   - Direct (port 5432) becomes `DIRECT_URL`.

### 2. Email sending (magic-link)
Use any SMTP provider. Resend is simplest:
1. Create a Resend account, verify your sending domain, create an API key.
2. Set `EMAIL_SERVER_HOST=smtp.resend.com`, `EMAIL_SERVER_PORT=587`, `EMAIL_SERVER_USER=resend`, `EMAIL_SERVER_PASSWORD=<api key>`, `EMAIL_FROM="LAIS Portal <portal@yourdomain>"`.

### 3. Local setup
```bash
npm install
cp .env.example .env      # fill in every value
npx prisma db push        # creates all tables in Supabase
ADMIN_EMAIL=you@org npm run db:seed   # loads the 15-coordinator roster + admin
npm run dev               # http://localhost:3000
```

### 4. Deploy to Vercel
1. Push this folder to a GitHub repo (`emmkiprono-coder`).
2. In Vercel, import the repo.
3. Add every variable from `.env` to Vercel Project Settings, then Environment Variables.
4. Set `NEXTAUTH_URL` to your Vercel URL and generate `NEXTAUTH_SECRET` with `openssl rand -base64 32`.
5. Deploy. The build runs `prisma generate` automatically.
6. After first deploy, run `npx prisma db push` and the seed against the production database once (locally with prod env vars, or via a one-off script).

### Adding leadership users
Add each person's email to `ALLOWED_EMAILS`, redeploy, and have them sign in once. Their account is created on first magic-link sign-in as a LEADER. Promote anyone to ADMIN or set VIEWER directly in the Supabase `User` table (`role` column) or via Prisma Studio (`npx prisma studio`).

---

## Project layout
```
prisma/schema.prisma      data model (users, meetings, items, decisions, roster, huddle)
prisma/seed.mjs           roster + admin seed
lib/                      prisma client, auth config, domain constants, api helpers
app/api/                  route handlers (register, meetings, decisions, huddle, roster, reportout, auth)
app/(auth)/signin         magic-link sign-in
app/(portal)/             dashboard, register, meetings, huddle, roster (protected by middleware)
components/               nav + session provider
```

## Notes
- Authorization lives in `lib/domain.js` (`canWrite`, `canManage`, `canEditItem`) and is enforced in every write route.
- All API routes validate input, wrap errors, and log structured errors without leaking secrets.
- The register's aging thresholds are constants in `lib/domain.js` (`AGING_WARN`, `AGING_ESCALATE`).


## Update — governance rigor (closure notes, auto-health, audit trail, links)

New tables and columns were added: `FieldChange`, `ItemLink`, `RegisterItem.resolutionNote`,
`Project.healthMode` / `healthOverrideBy`. After pulling this version:

```bash
npx prisma db push
```

Behavior notes:
- Closing a HIGH-priority or PROJECT item now requires a resolution note (enforced in the API).
- Project health is derived automatically from its items (blocked/stale => red, overdue => yellow).
  Any leader can pin a manual health; a "Use auto" action returns it to automatic.
- Due date, owner, status, and priority changes are recorded in a field-level audit trail.
- Items can be linked as RELATED or DUPLICATE.
