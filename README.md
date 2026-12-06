# Uğrak

**English** | [Türkçe](README.tr.md)

An app where university students in Istanbul rate venues on four student-focused criteria (price,
study-friendliness, portion, vibe), and venues offer student-only deals.

- **Team:** Mazlum Atila, Burç Perçin · Istanbul Arel University, Computer Engineering course project
- **Stack:** Expo (React Native) + Expo Router, Supabase (PostgreSQL, Auth, Storage, Edge Functions)
- **Platforms:** The same code runs on web, Android and iOS. The first release ships as a web app.
- **Languages:** The app is available in Turkish and English (TR / EN switch in the top bar).

## Contents

1. [Features](#features)
2. [Quick start](#quick-start)
3. [Two modes](#two-modes)
4. [Supabase setup](#supabase-setup)
5. [Database files](#database-files)
6. [Edge Functions](#edge-functions)
7. [Demo data](#demo-data)
8. [Deployment](#deployment)
9. [Languages](#languages)
10. [Tests](#tests)
11. [Project structure](#project-structure)
12. [Security](#security)

## Features

**Students**
- Sign-up with a school email; the university is derived from the domain. 55 Istanbul universities are preloaded and admins can add more.
- Verification email, yearly re-verification (link and code to the school address), a reminder 14 days before expiry.
- Discover venues: search (ignores Turkish characters), category, distance, "open now", student tags, map.
- Four-criteria rating and review; positive and negative tags (e.g. "Outlets", "Noisy"). Opposite tags cannot be combined.
- "Helpful" or "Not helpful" votes on reviews; both counts are public and reviews are sorted by them.
- Deal codes: QR plus a 6-character code, valid for 10 minutes, single use.
- Favorites, in-app deal notifications (off by default), badges, pixel character creator.
- Guest browsing; a guest's favorites and character stay on the device.
- Dark theme, large text, last seen list available offline.

**Venue owners** (`/panel`)
- Verify codes at the counter (QR on phones), open/stop/extend deals, opening hours, photos.
- Reply to reviews, code redemption stats, busiest hours, how students describe the venue.

**Admins** (`/admin`)
- Venue applications, venues, reports, review moderation, universities and their email domains, campuses.
- Statistics for 7/30/90 days compared with the previous period: daily active users, sign-ups, reviews, deal code
  redemption rate, top venues, students per university, web/phone share. Aggregates only, no personal data.
- User moderation: warning, 7 or 30-day suspension, permanent ban. A permanently banned account cannot sign in.
- Banned word list with search, bulk add, a "try a sentence" box and undo; words are masked until tapped (the filter runs in the database).

**Planned:** push notifications, forum, alumni role.

## Quick start

Requirements: Node.js 20 or later.

```bash
npm install
npm run web          # opens in the browser: http://localhost:8081
```

Without a `.env` file the app starts in **demo mode**; no setup is needed.

### Running on a phone

| Method | Command | Note |
|---|---|---|
| Android emulator | `npm run android` | An Android Studio virtual device must be running |
| Real phone | `npx expo start`, then scan the QR code with **Expo Go** | Phone and computer on the same Wi-Fi |
| Installable APK | `npx eas-cli@latest build -p android --profile preview` | Needs an Expo account; builds in the cloud |

App ID `com.ugrak.app`, URL scheme `ugrak://`. Phones show a bottom tab bar, the web shows a top menu.

## Two modes

| | Demo mode | Supabase mode |
|---|---|---|
| When | No `.env` or empty values | Supabase values in `.env` |
| Data | In the browser / on the device | PostgreSQL (Supabase) |
| Emails | In-app **demo inbox** | Sent to real email addresses |
| Rules | Same | Same, also enforced in the database (RLS) |

Screens do not know which mode they run in; both modes implement the `Api` interface in `src/lib/types.ts`.

Demo mode has ready-made accounts on the sign-in screen (password `ugrak1234`): **Sign in as venue owner**
(`mekan@tepecay.com`) and **Sign in as admin** (`admin@istanbularel.edu.tr`). **Profile → Presentation tools**
can move the verification date back and reset the demo data.

## Supabase setup

1. Create a new project at https://supabase.com (region: Central EU / Frankfurt).
2. In the **SQL Editor**, run the files in `supabase/migrations/` **in numeric order** (paste the whole file,
   **Run**). The list with descriptions is below.
3. Run `supabase/function_grants.sql` last.
4. **Authentication → Sign In / Providers → Email**: *Confirm email* must be on.
5. **Authentication → URL Configuration**:
   - *Site URL*: the app's address (`http://localhost:8081` locally, the web address when deployed).
   - *Redirect URLs*: `ugrak://**`, `exp://**` and `<web address>/**`.
6. **Authentication → Emails → Templates**:
   - *Confirm signup* ← `supabase/email-templates/1-kayit-onayi.html`
   - *Magic Link* ← `supabase/email-templates/2-yillik-dogrulama.html`
   - *Reset Password* ← `supabase/email-templates/3-sifre-belirle.html`
7. **Project Settings → API**: copy the Project URL and the publishable (anon) key. Copy `.env.example` to `.env`,
   paste both values and restart with `npm run web`.
8. Optional: Supabase's free email service sends only a few emails per hour. You can connect your own SMTP account
   under **Authentication → Emails → SMTP**.

### Creating an admin account

Admin invites can only be created in the SQL Editor; nobody can make themselves an admin from the app.

1. SQL Editor: `insert into public.admin_invites (email, display_name) values ('example@gmail.com', 'Uğrak Team');`
   (the invite is valid for 1 day).
2. **Authentication → Users → Add user → Create new user**: same address, a strong password, *Auto Confirm User* checked.
3. Sign in with this address; "Admin Dashboard" appears in the top menu.

### Venue owner flow

1. A venue fills in the **"I own a venue, apply"** form in the app.
2. An admin approves it under **Admin dashboard → Applications** and opens the venue.
3. A "set your password" email goes to the owner, who sets a password and enters the **Venue dashboard**.

## Database files

```
supabase/
  migrations/          Database changes, run in order (00 to 23)
  function_grants.sql  Function permissions: run last
  seed/                Demo data (reset + fill) and its generator
  functions/           Edge Functions
  email-templates/     Supabase email templates
  tests/               Database access test
```

| File | Purpose |
|---|---|
| `00_base_schema.sql` | Tables, RLS policies, email domain trigger, core functions, sample data |
| `01_arel_domain_fix.sql` | Arel student domain fix |
| `02_security_guest_campuses.sql` | Security hardening, guest access, campuses table |
| `03_owner_admin_panels.sql` | Venue and admin dashboards, deal rules, applications |
| `04_hardening.sql` | Throttling against code guessing, anonymizing codes when an account is deleted |
| `05_avatar_validation.sql` | Character data validation |
| `06_reports.sql` | Review reports and venue info reports |
| `07_verification_reminders.sql` | Verification reminders |
| `08_reminder_schedule.sql` | Reminder schedule (every morning, pg_cron) |
| `09_campus_location_fix.sql` | Campus location fixes |
| `10_opening_hours.sql` | Opening hours |
| `11_review_tags.sql` | Student tags |
| `12_helpful_votes.sql` | "Helpful" votes |
| `13_venue_photos.sql` | Venue photos (Storage) |
| `14_owner_replies.sql` | Venue owner replies to reviews |
| `15_admin_role_team_notes.sql` | Separate admin role and "Uğrak team" notes |
| `16_campaign_notifications.sql` | Deal notifications |
| `17_weekly_top_venues.sql` | Venues of the week |
| `18_usage_stats.sql` | Usage statistics without personal data |
| `19_badges.sql` | Badges |
| `20_profanity_filter.sql` | Profanity and insult filter |
| `21_bans_suspensions.sql` | Warnings, suspensions and permanent bans |
| `22_avatar_v3.sql` | Character V3 (new options, free colors) |
| `23_votes_negative_tags_login_ban.sql` | "Not helpful" votes, negative tags, sign-in block for permanent bans |
| `24_universities_stats.sql` | Admin-managed universities (domain rules), Istanbul universities, statistics |

**Function permissions (`function_grants.sql`):** in PostgreSQL a new function is executable by everyone by
default. The "FONKSİYON YETKİLERİ" (function permissions) section at the end of every migration first revokes all
permissions, then grants only the functions the app actually calls to signed-in users. Guests cannot run any
function. `function_grants.sql` is that list as a standalone file: if you re-run an older file later, or see a
"you do not have permission" error, running it is enough. Every file that adds a function also updates this list;
`npm run test:db` checks that both lists match. (It used to be called `son-kilit.sql`.)

## Edge Functions

Creating venue owner accounts, deleting accounts and sending reminder emails cannot be done with the app's own key;
small functions running on Supabase's servers do it. The full-access key only lives there.

| Function | File | Purpose |
|---|---|---|
| `admin-mekan` | `supabase/functions/admin-mekan/index.ts` | Creates the venue owner account when an application is approved |
| `hesap-sil` | `supabase/functions/hesap-sil/index.ts` | Deletes a student's account and data (KVKK) |
| `dogrulama-hatirlatma` | `supabase/functions/dogrulama-hatirlatma/index.ts` | Reminder email for students whose verification is about to expire |

Setup: **Edge Functions → Deploy a new function → Via Editor**, use the name from the table and paste the whole file.
The function names are the endpoints the app calls; if you rename them, update the app too.

**Extra steps for the reminder email:**
1. In the **Details** tab of `dogrulama-hatirlatma`, turn **Verify JWT** off.
2. Running `08_reminder_schedule.sql` shows `hatirlatma_secret` in the result row (keep it private).
3. **Edge Functions → Secrets**: `SMTP_USER` (Gmail address), `SMTP_PASS` (Gmail app password),
   `HATIRLATMA_SECRET` (the value from step 2), optionally `APP_URL` (web address; adds a button to the email).

## Demo data

`supabase/seed/demo_data.sql` **deletes all data except the `admin@gmail.com` account** and fills the database with
realistic data for presentations: 60 students from 19 universities, 7 venue owners, 21 venues, reviews and votes,
deals and used codes, reports, applications and 180 days of usage statistics. Sign-ups, reviews, favorites and codes are
spread over 180 days, so the Statistics screen shows 7/30/90-day figures and previous-period values. It runs in a single transaction; if anything fails nothing is
deleted. If `admin@gmail.com` does not exist it stops without changing anything. The password of all demo accounts is
listed at the top of the file.

- How to run: paste it into the SQL Editor and click **Run**. All migrations and `function_grants.sql` must already be applied.
- Photos in Storage cannot be deleted with SQL; empty **Storage → venue-photos** by hand if needed.
- The file is generated by `supabase/seed/generate_demo_data.py` (`python3 supabase/seed/generate_demo_data.py > supabase/seed/demo_data.sql`).

## Deployment

The web app is deployed with EAS Hosting (same Expo account as the APK):

1. First time: `npx eas-cli@latest login`.
2. `npm run deploy:web` builds with the values in `.env` and deploys. At the end it prints two addresses: the
   **production URL** (`https://ugrak.expo.app`), which always shows the latest version, and a deployment URL
   (`https://ugrak--<code>.expo.app`), which is frozen to that one deployment. Share and bookmark the production URL.
3. Supabase → Authentication → URL Configuration: *Site URL* = this address, add `<address>/**` to *Redirect URLs*.
4. Supabase → Edge Functions → Secrets → `APP_URL` = this address.

Build only: `npm run build:web` (output in `dist/`). Single-file demo page:
`python3 scripts/tek-dosya-web.py dist demo.html`.

`.env` is not committed. The key in it is the publishable key, which is public anyway; security comes from the
database rules.

## Languages

The source language is Turkish. Text is translated to English with the `src/i18n/en.ts` dictionary as it is
rendered (`Text`, `TextInput` and `Pressable` in `src/components/native.tsx`), so error messages coming from the
database are translated as well. Text written by users (reviews, venue names, deal titles) is not translated.

- The language choice is stored on the device; on first launch the app opens in English if the device language is not Turkish.
- New on-screen text must be added to the dictionary; `tests/unit/i18n.test.mjs` finds anything missing.
- Emails (Supabase templates and the reminder) are Turkish only for now. The Turkish privacy notice is the authoritative version.

## Tests

```bash
npm test             # everything: type check + unit tests + database test
npm run test:unit    # unit tests
npm run test:db      # database access test
```

- **Unit tests** (`tests/unit/`): run the TypeScript code with Node's built-in test runner, no extra packages.
  They cover opening hours, location parsing, deal and venue rules, email checks, the profanity filter, tags,
  characters, search, error messages and translations. `sql-parity.test.mjs` checks that rules written in two places
  (app and database) stay identical.
- **Database access test** (`supabase/tests/access-rules.test.mjs`): starts a real PostgreSQL in memory, applies all
  migrations and checks more than 530 rules for guests, students, students with expired verification, venue owners,
  admins and server functions (e.g. a guest cannot take a code, a student cannot make themselves admin, a permanently
  banned user cannot sign in). `DETAY=1 npm run test:db` also prints why each blocked action was blocked.

## Project structure

```
src/
  app/                 Screens (Expo Router: one file per page)
    (tabs)/            Discover, Deals, Profile
    mekan/[id].tsx     Venue page
    panel/             Venue dashboard
    admin/             Admin dashboard
  components/          Shared components (UI, character, map, deal code, review form)
  i18n/                Language support and English dictionary
  lib/
    api/demo.ts        Demo mode data layer
    api/supabase.ts    Supabase data layer
    auth.tsx           Session, profile, verification and ban state
    tags.ts  hours.ts  rules.ts  ...   App rules
supabase/              Database (see Database files)
tests/unit/            Unit tests
docs/                  Requirements analysis
```

## Security

- The email domain is checked both in the app and in a database trigger.
- Reviews, votes, reports and deal codes are only available to students verified within the last year (RLS and functions).
- Users can only change their nickname and character; role, verification and ban columns cannot be changed.
- Reviews show only the nickname, character and university abbreviation; emails and identities never leave the database.
- Guests can only read public data and cannot run any database function.
- Venue owners never see which student used a code; nobody can see who filed a report.
- Code verification is throttled after 20 wrong attempts in 10 minutes.
- A suspended account is read-only. A permanently banned account is also blocked in Supabase Auth and its open
  sessions are closed; no new account can be created with the same email (only a SHA-256 hash of it is stored).
- Location is never sent to the server; distances are calculated on the device.
- Venue photos are resized and their location data removed before upload.
- The map uses Leaflet and OpenStreetMap; Leaflet is loaded with a pinned version and an integrity check (SRI).
- Known limitation: staff emails also end in `.edu.tr`, so staff cannot be told apart at universities that do not
  use a student subdomain (see `docs/`, Risks).
