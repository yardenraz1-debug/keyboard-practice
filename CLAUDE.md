# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

# יומן נגינה (keyboard-practice)

A practice and study app Yarden is building for his girlfriend, to help her keep up with keyboard playing. It should be easy to use and actually productive.

- Repo: `yardenraz1-debug/keyboard-practice`
- She uses an iPhone (added to the home screen from Safari). Yarden tests on his Android.
- What she plays: classical piano pieces, Israeli songs and English pop. She reads sheet music, chords over lyrics and falling notes.

`README.md` is the detailed feature spec: it documents every screen, route, table and algorithm by phase. Keep it up to date when you change behaviour.

## Rules

- UI is **Hebrew, right to left**, and all user-facing strings (server error messages included) are in Hebrew. It must work well on iPhone (iOS Safari audio and mic quirks matter).
- Free only. No paid APIs, no credit cards. Ask before adding anything that could cost money.
- Never ask Yarden to paste keys, passwords or secrets into the chat. Walk him through entering them in Vercel, Supabase or GitHub himself.
- Start new features with a short plan, then build phase by phase. At the end of each phase, stop and explain how to test it on the phone.
- Keep the existing design (pastel themes, rounded cards) for new screens.
- Test before every commit: build, lint, tests, and a phone-size browser check where possible.
- Write explanations in plain, simple language. Never use en or em dashes; use only the plain hyphen "-".
- The theory app shares this Supabase project, using tables prefixed with `theory_`. Don't touch those tables.

## Commands

```bash
npm run dev          # predev copies Verovio into public/verovio (scripts/copy-verovio.mjs)
npm run build
npm run lint         # eslint (flat config, eslint.config.mjs)
npm test             # tsx --test tests/*.test.ts  (node:test + node:assert/strict)
npx tsx --test tests/theory.test.ts                                  # one test file
npx tsx --test --test-name-pattern="spelling" tests/theory.test.ts   # one test by name
npx tsc --noEmit     # type check
node scripts/make-icons.mjs   # regenerate app icons
```

Next.js here is newer than your training data. Per `AGENTS.md`, read the guide in `node_modules/next/dist/docs/` before using Next APIs (for example, route handlers call `await connection()` from `next/server` for dynamic GETs; `template.tsx` uses React's `<ViewTransition>`).

## Stack

- Same setup as Recipe Book: an installable web app (PWA) on Vercel (region `bom1`, next to the database) with its own Supabase project (free plan). Next.js 16 (App Router, Turbopack, React 19, Tailwind 4).
- Everything is synced to Supabase, so deleting the app from the phone loses nothing.
- Schema in `supabase/schema.sql`. Yarden re-runs it himself in the Supabase SQL Editor when it changes.

## Features

- Login: she just picks her name. No login code: `APP_CODE` was removed on purpose (the code in `auth.ts` still supports one, but leave it unset).
- One-tap practice timer, a metronome that remembers tempo per section, pieces split into sections.
- Main focus: search songs and study from live notes inside the app. "Live" means the current note is highlighted during playback, plus a clean view and search.
- Import chords and notes from Hebrew and English chord sites, with a "paste the text" option when a site blocks reading.
- Import from photos: chord-sheet photos and sheet-music photos. The sheet-music scanner runs on GitHub Actions (Hugging Face needed a paid plan).
- Jazz section "אלתור ושירה": she sings and improvises over backing generated inside the app (piano, bass, drums, sax or trumpet) over jazz standards. Key and tempo change, vocal range, recording herself over the band, chord and scale hints, example solos, trading fours.
- Songs to sheet music (in progress): she uploads a song, the piano track is separated and turned into notes in the app. Uses the free MVSEP route (no credit card). If quality is poor, switch to the Modal cloud-GPU option.
- Daily practice of 10 chords (named with or without an inversion, played on the in-app keyboard, the last 2 slightly harder, e.g. sus4), plus a daily reminder notification like the theory app's. Built (`/practice/chords`, see README "Daily chords and reminders").

## Architecture

**The phone never talks to Supabase.** Screens call the app's own `/api/*` routes; the server uses `SUPABASE_SECRET_KEY` (`src/lib/server/db.ts`). There is no Supabase Auth: login is a custom device-token cookie (`src/lib/server/auth.ts`). Every table is scoped by `user_id` in server code.

Layering in `src/lib/`:
- `src/lib/server/*`: `import "server-only"`; data access per domain (`pieces.ts`, `songs.ts`, `scores.ts`, `jam.ts`, ...) and integrations (`gemini.ts`, `mvsep.ts`, `fetchPage.ts`).
- `src/lib/client/*`: `"use client"` browser code (Web Audio, metronome, players, prefs in localStorage, the `api.ts` fetch helper, the `useApi.ts` cache).
- Top-level `src/lib/*.ts`, `src/lib/score/*`, `src/lib/jam/*`: **pure logic with no browser or server imports** (music theory, chord-sheet parsing, progression analysis, MusicXML building, beat tracking, transcription, drills). This is what `tests/` covers; new logic belongs here so it can be unit-tested.

Route handler pattern (`src/app/api/**/route.ts`): wrap the body in `handle()` from `src/lib/server/http.ts`, call `requireUser()`, read bodies with `readJson()`, throw `AppError(msg, status)` for user-facing problems. `handle()` turns `AuthError`, `AppError`, missing config and Supabase "missing table/column/bucket" errors into JSON `{error, reason}` the screens show. On the client, `api()` (`src/lib/client/api.ts`) sends the phone to `/login` on `locked`/`no-user`, and any non-GET marks the `useApi` cache stale. `useApi` suspends a screen's first render during navigation so screens slide in already filled.

Database: `supabase/schema.sql` is the single re-runnable schema (tables, storage buckets, grants). When adding tables or columns, add them in a re-runnable way and note "re-run supabase/schema.sql" in the README. `supabase/reminders.sql` + `supabase/functions/keyboard-reminders` handle web-push reminders (pg_cron calls the Edge Function); that function is excluded from `tsconfig`. `/api/health` checks env vars and tables.

Navigation and UI shell: `src/app/template.tsx` drives phone-style screen transitions (forward, back, tab, zoom) with `ViewTransition`; scroll is restored by `src/lib/client/scrollMemory.ts`; the bottom tab bar's rules are in `src/lib/client/tabs.ts`. Themes are CSS variables on `html[data-theme]` in `src/app/globals.css`, applied before the first paint by scripts in `src/lib/headScripts.ts` and `src/lib/client/theme.ts`; use the variables rather than hard-coded colours. `public/sw.js` is the service worker (bump `VERSION` when shell caching changes). `src/components/WhatsNew.tsx` shows a once-per-update screen (bump `NEWS_ID`).

Sheet music: scores (MusicXML, MIDI, MEI, ...) are rendered with Verovio in the browser (`src/lib/client/score/`) and played with a sampled piano (`public/piano`). Imported sources all end up as MusicXML via `omrToMusicXml` in `src/lib/score/omr.ts`: photo scans (Gemini in `scanAi.ts`, or the homr GitHub Actions job in `scanner/` + `.github/workflows/scan.yml`, see `scanner/SETUP.md`) and audio to piano (MVSEP transcription + `src/lib/score/transcribe.ts`). `src/data/library.json` is the free score library, built by `scripts/build-library.py`.

Env vars: required `SUPABASE_URL`, `SUPABASE_SECRET_KEY`. Optional (features turn off when absent; `/api/me` tells screens what is available): `CRON_SECRET`, `GEMINI_API_KEY`, `GEMINI_SCAN_MODEL`, `GH_SCAN_TOKEN`, `MVSEP_API_TOKEN`, and `APP_CODE` (kept unset, see Features).

## Conventions

- Code comments and the README are plain English, written from her point of view ("she taps...").
- Commit messages are short plain-language descriptions of what changed for her (see `git log`).
- `fixtures/` (saved third-party pages) and `public/verovio/` are git-ignored.
