# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this is

"יומן נגינה": a keyboard practice app, an installable web app (PWA) for phones. The UI is **Hebrew, right to left**, and all user-facing strings (including server error messages) are in Hebrew. Stack: Next.js 16 (App Router, Turbopack, React 19, Tailwind 4) on Vercel (region `bom1`, next to the database) + Supabase (Postgres + Storage). `README.md` is the detailed feature spec: it documents every screen, route, table and algorithm by phase. Keep it up to date when you change behaviour; it's the project's main documentation.

Next.js here is newer than your training data. Per `AGENTS.md`, read the guide in `node_modules/next/dist/docs/` before using Next APIs (e.g. route handlers call `await connection()` from `next/server` for dynamic GETs; `template.tsx` uses React's `<ViewTransition>`).

## Commands

```bash
npm run dev          # predev copies Verovio into public/verovio (scripts/copy-verovio.mjs)
npm run build
npm run lint         # eslint (flat config, eslint.config.mjs)
npm test             # tsx --test tests/*.test.ts  (node:test + node:assert/strict)
npx tsx --test tests/theory.test.ts                          # one test file
npx tsx --test --test-name-pattern="spelling" tests/theory.test.ts   # one test by name
npx tsc --noEmit     # type check
node scripts/make-icons.mjs   # regenerate app icons
```

## Architecture

**The phone never talks to Supabase.** Screens call the app's own `/api/*` routes; the server uses `SUPABASE_SECRET_KEY` (`src/lib/server/db.ts`). There is no Supabase Auth: login is a custom device-token cookie (`src/lib/server/auth.ts`): an optional app code unlocks a phone, then the person picks a name. Every table is scoped by `user_id` in server code.

Layering in `src/lib/`:
- `src/lib/server/*`: `import "server-only"`; data access per domain (`pieces.ts`, `songs.ts`, `scores.ts`, `jam.ts`, ...) and integrations (`gemini.ts`, `mvsep.ts`, `fetchPage.ts`).
- `src/lib/client/*`: `"use client"` browser code (Web Audio, metronome, players, prefs in localStorage, `api.ts` fetch helper, `useApi.ts` cache).
- Top-level `src/lib/*.ts`, `src/lib/score/*`, `src/lib/jam/*`: **pure logic with no browser or server imports** (music theory, chord-sheet parsing, progression analysis, MusicXML building, beat tracking, transcription, drills). This is what `tests/` covers; new logic belongs here so it can be unit-tested.

Route handler pattern (`src/app/api/**/route.ts`): wrap the body in `handle()` from `src/lib/server/http.ts`, call `requireUser()`, read bodies with `readJson()`, throw `AppError(msg, status)` for user-facing problems. `handle()` maps `AuthError`/`AppError`/missing-config and Supabase "missing table/column/bucket" errors to JSON `{error, reason}` the screens show. On the client, `api()` (`src/lib/client/api.ts`) redirects to `/login` on `locked`/`no-user`, and any non-GET marks the `useApi` cache stale. `useApi` suspends a screen's first render during navigation so screens slide in already filled.

Database: `supabase/schema.sql` is the single idempotent schema (tables, storage buckets, grants); the user re-runs the whole file in the Supabase SQL editor. When adding tables/columns, append to it in a re-runnable way and note "re-run supabase/schema.sql" in the README. `supabase/reminders.sql` + `supabase/functions/keyboard-reminders` handle web-push reminders (pg_cron → Edge Function); that function is excluded from `tsconfig`. `/api/health` checks env vars and tables.

Navigation/UI shell: `src/app/template.tsx` drives phone-style screen transitions (forward/back/tab/zoom) with `ViewTransition`; scroll is restored by `src/lib/client/scrollMemory.ts`; the bottom tab bar's visibility rules are in `src/lib/client/tabs.ts`. Themes are CSS variables on `html[data-theme]` in `src/app/globals.css`, applied pre-paint by scripts in `src/lib/headScripts.ts` / `src/lib/client/theme.ts`; use the variables rather than hard-coded colours. `public/sw.js` is the service worker (bump `VERSION` when shell caching changes). `src/components/WhatsNew.tsx` shows a once-per-update screen (bump `NEWS_ID`).

Sheet music: scores (MusicXML/MIDI/MEI/...) are rendered with Verovio in the browser (`src/lib/client/score/`), played with sampled piano (`public/piano`). Imported sources all end up as MusicXML via `omrToMusicXml` in `src/lib/score/omr.ts`: photo scans (Gemini in `scanAi.ts`, or the homr GitHub Actions job in `scanner/` + `.github/workflows/scan.yml`, see `scanner/SETUP.md`) and audio → piano (MVSEP transcription + `src/lib/score/transcribe.ts`). `src/data/library.json` is the free score library, built by `scripts/build-library.py`.

Optional env vars (features degrade when absent; `/api/me` tells screens what's available): `APP_CODE`, `CRON_SECRET`, `GEMINI_API_KEY`, `GEMINI_SCAN_MODEL`, `GH_SCAN_TOKEN`, `MVSEP_API_TOKEN`. Required: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`.

## Conventions

- Code comments and README are plain English, written from the user's point of view ("she taps...").
- Commit messages are short plain-language descriptions of what changed for the user (see `git log`).
- `fixtures/` (saved third-party pages) and `public/verovio/` are git-ignored.
