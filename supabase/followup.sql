CREATE OR REPLACE FUNCTION public.kb_push_claim_due_v2()
 RETURNS TABLE(endpoint text, p256dh text, auth text, kind text, done_min integer, goal_min integer, chords boolean, prior_day text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    -- Treat two times less than half an hour apart as one reminder.
    if r.last_remind = v_date and abs(extract(epoch from (r.nudge_at - r.remind_at))) < 1800 then
      continue;
    end if;
    if r.last_nudge is distinct from v_date
       and ((v_secs - extract(epoch from r.nudge_at)::int)) between 0 and 1799 then
      v_kind := 'nudge';
    elsif r.last_remind is distinct from v_date
       and ((v_secs - extract(epoch from r.remind_at)::int)) between 0 and 1799 then
      v_kind := 'remind';
    end if;
    continue when v_kind is null;

    if v_kind = 'nudge' then
      update public.push_subs set last_nudge = v_date, last_remind = v_date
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
    select case when count(*) = 0 then null
                when coalesce(sum(ps.seconds) filter (where (ps.started_at at time zone r.tz)::date = v_date - 1),0) = 0 then 'missed'
                when sum(ps.seconds) filter (where (ps.started_at at time zone r.tz)::date = v_date - 1) < coalesce(v_goal,900) then 'partial'
                else 'met' end into prior_day
      from public.practice_sessions ps
     where ps.owner_id = r.user_id and (ps.started_at at time zone r.tz)::date < v_date;
    return next;
  end loop;
end;
$function$
;
revoke all on function public.kb_push_claim_due_v2() from public, anon, authenticated;
grant execute on function public.kb_push_claim_due_v2() to service_role;
