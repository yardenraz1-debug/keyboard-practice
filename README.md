# יומן נגינה (Keyboard practice)

A practice app for keyboard: pieces split into sections, a one-tap practice timer, a metronome that remembers tempos, and chord/notes import. Installable web app: works on Android (Chrome) and iPhone (Safari, "Add to Home Screen"). Hebrew, right to left.

Same stack as Recipe Book: Next.js on Vercel, Supabase (free) for the data. The phone only talks to the app's server; the server uses the Supabase secret key.

## Build phases

| # | Phase | Status |
|---|-------|--------|
| 1 | Basics: code + name login, data saved online, installable, settings | Done |
| 2 | Pieces and sections (status, target tempo) | |
| 3 | One-tap practice timer, note for next time | |
| 4 | Metronome, tempo per section, progress | |
| 5 | Import chords and notes (link or pasted text, Hebrew and English) | |

## Setup

1. **Supabase**: SQL Editor > New query > paste `supabase/schema.sql` > Run. (Safe to run again; every phase that adds tables updates this file.)
2. **Vercel**: import the GitHub repo `keyboard-practice`, then Settings > Environment Variables:
   - `SUPABASE_URL` - Project URL (`https://xxxx.supabase.co`)
   - `SUPABASE_SECRET_KEY` - the Secret key (`sb_secret_...`)
   - `APP_CODE` - optional. Without it there is no code screen: people just pick or write their name. The admin can set a code later in Settings.
   - `CRON_SECRET` - optional
3. Redeploy, then open `/api/health` to check the settings and tables.
4. Open the app (enter the code if you set one) and write your name. The first person becomes the admin.

`vercel.json` has a daily cron (`/api/cron/keepalive`) so the free Supabase project never pauses.

## Login

`src/lib/server/auth.ts` (same model as Recipe Book): the app code, if one is set, unlocks a phone (hashed once changed, 8 wrong tries per 15 min), the phone gets a random device token in an httpOnly cookie (only its hash is stored), then the person picks a name or adds one.

| Route | What |
|---|---|
| `GET /api/me` | Is the phone unlocked, who is signed in |
| `POST /api/auth/unlock` `{code}` | App code |
| `GET/POST /api/auth/users` | Names / "I'm new" `{fullName}` |
| `PATCH /api/auth/users/[id]` `{fullName}` | Rename |
| `POST /api/auth/choose` `{userId}`, `POST /api/auth/switch` | Pick a name / switch user |
| `POST /api/settings/code` `{code}` | Admin: new app code |
| `GET /api/health` | Setup check |

## Installing on a phone

- **Android**: open the site in Chrome, then the "התקנת האפליקציה" button on the home screen or Chrome menu > "Add to home screen".
- **iPhone**: open the site in Safari > Share > "הוספה למסך הבית". The app's data lives in Supabase, so deleting the app from the phone loses nothing.

Icons: `node scripts/make-icons.mjs`.
