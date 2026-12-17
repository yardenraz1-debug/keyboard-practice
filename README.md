# יומן נגינה (Keyboard practice)

A practice app for keyboard: pieces split into sections, a one-tap practice timer, a metronome that remembers tempos, and chord/notes import. Installable web app: works on Android (Chrome) and iPhone (Safari, "Add to Home Screen"). Hebrew, right to left.

Same stack as Recipe Book: Next.js on Vercel, Supabase (free) for the data. The phone only talks to the app's server; the server uses the Supabase secret key.

## Build phases

| # | Phase | Status |
|---|-------|--------|
| 1 | Basics: name login (code optional), data saved online, installable, settings | Done |
| 2 | Pieces and sections (status, target tempo) | Done |
| 3 | Live notes player: sheet music with the current note lit, piano sound, speed, bar loops, one-hand practice, falling notes; opens MusicXML / MIDI / MEI / Humdrum / ABC | Done |
| 4 | Free score library: search in Hebrew or English, opens in the player, auto sections | Done |
| 5 | Songs: chords over lyrics from any chord site (link, share or paste), transpose, simple chords, chord shapes, play-along, auto-scroll | Done |
| 6 | Practice timer and metronome: one tap, runs on every screen, tempo per section, daily goal, streak, history, ideas for today | Done |
| 7 | Improvisation and singing (אלתור ושירה): a jazz band plays standards' chord charts; key and tempo, hints, vocal range, recording, horns and example solos | Done (re-run supabase/schema.sql: jam_profiles, jam_takes, 'takes' bucket) |
| + | Chord tools: name the chord under the pressed keys, every way to play a chord with fingering, next-chord helper with 7 styles, famous progressions and substitutions, circle of fifths, modes and scales | Done |
| + | Long press on songs, pieces, sections, score files and practice sessions: a menu like a phone app (open, practice, rename, status, move, delete) | Done |

## Setup

1. **Supabase**: SQL Editor > New query > paste `supabase/schema.sql` > Run. (Safe to run again; every phase that adds tables updates this file.)
2. **Vercel**: import the GitHub repo `keyboard-practice`, then Settings > Environment Variables:
   - `SUPABASE_URL` - Project URL (`https://xxxx.supabase.co`)
   - `SUPABASE_SECRET_KEY` - the Secret key (`sb_secret_...`)
   - `APP_CODE` - optional. Without it there is no code screen: people just pick or write their name. The admin can set a code later in Settings.
   - `CRON_SECRET` - optional
   - `GEMINI_API_KEY` - optional, reading chord-sheet photos (same free key as Recipe Book)
   - `GH_SCAN_TOKEN` - optional, lets the app start the sheet-music scanner (see `scanner/SETUP.md`)
   - `MVSEP_API_TOKEN` - optional, songs -> piano sheet (a free account at mvsep.com; the token is shown on mvsep.com/en/full_api when logged in)
3. Redeploy, then open `/api/health` to check the settings and tables.
4. Open the app (enter the code if you set one) and write your name. The first person becomes the admin.

`vercel.json` has a daily cron (`/api/cron/keepalive`) so the free Supabase project never pauses.

## Photos (chord sheets and sheet music)

- **Chord-sheet photo** ("📷 צילום" in new song): up to 4 photos, shrunk on the phone, read by Gemini into ChordPro (`songFromPhotos` in `src/lib/server/songs.ts`, `src/lib/server/gemini.ts` from Recipe Book). Needs `GEMINI_API_KEY` (the same free key as Recipe Book).
- **Sheet-music photo** (`/scan`, "📷 צילום תווים" in היצירות שלי): up to 8 pages (preview, turn, reorder), uploaded one by one to the private `scans` bucket (`src/lib/server/scans.ts`), then read by one of two readers. The result is saved as a score and opens in the live notes player (scrolling, sound, cursor, loops).
  - **AI** (default; needs only `GEMINI_API_KEY`, free tier): the phone asks `POST /api/scans/[id]/read` once per page (each call up to 5 minutes, `maxDuration = 300`). Gemini (`src/lib/server/scanAi.ts`, thinking "medium"; `GEMINI_SCAN_MODEL` can name a preferred model) returns only what is printed, as compact JSON: each measure's notes per staff and voice with the written pitch, the accidental printed before it, value, dots, chords, ties and triplets. `src/lib/score/omr.ts` (unit-tested, checked against Verovio) builds the MusicXML: it applies the key signature and accidentals carried through the bar (and over ties), makes every staff of every bar add up to the time signature (short bars filled with a rest, long ones trimmed, a pickup kept), and joins the pages. Pages read so far wait as JSON next to the photos; a passing problem (quota, timeout) can be retried from the same page.
  - **homr scanner**: a GitHub Actions job (`.github/workflows/scan.yml`, `scanner/`) reads them with [homr](https://github.com/liebharc/homr) (AGPL-3.0), page by page with progress, joins them into one MusicXML and writes it back; the app saves it as a score (`source = scan`) and opens the player with a note that scans may have mistakes. In a test, a phone-like photo of Bach's Minuet in G came out with about 9 in 10 notes right, about 20-40 s per page. homr needs ~1.2 GB of memory, more than free hosting tiers give. Setup: `scanner/SETUP.md` (`GH_SCAN_TOKEN` in Vercel, two GitHub secrets).
- `/api/me` tells the screens whether `ai` and `scanner` are set up; `/api/health` lists both.

| Route | What |
|---|---|
| `POST /api/scans` `{pages, title?}` | New scan |
| `PUT /api/scans/[id]/pages/[n]` | One page photo (raw JPEG/PNG) |
| `POST /api/scans/[id]/start` | Start the GitHub Actions job (homr) |
| `POST /api/scans/[id]/read` | Read the next page with AI (call until done) |
| `GET /api/scans/[id]` | Progress; when done, the new score's id |

## Songs -> piano sheet ("🎧 תווים משיר")

`/audio` (from היצירות שלי): she picks a song file (MP3, M4A, WAV...) and gets the piano part as a two-hand sheet in her pieces.

1. **Beat, on the phone** (`src/lib/client/songBeats.ts`): the song is decoded to mono 22 kHz and `src/lib/score/beats.ts` (unit-tested) finds the onset curve (spectral flux over log-spaced bands, plus a low-band curve for the kick drum), the tempo (autocorrelation counting 1-4 periods, leaning towards ~110 BPM) and the beats (dynamic programming, Ellis 2007 / librosa). If the phone can't decode the file, the beat is found later from the notes.
2. **Upload**: songs are bigger than a Vercel request, so the phone uploads straight to the private `audio` bucket with a signed upload link (`POST /api/audio`).
3. **MVSEP** (`src/lib/server/mvsep.ts`): `POST /api/audio/[id]/start` sends MVSEP a signed download link with algorithm 113, Transkun (piano -> MIDI), option "extract piano first" (or "directly from mixture" when she says the recording is only piano). Free registered account: 50 jobs a day, one at a time, up to 10 minutes per file. MVSEP calls `/api/audio/hook?id&k` when done (the secret is per song; the server then asks MVSEP itself), and the phone's polling (`GET /api/audio/[id]`) or opening היצירות שלי (`GET /api/audio`) also finish a job whose call back was missed.
4. **Sheet** (`src/lib/score/transcribe.ts`, unit-tested): the MIDI notes + the beats -> beat level brought to 55-165 BPM, which beat is "one" (kick-drum accents, harmony changes, bass notes), notes snapped to sixteenths (swung eighths written straight), key by Krumhansl-Kessler profiles (spelling of black keys by key; minor's raised 6th and 7th), hands split around middle C with each hand's recent range and chords kept together, each hand a stream of chords; then `omrToMusicXml` writes the MusicXML. Saved as a score (`source = audio`, the player shows a note that it's a draft); the song file and MVSEP's copy are deleted.

In a test with a synthesized song (drums, bass, piano at 92 BPM with an upbeat, MIDI with timing jitter, 6 extra soft notes and 2 missing ones), all 136 notes MVSEP "wrote" came back at the right beat and length, the bars started at the right place, and the extra notes were dropped. Limits: one voice per hand (a chord held under a moving melody is shortened), 4/4 or 3/4 (she picks), the tempo can come out doubled for slow ballads.

| API | |
|---|---|
| `POST /api/audio` `{fileName, size, title?, pianoOnly?, beatsPerBar?}` | New song + a signed upload link |
| `POST /api/audio/[id]/start` `{beats, accents, duration}` | Send it to MVSEP |
| `GET /api/audio/[id]`, `GET /api/audio` | Progress (checks MVSEP), recent songs |
| `POST /api/audio/hook?id&k` | MVSEP's call back |

## Daily chords and reminders

- **10 chords a day** (`/practice/chords`, from the practice screen): the app names a chord, in root position or an inversion; she taps its keys on the keyboard and checks. Right = exactly the chord's notes (any octave, doubling fine) with the inversion's note lowest; a wrong answer marks the wrong keys, names the missing notes and shows and plays the chord. Three levels (major/minor; + 7, maj7, m7; + dim, aug, sus4, m7b5, dim7); half of the first 8 inverted, and the last 2 are a "⭐ challenge" a step above the level (sus2, sus4, dim, aug, 7 at the first; up to 7sus4, m(maj7), 6, always inverted, at the top). The same day and level give the same 10 chords (`src/lib/chordDrill.ts`, unit-tested). The round is saved as a practice session ("🎹 10 אקורדים יומיים", with the score), so it counts towards the daily goal and streak.
- **Three more daily drills** (`src/lib/drills.ts`, unit-tested; the shared frame is `src/components/practice/DrillShell.tsx`), each 10 a day, the same for the whole day and level, saved as practice sessions:
  - `/practice/ear` 👂 hearing chords: a chord is played (any root and inversion), she picks its kind (levels: major/minor/dim/aug; + sus2, sus4, 7, maj7, m7; + m7b5, dim7, 7sus4, m(maj7), 6). After a wrong guess she can hear her guess on the same root next to the right chord.
  - `/practice/clef` 🎼 reading the bass clef: 3 notes per question on an F-clef staff drawn with Leipzig font shapes (`BassStaff.tsx`); she names them one by one (levels: on the staff; ledger lines C2-E4, one in every question; + sharps and flats). Each answer plays the note.
  - `/practice/scales` 🎶 scales and modes: "F# מינור הרמוני", "D מיקסולידי"... she presses the notes in any octave (levels: major and the three minors; + the church modes; + pentatonics, blues, whole tone, Phrygian dominant, Lydian dominant, altered). A wrong answer shows the scale spelled, its formula and on the keyboard, and plays it.
- **Daily reminders** (the practice screen and the end of the chord quiz), the same way as the theory app: one notification at her time, and a second later only if she hasn't reached the day's practice goal. Each phone turns them on for itself (on iPhone only when installed on the home screen). The app's server saves the subscription in `push_subs`; Supabase sends: the pg_cron job `keyboard-reminders` calls the Edge Function `keyboard-reminders` (`supabase/functions/keyboard-reminders`) every 5 minutes, and `kb_push_claim_due_v2` picks who is due. Setup: `supabase/reminders.sql`, then `supabase/followup.sql`. The home and timer screens and first reminder suggest up to three optional extra minutes after a short or missed day. The second reminder uses remaining time. Times less than 30 minutes apart are combined, using the theory app's web push keys in Vault. `POST /api/reminders` `{sub, enabled, remind, nudge, tz}`, `POST /api/reminders/test` `{endpoint}`.

## Improvisation and singing (phase 7)

`/jam` (the 🎤 card on the home screen): she picks a tune and a band generated in the app plays it while she sings and improvises. Free, offline, no recordings needed.

- **Library** (`src/lib/jam/standards.ts`): 22 chord charts (blues in F, Bb, minor, waltz; So What, Autumn Leaves, Blue Bossa, The Girl from Ipanema, Summertime, Fly Me to the Moon, Satin Doll, Take the A Train, Doxy, There Will Never Be Another You, Lady Bird, Misty, Solar, Stella by Starlight, Rhythm Changes, All the Things You Are, and II-V-I drills in all keys). Chords only: no melodies or lyrics. A chart is lettered sections ("| Cm7 F7 | Bbmaj7 |", "%" repeats a bar) played in a form ("AABA"); `src/lib/jam/chart.ts` reads it, splits beats between chords, and moves it to any key with spelling for that key.
- **The band** (`src/lib/jam/arranger.ts`, unit-tested): for each chorus, a walking bass (root on each new chord, scale or chord steps, then a half step, a 5th or a scale step into the next chord; "in two" for the head of a swing tune and for ballads), rootless piano voicings (A and B forms, chosen to move least) with comping rhythms (Charleston, pushes, space), and drums (swing ride with hi-hat on 2 and 4, brushes for ballads, cross-stick bossa, jazz waltz). A seed makes every chorus different but repeatable. `src/lib/jam/jazzChord.ts` knows each chord's kind, tones, guide tones, scale and voicings (a plain V7 going to a minor chord gets the b9 sound).
- **Sound** (`src/lib/client/jam/`): `band.ts` schedules blocks (count-in, intro of the last 4 bars, choruses, ending chord) a quarter second ahead on the shared sound engine, with swing by tempo; key, feel and tempo can change while it plays (from the next bar). Piano and bass are FluidR3 GM samples (CC BY 3.0; bass in `public/instruments/bass`, kept offline by the service worker); the drums are synthesized once into buffers (`drums.ts`). Levels were balanced by measuring each instrument.
- **Screen**: the current and next chord big, beat dots, the chart with the current bar lit (tap a bar to start or jump there), key ± (with the new key's name), tempo, feel, number of choruses (or ∞), count-in, intro, and a mixer (🎚️: piano, bass, drums, horns).
- **Hints** (`src/lib/jam/hints.ts`, unit-tested; `HintsCard`, `HintKeys`): for the chord playing now, the scale that fits (Dorian, Mixolydian, altered...), its notes on a keyboard in her range (root and guide tones strong, other chord tones lighter, colour notes in the second colour, notes to lean on less marked), names in דו רה מי with their degree, and how the two guide-tone lines move to the next chord ("C goes down a half step to B, F stays"). With 🎙️ on, the note she sings is ringed on the keyboard and named, green when it fits.
- **Vocal range** (`VocalRangeSheet`, pitch detector `src/lib/jam/pitch.ts` = YIN, unit-tested with synthetic tones): she sings her lowest and highest comfortable notes (or picks a voice type, or adjusts by half steps). Each tune then suggests a key (`suggestSteps`: the usual span of a standard, a 5th below to a 6th above the tonic, centred in her range). Saved in Supabase (`jam_profiles`, with her key/tempo/feel per tune) through `/api/jam/profile`, and on the phone for offline.
- **Recording** (`src/lib/client/jam/recorder.ts`): ⏺ asks for the microphone first, starts the band, and records one stereo file: the band on the left (taken from the app's own output, clean) and her microphone on the right (no echo cancellation or auto-gain, for a natural voice). On iPhone the audio session switches to "play-and-record" while the microphone is on, and the sound engine is held so it is never swapped mid-take. It stops with the band (or ⏹, or after 6 minutes) and uploads through `/api/jam/takes` to the private `takes` bucket (`jam_takes` rows). The player (`takePlayer.ts`) splits the channels: separate volumes for band and voice, a sync control to move her voice earlier or later (phones and Bluetooth headphones add delay; the starting value comes from the browser's reported latency), seeking, sharing as one mixed WAV file (`src/lib/jam/wav.ts`), and delete. All takes at `/jam/takes`; each tune lists its own.
- **Modes** (`src/lib/jam/modes.ts`, unit-tested): the seven modes of major, the seven of melodic minor (Lydian dominant, Locrian #2, Altered...), harmonic minor and Phrygian dominant, major and minor pentatonic, blues, the two diminished scales and whole tone, each with its formula, the note that gives it its colour, its mood, the chord it fits and the scale it comes from ("D Dorian = C major from D"), spelled the clearest way (Db Dorian is written C# Dorian). In the hints she picks the mode for each kind of chord (★ = the usual one; e.g. Aeolian or Phrygian instead of Dorian over minor chords, blues or Lydian dominant over dominants); the keyboard, the notes and the "lean on less" notes follow her choice (a scale note a half step above a chord tone, except b9/b13 on dominants), the colour note is outlined, and ▶ plays the scale in her range. The choice is kept per kind of chord. **🎶 מודוסים וסולמות** (`/tools/modes`, a card under "כלים"): every mode on any root, with keyboard, notes and degrees, the brightness ladder of the major modes, how each differs from major, and ▶ to hear it.
- **Horns and example solos** (`src/lib/jam/solo.ts`, unit-tested): tenor sax and trumpet are FluidR3 GM samples (CC BY 3.0, `public/instruments/sax`, `trumpet`). Backgrounds: two horns holding guide tones that move as little as possible, only behind her. Example solos, written by the app (phrases with rests, chord tones on the beats, scale steps between, a half step into each new chord, a rhythmic motif that returns, a held note to end each phrase) on sax, trumpet or piano, in three modes: one chorus of solo then hers, trading 4 bars, and call and response (a short singable 2-bar phrase in her range, then 2 bars for her to echo). The solo strip draws the notes of the current 4 bars as they play and shows "🎤 תורך!" on her bars, with the phrase to echo in דו רה מי.

## Bottom tabs

Like the theory app: **🧰 כלים** (`/`: greeting, practice, improvisation and singing, and the tools), **🎤 השירים שלי** (`/songs`) and **🎼 היצירות שלי** (`/pieces`: pieces, the score library, photos and files of sheet music). The tab bar (`src/components/TabBar.tsx`, rules in `src/lib/client/tabs.ts`) shows on the three tabs and the lists and tools reached from them, not on screens with their own controls at the bottom (a song, the player, play-along, practice). Back buttons return to the tab a screen belongs to, and the practice pill sits above the tabs.

## Themes

- Settings → 🎨 עיצוב: **פסטל רך** (default: blush and mint, Fredoka), **שנהב ועץ** (ivory and walnut, Frank Ruhl Libre headings), **לילה בקונצרט** (dark with gold), **מרווה וטרקוטה** (sage and terracotta, Heebo), **לבנדר** (the original purple, Rubik), and **אוטומטי** (pastel by day, concert night when the phone is in dark mode). Kept on the phone.
- Every colour comes from CSS variables in `src/app/globals.css` (`html[data-theme]`), including the keyboards' hand colours, the falling-notes stage and, in the dark theme, the status chips. The choice is applied before the first paint by a small script in the layout (`THEME_SCRIPT` in `src/lib/client/theme.ts`), and the phone's status bar follows the theme. Sheet music stays on white paper in every theme.
- Fonts are self-hosted by `next/font`; only the default theme's font is preloaded. The app icon is drawn in the pastel colours (`node scripts/make-icons.mjs`).

## Practice timer and metronome (phase 6)

- **Home**: the big "▶ התחלת תרגול" button (while a session runs it shows the running time), today's minutes in a ring against the daily goal, 🔥 days in a row, the last 7 days, the note from last time, and one idea for today.
- **`/practice`**: "▶ התחלה" starts the timer at once (free practice); pick what is being practiced before or during (a section, a whole piece, a song). 💡 ideas for today (`ideasForToday` in `src/lib/practiceStats.ts`): sections still being learned that waited longest (almost-done first, at most two per piece), and a repertoire piece not played for 3+ days. Deep links `/practice?section=` / `?piece=` / `?song=` start practicing that (from the long-press menus, the section sheet and home).
- While practicing: pause/continue, today's progress against the goal, "🎼 לתווים" / "🎤 לשיר" opens the music while the **timer keeps running**: it is kept on the phone (`src/lib/client/practiceTimer.ts`, survives switching apps and reloading) and shown on every screen by `PracticeBar` (top on the player and song screens, bottom elsewhere) with ⏸.
- **Finish**: minutes (can be corrected if she forgot to stop), for a section the tempo reached (saved as the section's current tempo) and its status, and a 📝 note for next time. Saved in `practice_sessions`.
- **Metronome** (`src/lib/client/metronome.ts`, `src/components/MetronomePanel.tsx`, also on its own at `/tools/metronome`): clicks scheduled ahead on Web Audio, accented first beat, 2-6 beats per bar, subdivisions (♩ ♫ triplets ♬), tap tempo, tempo words (Andante...), 🎯 jump to the section's target, and 🚀 a speed trainer (+N BPM every M bars up to a goal). One metronome for the app: it keeps ticking on other screens until stopped (🥁 pill). Starting a section sets it to the section's current tempo (or 75% of the target).
- **`/practice/history`**: daily goal (10-60 minutes), this week / streak / days practiced in 30, two weeks of bars, 🥁 tempo progress per section (first → last / target, with a small chart), and every session by day (long press to delete). The section sheet shows the section's tempo chart and "⏱️ לתרגל את הקטע עכשיו".
- Tables: `practice_sessions` and `users.goal_minutes` (re-run `supabase/schema.sql`). API: `GET/POST /api/practice`, `DELETE /api/practice/[id]`, `PATCH /api/practice/goal`. Stats logic unit-tested in `tests/practiceStats.test.ts`.

## Long press

- Like a phone app (`src/lib/client/longPress.ts` and `src/components/ActionSheet.tsx`, from Recipe Book): hold a song, a piece, a section, a score file or a practice session for half a second to get its menu: open, practice, rename, move a piece to learning / repertoire / archive, a section's status in one tap, move a section up or down, delete (asks once more). A short tap still opens it. The browser's own long-press menu is turned off outside text fields (`NoBrowserMenu`).

## Chord tools ("כלים" on the home screen)

- **🎡 מעגל הקווינטות** (`/tools/circle`): tap a major key (outer ring) or minor key (inner ring): key signature (which ♯/♭, in order, with solfège), the relative key, the two neighbours, the seven chords of the key (coloured on the circle: they sit together) with sound, the scale on the keyboard (▶ plays it), and how to read the circle. Opens the progression helper in that key; the helper's 🎡 button opens the circle on its key. Logic: `circleKey`, `keySignature`, `scaleNotes`, `scaleChords` in `src/lib/theory.ts` (tested).


- **🎼 אקורדים** (`/tools/chords`), two tabs:
  - **🔍 זיהוי אקורד**: a 2-octave keyboard (3 on a wide screen, ◀ / ▶ moves an octave); tap keys to press or release them, each plays its note. It names the chord and lists every other name the same keys can have, by the bass (C E G A = C6, or Am7/C), with the inversion (מצב יסודי / היפוך ראשון / שני / שלישי), chords without their fifth and slash chords (C/D). For the chosen name: each note's role (שורש, טרצה קטנה, קווינטה מוקטנת...), its distance from the bass and the interval between neighbouring notes, in Hebrew. Nothing recognized: "add A to get Am7". The pressed keys are kept on the phone.
  - **🎹 בניית אקורד**: pick a root (tap a black-key root again for the other spelling: C# / Db) and one of 30 types (maj, m, dim, aug, sus2, sus4, 7, maj7, m7, 6, add9, m7b5, dim7, 9, and jazz/soul colours: 6/9, m11, 13, 7b9, 7#9, 9sus4, maj7#11). Shows the notes spelled properly (Cdim = C Eb Gb) with each interval, and every way to play it: each inversion in the right hand and in the left hand, and two-hand shapes (root octave in the left hand, the chord near middle C in the right; 9th chords leave the root out of the right hand). Finger numbers on the keys and as text ("יד ימין: 1-2-5"); ▶ plays each shape.
  - Fingering rule (`fingering` in `src/lib/theory.ts`): triads right hand 1-3-5 / 1-2-5 / 1-3-5 and left hand 5-3-1 / 5-3-1 / 5-2-1 (the finger next to the pinky is 2 when that gap is a fourth); four notes 1-2-3-5 (1-2-4-5 when the top two are a second apart) and 5-3-2-1.
- **🔀 מהלך אקורדים** (`/tools/progression`): pick a **style**: 🎼 בסיסי, 🎤 פופ, 🎸 רוק, 🎷 בלוז, 🎺 ג'אז, 🙌 גוספל וסול, 🪘 מזרחי ופלמנקו. Add chords from the style's palette for the key (jazz: maj7/m7/7, tritone subs, passing diminished; blues: I7 IV7 V7; soul: 9ths and 13ths; Mizrahi: harmonic minor, ♭II), or type them ("Am F C G").
  - It finds the key (or pick one), marks each chord with its degree (I, ii7, V7/ii, ♭II7, ♭VII7, #i°7...) and function (טוניקה / סובדומיננטה / דומיננטה, by colour), draws a tension graph and names the ending (קדנצה אותנטית / פלגאלית / מדומה / פריגית / מיקסולידית, חצי קדנצה, תחליף טריטון, דלת אחורית).
  - **Famous progressions** (`src/lib/patterns.ts`, 43 of them: ציר הפופ, Doo-wop, הקנון של פכלבל, הדרך המלכותית, רוק מיקסולידי, בלוז 12/8 תיבות, בלוז ג'אזי ומינורי, ii-V-I, טרנאראונדים, תחליף טריטון, הדלת האחורית, מוקטן מעבר, רית'ם צ'יינג'ס, שינויי קולטריין, 1-4-7-3-6-2-5-1, IV-iv-I, ניאו-סול, קדנצה אנדלוסית, חיג'אז...): it recognizes them in her chords (any key, loops from any starting chord, repeated chords ignored), says what comes next in the one she is in the middle of, and lists them by style: ▶ hear, "להתחיל מזה", "➕ בסוף המהלך".
  - **Next chord** for ⬆️ להגביר מתח, ↔️ לשמור על המתח, ⬇️ להרפות, with the reason; moves typical of the style weigh more (ii-V and tritone subs in jazz, V-IV-I in the blues, ♭VII-I in rock, IV-iv-I in gospel, ♭VI-V and ♭II-I in Mizrahi). A chord that continues a famous progression is marked 🎯.
  - **Tap a chord**: what it does, and substitutes: richer versions, same function, tritone sub, backdoor, 7b9 / 7sus4, relative major/minor, borrowed iv, a secondary dominant into the next chord; or chords to put before it (its ii, its V7, a passing diminished). ↶ undoes any change.
  - ▶ plays the whole progression, 💾 saves it as a song.
- Logic in `src/lib/theory.ts`, `src/lib/progression.ts` and `src/lib/patterns.ts` (no browser code, unit-tested in `tests/theory.test.ts` and `tests/progression.test.ts`; every pattern is checked to produce chords the app can read and play). No database tables.

## Songs and chords (phase 5)

- **New song** (`/songs/new`): search Tab4u / Ultimate Guitar / any site (opens a Google search for the song), then bring it in by **link** (the server reads the page), by the **Android Share menu** (`share_target` in the manifest opens `/songs/new?url=...`), by **📋 paste from clipboard**, or by pasting the words and chords. Saved per person (`songs` table), for personal use.
- **Reading chord sheets** (`src/lib/chords.ts`, `src/lib/songPage.ts`, unit-tested): chord lines over lyric lines (by character position, snapped to the start of a word when a site is one character off, Hebrew included), ChordPro `[C]text`, Ultimate Guitar `[ch]C[/ch]` and its page JSON, section titles ("פזמון:", "[Chorus]"). From a page: the longest run of chord lines with their words, without menus or footers. Stored as ChordPro text.
- **Song screen** (`/song/[id]`): chords over the words (Hebrew right to left, English left to right), transpose by semitones (sharps or flats by the key), 🌱 simple chords (drops 7ths, sus, add, bass), text size, 🎹 the shape of every chord on a keyboard (tap a chord: big keyboard, note names, play it). **Play-along** (`src/lib/client/songPlayer.ts`): steps through the chords at a tempo (BPM, 2/4/8 beats per chord), plays each chord on the piano, lights it up and keeps it in view, shows the next chord; tap a chord to jump there. **📜 auto-scroll** with speed. ✏️ edit the text, title and artist; delete. Her choices are saved with the song.
- Links that can't be read (a site blocking servers, no chords found) say so and suggest copying the text instead.

| Route | What |
|---|---|
| `GET/POST /api/songs` | My songs / new `{url}` or `{text, title?, artist?}` |
| `GET/PATCH/DELETE /api/songs/[id]` | A song / edit `{title?, artist?, content?, settings?}` / delete |

## Score library (phase 4)

- **`/library`** ("🔎 ספריית יצירות" on the home screen): 269 piano pieces with full sheet music. Search in Hebrew or English ("מוצרט", "לאליזה", "fur elise", "מארש טורקי"); accents, niqqud, final letters and quote marks don't matter (`src/lib/library.ts`, unit-tested). Filters: 🌱 easy for beginners, by composer.
- **Opening** a piece (`POST /api/library/open {id}`) fetches the file from its collection (only addresses in the catalog) and saves it as her piece; next time the saved copy opens, and the list marks it "✓ ביצירות שלי".
- **Auto sections**: in the player, a piece without sections offers "לחלק לקטעים של N תיבות?" (4 / 8 / 16 bars by length), so each section can be looped right away.
- **Catalog**: `src/data/library.json`, built by `scripts/build-library.py` from local clones of the collections. Only clearly licensed collections:
  - [MuseTrainer library](https://github.com/musetrainer/library): well-known piano pieces marked public domain (modern copyrighted pieces mislabeled there are left out: "Mariage d'Amour"/"Spring Waltz", "Hungarian Sonata", Luo Ni's "G minor Bach").
  - Craig Stuart Sapp's Humdrum editions (CC BY-NC-SA 4.0, non-commercial): Mozart and Haydn piano sonatas, Scarlatti keyboard sonatas, Scott Joplin.
  - Left out: collections with no license (all rights reserved by default) or "rights reserved" in their files, e.g. the Humdrum Beethoven sonatas, Chopin preludes/mazurkas, Bach WTC.

## Live notes player (phase 3)

- **Open a file**: "📂 פתיחת קובץ תווים" on the home screen (makes a new piece) or "➕ הוספת קובץ תווים" on a piece. MusicXML (`.musicxml`, `.xml`, `.mxl`), MIDI (`.mid`), MEI, Humdrum (`.krn`), ABC, up to 4 MB. Saved in the private `scores` bucket (`src/lib/server/scores.ts`); title and composer are read from inside the file when there.
- **Player** (`/s/[id]`): a vertical cursor glides along the sheet between note onsets (over the staves of the current line) and the page follows it. The sheet is drawn by [Verovio](https://www.verovio.org) (LGPL) in the browser, laid out for the phone's width, zoom 🔍. While playing, the sounding notes light up and the page follows; tap a note to jump there. "מקלדת" shows falling notes on a keyboard (right hand purple, left teal). MIDI files have no sheet, only the keyboard.
- **Practice controls**: speed 25-150% (🐢 / 🐇, with the BPM), 🔁 loop bars (by number, or one of the piece's sections named like "תיבות 9-16"), one-hand mode (her hand is silent, the other plays), back to start. The screen stays on while playing.
- **How**: `src/lib/score/model.ts` turns Verovio's timemap (or a MIDI file) into one timeline of notes with staff and bar numbers (unit-tested); `src/lib/client/score/player.ts` schedules them on Web Audio a quarter second ahead; `piano.ts` plays recorded piano samples (FluidR3 GM by Frank Wen, CC BY 3.0, every 3rd note in `public/piano`, pitched in between).
- Verovio's engine (`verovio-module.mjs`, and `verovio-module-hum.mjs` for Humdrum) is copied to `public/verovio` before `dev`/`build` (`scripts/copy-verovio.mjs`, not committed) and cached by the service worker after the first open. When upgrading Verovio, bump `VERSION` in `public/sw.js`.
- **Sound engine** (`src/lib/client/audio.ts`): one AudioContext for the whole app (piano, chords, metronome), kept working on iPhone:
  - plays even with the silent switch on (`navigator.audioSession` = "playback", on iPhones that support it);
  - wakes on a real tap (touchend / click, which iPhone accepts, not only touchstart / pointerdown) and starts a silent sample inside it;
  - never waits forever for `resume()` (it can hang on iPhone): after 0.7 s it starts a fresh engine;
  - after the app was away on iPhone (locked screen, another app, a call, Siri or an alarm), the next tap starts a fresh engine, since the old one can stay silent while saying "running". Players pause where they were; the metronome keeps going.
  - The piano samples are loaded once for the app (shared by every screen) starting from the first touch; until they are ready a soft synth tone plays, so a tap is never silent.
- **Landscape**: the app follows the phone's rotation (manifest `orientation: any`); held sideways (`land:` variant in `globals.css`) the player folds its controls into one row. ⛶ full screen and 🔄 rotate on Android: the rotate button locks landscape/portrait with the Screen Orientation API, so it works with auto-rotate off and in an installed app that still has the old portrait-only setting (iPhone follows the phone's rotation).
- **Part of the keyboard** (`src/lib/score/keyboard.ts`, unit-tested): pinch to zoom, drag to move, double-tap = whole piece; "🎹" presets: whole piece, follow (slides with the music; pinch changes its width), right / left hand range, 61 / 49 / 88 keys. Notes outside the view show as arrows at the edge. Key names: only C (with octave) / דו רה מי / C D E. The range is remembered per score and the names choice per phone (`localStorage`).

| Route | What |
|---|---|
| `GET /api/scores?pieceId=` | My score files |
| `POST /api/scores` | Upload: raw bytes, `X-File-Name`, optional `X-Piece-Id` |
| `GET/DELETE /api/scores/[id]` | Details / delete |
| `GET /api/scores/[id]/file` | The file |

## Pieces and sections (phase 2)

- **Home** lists her pieces, grouped "בלמידה" / "ברפרטואר" (learned, keep up), archive hidden behind a button. Each card shows a bar of its sections by status.
- **New piece** (`/pieces/new`): name, composer, and sections split by bars (40 bars, 8 per section -> "תיבות 1-8" ...), by a list of names, or later.
- **Piece** (`/p/[id]`): sections with status (חדש / בלמידה / כמעט / שולטת), target tempo and notes. Tap a section to change it (status is one tap), ↕️ to reorder, ✏️ to edit the piece, move it to repertoire/archive or delete it.
- Tables `pieces` and `sections` (in `supabase/schema.sql`; `current_bpm` is filled by the metronome in phase 4). Shared rules in `src/lib/practice.ts`, queries in `src/lib/server/pieces.ts`, always scoped to the signed-in person.

| Route | What |
|---|---|
| `GET/POST /api/pieces` | My pieces with counts / new `{title, composer?, sections?: string[]}` |
| `GET/PATCH/DELETE /api/pieces/[id]` | Piece with sections / edit `{title?, composer?, notes?, status?}` / delete |
| `POST /api/pieces/[id]/sections` `{names}` | Add sections at the end |
| `POST /api/pieces/[id]/sections/order` `{ids}` | New order |
| `PATCH/DELETE /api/sections/[id]` | Edit `{name?, status?, target_bpm?, current_bpm?, notes?}` / delete |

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
