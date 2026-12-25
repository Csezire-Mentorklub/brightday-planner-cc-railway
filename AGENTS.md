> [!IMPORTANT]
> This repository (`Csezire-Mentorklub/brightday-planner-cc-railway`) is the
> Railway variant of `brightday-planner-cc`. It is **not** connected to the
> Lovable editor and depends on no Lovable service. A push to `main` deploys
> to Railway once the Railway service is connected. Avoid rewriting published git
> history (force pushing, or rebasing/amending/squashing pushed commits).

## Database and authentication

- **Database.** The app uses its own Supabase project; its address and keys
  are in `.env.local` (never read out or print the secret key). The project is
  **shared** with the other test variants (`-cc`, `-cc-pages`, `-cc-vercel`):
  a schema change reaches all of them, and a migration number used by any of
  them (check the project's applied migrations) is taken. The schema is changed from this
  repository: add a new, numbered migration in `drizzle/migrations/` and never
  edit one that has already been applied.
- **Authentication.** Sign-in runs on the same Supabase project. Google sign-in
  calls `supabase.auth.signInWithOAuth` and returns to the app's origin, so it
  also works on a local dev server. The Google provider, the site URL, the
  allowed redirect URLs (Google return, password reset, email confirmation,
  the Railway address) and the auth emails are set in that project's Supabase
  dashboard, not in code.

## Services and settings

All settings are environment variables: `.env.local` locally, the Railway
service's Variables in production. `.env.example` lists them without values.

- **Hosting.** Railway (Railpack, detected from `bun.lock`) runs `bun run build`
  (`vite build`, Nitro `node-server` preset in `vite.config.ts`, no Lovable
  config wrapper) and starts one always-on server with `bun run start`
  (`.output/server/index.mjs`, listens on Railway's `PORT`). Railway's
  healthcheck path is `/api/public/health` (a plain 200, no data). `VITE_`
  values are built in: change them, then redeploy.
- **Email.** The daily summary is sent through Resend
  (`src/lib/email-templates/send-email.ts`, `RESEND_API_KEY`, `EMAIL_FROM`).
  Every email carries a signed unsubscribe link (`src/lib/unsubscribe-token.ts`,
  `UNSUBSCRIBE_SECRET`): the `/unsubscribe` page asks for a click, and
  `/api/public/unsubscribe` (POST only) turns `profiles.digest_enabled` off.
- **Scheduled jobs.** `/api/public/jobs/*` take `Authorization: Bearer
  <CRON_SECRET>`. This variant schedules **nothing** for now: pg_cron in the
  shared Supabase project (migration `0011_schedule_vercel_jobs.sql`) calls the
  Vercel variant. Only one variant may send the daily summary, or users get it
  twice. To schedule here, first turn the Vercel jobs off, then add Railway
  cron services that run `bun run trigger-job` (`scripts/trigger-job.ts`,
  `JOB_URL`, `CRON_SECRET`; schedules in UTC).
- **Google Calendar.** The app's own OAuth client (`src/lib/google-oauth.server.ts`,
  `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`): signed `state`, offline access,
  the refresh token stored encrypted with `APP_USER_CONNECTION_KEY_SECRET` in
  `app_user_connections`; access tokens live in memory only. The redirect URI
  `<app address>/api/oauth/google/return` must be listed in Google Cloud for
  each address. A connection saved by the Lovable version cannot be used here
  and shows as "reconnect".
  Shared database: this variant's connection is stored under connector_id
  `google_calendar_railway` and its push channels in
  `google_calendar_channels_by_app` with `app = 'railway'` (migration 0013), so
  it never touches the Vercel variant's `google_calendar` row or its
  `google_calendar_channels` table. Every channel query filters by `app`.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated (for example `src/routeTree.gen.ts`). `src/integrations/supabase/types.ts`
  follows the database: after a migration, update it to the generated types.
- **Secrets.** Do not put secret values in the repo. `.env.local` is ignored by
  git and stays that way; production secrets live in the Railway service's Variables.

## Running locally

Run the dev server with Bun on port 8080 (`bun run dev`). Bun's server-side
`navigator` has no `language`; `src/i18n/index.ts` reads it only through
`browserLanguage()`, so no preload shim is needed. A production build runs
with `bun run build` and `bun run start`. On the P: drive (exFAT) the last
Nitro step of `vite build` fails (`EISDIR` on `readlink`); build from a copy
on an NTFS drive to check it locally. Railway (Linux) is not affected.

## Project rules

- All user-facing text lives in `src/i18n/en.ts` and `src/i18n/hu.ts`; components read it with `useI18n()`. Why: the UI must stay fully bilingual.
- Signed-in pages live under `src/routes/_authenticated/` and read/write through the browser database client with row-level security; server code is only used for account deletion, the scheduled daily email, the email unsubscribe, and per-user Google Calendar connections. Why: per-user isolation is enforced in the database, not in app code.
- Task ordering, overdue, countdown and duration rules live in `src/lib/ranking.ts` with tests in `src/test/ranking.test.ts`. Why: one tested source for the sorting rules.
- A list's color reaches its children through the `lc-<color>` wrapper class and the `--lc*` CSS variables in `src/styles.css`. Why: tasks inherit their list's color without per-component color code.
- Repeat rules live in `src/lib/recurrence.ts` (tests in `src/test/recurrence.test.ts`); closing an occurrence (completed, skipped, missed) always goes through the `advance_recurring_task` database function. Why: one atomic step shared by the browser and the scheduled job.
- The notification center is computed from open tasks in `src/lib/notifications.ts`; "read" is one timestamp on the profile, with no notifications table. Why: notices can never drift from the tasks.
- The daily email is sent by the hourly scheduled route (only one variant of the shared database may schedule it) `/api/public/jobs/daily-summary` (logic in `src/lib/daily-summary.server.ts`), which picks users by their own hour and time zone. Why: one schedule serves every time zone.
- Whether a summary is due is decided by `summaryDue` in `src/lib/recurrence.ts` (tests in `src/test/daily-summary.test.ts`), and a profiles trigger converts the last-sent day when the time zone changes. Why: one summary per day survives time zone changes.

- Calendar planning rules live in `src/lib/planner.ts` with tests in `src/test/planner.test.ts`; planned blocks use the browser client with RLS, while Google calls use authenticated server functions and encrypted per-user connection storage. Why: approvals persist only private task time, and provider credentials never reach the browser.
- Google events are read only in `src/lib/google-calendar.server.ts` (pure rules in `src/lib/google-events.ts`, tests in `src/test/google-events.test.ts`) and live in memory only; the database holds just the push channel (`google_calendar_channels_by_app`, server only) and `time_blocks.google_conflict_at`. Why: no Google event data may be stored or logged.
- Google is never polled: the client query has no interval or focus refetch, changes arrive at `/api/public/google-calendar/push`, and the daily route `/api/public/jobs/google-calendar-channels` renews channels. Why: calls happen only on the user's actions and on push notifications.
- A migration that creates a table always includes, for that table: `GRANT` only to the roles that need it (only the operations and columns they use; `anon` gets nothing unless a page works signed out), `ALTER TABLE … ENABLE ROW LEVEL SECURITY`, and its policies. Why: migration 0007 revokes broad access, and a new table without these is either open to everyone or unusable.
- Every per-user table's `user_id` references `public.profiles(id) ON DELETE CASCADE`, and Google server functions call `requireExistingAccount` (`src/lib/account.server.ts`). Why: a sign-in token outlives its deleted account for a while, and nothing may be saved or connected for it.
- Addresses handed to an outside service as a return target come from `appOriginFor` / `trustedAppOrigin` in `src/lib/app-origin.ts` (tests in `src/test/app-origin.test.ts`): `SITE_URL`, Railway's own public domain (`RAILWAY_PUBLIC_DOMAIN`), and a custom domain added through the `APP_TRUSTED_ORIGINS` setting; localhost only off Railway; behind Railway's proxy the request's http address becomes https only through `X-Forwarded-Proto` (`visitorRequestUrl`). Why: the request's own host is named by the caller.

