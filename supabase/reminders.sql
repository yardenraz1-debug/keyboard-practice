-- Daily reminder notifications (the same way as the theory app, in the same Supabase project).
-- The phone subscribes to web push and the app's server saves it in push_subs. Every 5 minutes the
-- database scheduler (pg_cron job 'keyboard-reminders') calls the Edge Function keyboard-reminders
-- (supabase/functions/keyboard-reminders) with a secret header; kb_push_claim_due picks who is due now
-- (the first reminder at her chosen time, the second later, each only while today's practice goal isn't
-- reached) and marks them, so each is sent at most once a day.
-- The web push keys are the theory app's (in Supabase Vault); the scheduler secret is keyboard_cron_secret.
-- Run once (after schema.sql). Safe to run again.

create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  tz text not null default 'Asia/Jerusalem',
  remind_at time not null default '12:00',
  nudge_at time not null default '20:00',
  last_remind date,
  last_nudge date,
  updated_at timestamptz not null default now()
);
create index if not exists push_subs_user on public.push_subs (user_id);
alter table public.push_subs enable row level security;
grant select, insert, update, delete on public.push_subs to service_role;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'keyboard_cron_secret') then
    perform vault.create_secret(
      replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
      'keyboard_cron_secret',
      'Keyboard app: shared secret between the scheduler and the reminders function'
    );
  end if;
end $$;

-- The keys the reminders function needs.
create or replace function public.kb_push_config()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(name, decrypted_secret)
  from vault.decrypted_secrets
  where name in ('theory_vapid_private', 'theory_vapid_public', 'keyboard_cron_secret');
$$;

-- The public web push key, for the phone to subscribe with.
create or replace function public.kb_push_public_key()
returns text language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'theory_vapid_public';
$$;

-- Reminders due now: marks them and returns the ones whose owner hasn't reached today's goal.
create or replace function public.kb_push_claim_due()
returns table(endpoint text, p256dh text, auth text, kind text, done_min int, goal_min int, chords boolean)
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_local timestamp;
  v_date date;
  v_secs int;
  v_kind text;
  v_done int;
  v_goal int;
  v_chords boolean;
begin
  for r in select s.* from public.push_subs s for update of s loop
    v_local := now() at time zone r.tz;
    v_date := v_local::date;
    v_secs := extract(epoch from v_local::time)::int;
    v_kind := null;
    if r.last_nudge is distinct from v_date
       and ((v_secs - extract(epoch from r.nudge_at)::int + 86400) % 86400) < 1800 then
      v_kind := 'nudge';
    elsif r.last_remind is distinct from v_date
       and ((v_secs - extract(epoch from r.remind_at)::int + 86400) % 86400) < 1800 then
      v_kind := 'remind';
    end if;
    continue when v_kind is null;

    if v_kind = 'nudge' then
      update public.push_subs set last_nudge = v_date, last_remind = coalesce(last_remind, v_date)
      where push_subs.endpoint = r.endpoint;
    else
      update public.push_subs set last_remind = v_date where push_subs.endpoint = r.endpoint;
    end if;

    select coalesce(sum(ps.seconds), 0)::int,
           coalesce(bool_or(ps.title = '🎹 10 אקורדים יומיים'), false)
      into v_done, v_chords
      from public.practice_sessions ps
     where ps.owner_id = r.user_id and (ps.started_at at time zone r.tz)::date = v_date;
    select coalesce(u.goal_minutes, 15) * 60 into v_goal from public.users u where u.id = r.user_id;
    continue when v_done >= coalesce(v_goal, 900);

    endpoint := r.endpoint; p256dh := r.p256dh; auth := r.auth; kind := v_kind;
    done_min := v_done / 60; goal_min := coalesce(v_goal, 900) / 60; chords := v_chords;
    return next;
  end loop;
end;
$$;

create or replace function public.kb_push_forget(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subs where endpoint = p_endpoint;
$$;

create or replace function public.kb_push_target(p_endpoint text)
returns table(endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth from public.push_subs s where s.endpoint = p_endpoint;
$$;

-- One test notification now (the app's server checked who asks).
create or replace function public.kb_push_request_test(p_endpoint text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.push_subs where endpoint = p_endpoint) then
    return jsonb_build_object('status', 'not_found');
  end if;
  perform net.http_post(
    url := 'https://hexqhmvnquaejjaygtpq.supabase.co/functions/v1/keyboard-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'keyboard_cron_secret')),
    body := jsonb_build_object('action', 'test', 'endpoint', p_endpoint),
    timeout_milliseconds := 20000
  );
  return jsonb_build_object('status', 'queued');
end;
$$;

revoke all on function public.kb_push_config(), public.kb_push_public_key(), public.kb_push_claim_due(),
  public.kb_push_forget(text), public.kb_push_target(text), public.kb_push_request_test(text) from public, anon, authenticated;
grant execute on function public.kb_push_config(), public.kb_push_public_key(), public.kb_push_claim_due(),
  public.kb_push_forget(text), public.kb_push_target(text), public.kb_push_request_test(text) to service_role;

-- The scheduler: every 5 minutes.
select cron.unschedule('keyboard-reminders') where exists (select 1 from cron.job where jobname = 'keyboard-reminders');
select cron.schedule('keyboard-reminders', '*/5 * * * *', $cron$
  select net.http_post(
    url := 'https://hexqhmvnquaejjaygtpq.supabase.co/functions/v1/keyboard-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'keyboard_cron_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$cron$);
