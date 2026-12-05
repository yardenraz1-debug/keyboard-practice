-- Keyboard practice app database (Supabase). Paste the whole file into Supabase > SQL Editor > New query > Run.
-- Safe to run again: it only creates what is missing.
--
-- Security model: the phone never talks to Supabase directly. Every request goes through the
-- app's server (Vercel), which checks the app code / device and uses the secret key.
-- Row Level Security is ON for every table with NO policies, so the public keys can read nothing.

create extension if not exists pgcrypto;

-- People using the app. The first person to sign up becomes the admin (can change the app code).
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists users_full_name_key on public.users (lower(btrim(full_name)));

-- A phone that entered the app code. user_id is who is using it now (null = picking a name).
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  user_id uuid references public.users(id) on delete set null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- Settings kept by the app (the app code, hashed, once the admin changes it).
create table if not exists public.app_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);

-- Wrong-code attempts, to slow down guessing.
create table if not exists public.unlock_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  ok boolean not null,
  at timestamptz not null default now()
);
create index if not exists unlock_attempts_ip_at on public.unlock_attempts (ip, at);

alter table public.users enable row level security;
alter table public.devices enable row level security;
alter table public.app_settings enable row level security;
alter table public.unlock_attempts enable row level security;

-- Phase 2: pieces and their sections.
-- A piece she is learning (or knows already). status: learning / repertoire (learned, keep up) / archived.
create table if not exists public.pieces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  composer text,
  notes text,
  status text not null default 'learning' check (status in ('learning', 'repertoire', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pieces_owner on public.pieces (owner_id, updated_at desc);

-- A part of a piece ("bars 1-8", "chorus"). status: new / learning / almost / solid. Tempos in BPM.
create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  piece_id uuid not null references public.pieces(id) on delete cascade,
  name text not null,
  position int not null default 0,
  status text not null default 'new' check (status in ('new', 'learning', 'almost', 'solid')),
  target_bpm int check (target_bpm between 20 and 300),
  current_bpm int check (current_bpm between 20 and 300),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sections_piece on public.sections (piece_id, position);

alter table public.pieces enable row level security;
alter table public.sections enable row level security;

-- Phase 3: score files (sheet music / MIDI) she can play along with. A score usually belongs to a piece.
create table if not exists public.scores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  piece_id uuid references public.pieces(id) on delete set null,
  title text not null,
  composer text,
  format text not null check (format in ('musicxml', 'mxl', 'mei', 'krn', 'abc', 'midi')),
  path text not null,                    -- in the private 'scores' bucket
  bytes int,
  source text not null default 'upload', -- upload / library (phase 4) / scan (photos read by the scanner)
  source_url text,
  created_at timestamptz not null default now()
);
create index if not exists scores_owner on public.scores (owner_id, created_at desc);
create index if not exists scores_piece on public.scores (piece_id);
alter table public.scores enable row level security;

-- Private storage bucket for the files (served through the app to their owner only).
insert into storage.buckets (id, name, public, file_size_limit)
values ('scores', 'scores', false, 10485760)
on conflict (id) do nothing;

-- Phase 5: songs (chords over lyrics), each person's own. content is ChordPro-style text: "[Am]שלום [G]עולם".
-- settings: her view of the song (transpose, simple chords, text size, tempo, beats per chord...).
create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  artist text,
  content text not null,
  source_url text,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists songs_owner on public.songs (owner_id, updated_at desc);
alter table public.songs enable row level security;

-- Sheet-music photos being read by the scanner (GitHub Actions, scanner/scan_job.py).
-- status: uploading -> queued -> running (page = the page being read) -> done (result = MusicXML) / error.
-- When the app collects a finished scan it becomes a score (score_id) and the result is cleared.
create table if not exists public.scans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  title text,
  pages int not null check (pages between 1 and 8),
  status text not null default 'uploading' check (status in ('uploading', 'queued', 'running', 'done', 'error')),
  page int not null default 0,
  error text,
  result text,
  score_id uuid references public.scores(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists scans_owner on public.scans (owner_id, created_at desc);
alter table public.scans enable row level security;

insert into storage.buckets (id, name, public, file_size_limit)
values ('scans', 'scans', false, 5242880)
on conflict (id) do nothing;

-- Phase 6: practice sessions (the practice timer) and each person's daily goal.
-- A session may be about a section, a whole piece or a song; title keeps its name if those are deleted.
-- bpm: the metronome tempo she reached (also saved on the section as current_bpm). note: "next time" note.
create table if not exists public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  started_at timestamptz not null,
  seconds int not null check (seconds between 1 and 43200),
  piece_id uuid references public.pieces(id) on delete set null,
  section_id uuid references public.sections(id) on delete set null,
  song_id uuid references public.songs(id) on delete set null,
  title text,
  bpm int check (bpm between 20 and 300),
  note text,
  created_at timestamptz not null default now()
);
create index if not exists practice_owner on public.practice_sessions (owner_id, started_at desc);
create index if not exists practice_section on public.practice_sessions (section_id, started_at desc);
alter table public.practice_sessions enable row level security;
alter table public.users add column if not exists goal_minutes int not null default 15 check (goal_minutes between 5 and 240);

-- Phase 7: improvisation and singing. Her vocal range (MIDI notes) and her key, tempo and feel for each tune.
create table if not exists public.jam_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  vocal_low int check (vocal_low between 24 and 96),
  vocal_high int check (vocal_high between 24 and 96),
  tunes jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.jam_profiles enable row level security;

-- Her recordings over the band: one stereo file each (the band on the left, her voice on the right) in the
-- private 'takes' bucket. offset_ms lines her voice up with the band (phone and headphone delay).
create table if not exists public.jam_takes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  tune_id text not null,
  title text not null,
  key text,
  tempo int,
  feel text,
  seconds real not null default 0,
  offset_ms int not null default 0 check (offset_ms between -1000 and 1000),
  band_level real not null default 1,
  voice_level real not null default 1,
  mime text not null,
  path text not null,
  size int not null default 0,
  stereo boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists jam_takes_owner on public.jam_takes (owner_id, created_at desc);
create index if not exists jam_takes_tune on public.jam_takes (owner_id, tune_id, created_at desc);
alter table public.jam_takes enable row level security;

insert into storage.buckets (id, name, public, file_size_limit)
values ('takes', 'takes', false, 10485760)
on conflict (id) do nothing;

-- Songs -> piano sheet (MVSEP pulls out the piano and writes its notes; the app writes the sheet).
-- status: uploading (the phone uploads the song to the 'audio' bucket) -> queued (hash = the MVSEP job)
-- -> saving -> done (score_id) / error. beats: what the phone heard ({times, accents, duration}).
-- secret: in the link MVSEP calls back when the job is done. The song file is removed when it's done.
create table if not exists public.audio_scans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  title text,
  file_name text,
  status text not null default 'uploading' check (status in ('uploading', 'queued', 'saving', 'done', 'error')),
  options jsonb not null default '{}'::jsonb,
  beats jsonb,
  hash text,
  secret text not null,
  progress jsonb,
  error text,
  score_id uuid references public.scores(id) on delete set null,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists audio_scans_owner on public.audio_scans (owner_id, created_at desc);
alter table public.audio_scans enable row level security;

insert into storage.buckets (id, name, public, file_size_limit)
values ('audio', 'audio', false, 41943040)
on conflict (id) do nothing;

-- Only the app's server (the Secret key = service_role) may use the tables.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
