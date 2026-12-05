-- Slice 04. Additive only. Does not enable or activate a real pilot.
begin;

-- Reuse the protected installation configuration. No browser/Admin write grant.
alter table coach_private.configuration add column pilot_activation_enabled boolean not null default false;

create table public.learning_pilots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  start_date date not null,
  reporting_timezone text not null,
  end_date date not null,
  cutoff_at timestamptz not null,
  planned_words smallint not null default 2 check(planned_words=2),
  target_words smallint not null default 20 check(target_words=20),
  decision text check(decision in ('adopt','stay')),
  decided_at timestamptz,
  decision_date date,
  decision_timezone text,
  effective_date date,
  previous_words smallint,
  next_words smallint,
  time_manageable boolean,
  evidence_sufficient boolean,
  check(end_date=start_date+13),
  check((decision is null and decided_at is null and decision_date is null and decision_timezone is null and effective_date is null
    and previous_words is null and next_words is null and time_manageable is null and evidence_sufficient is null)
    or (decision is not null and decided_at is not null and decided_at>=cutoff_at and decision_date is not null and decision_timezone is not null
      and effective_date=decision_date+1 and previous_words=2 and next_words=case when decision='adopt' then 3 else 2 end
      and time_manageable is not null and evidence_sufficient is not null))
);
alter table public.learning_pilots enable row level security;
create policy pilot_owner on public.learning_pilots for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.learning_pilots from public,anon,authenticated,service_role;
grant select on public.learning_pilots to authenticated;

create function coach_private.guard_learning_pilot() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='UPDATE' and (old.decision is not null or
    (to_jsonb(new)-array['decision','decided_at','decision_date','decision_timezone','effective_date','previous_words','next_words','time_manageable','evidence_sufficient'])
      is distinct from (to_jsonb(old)-array['decision','decided_at','decision_date','decision_timezone','effective_date','previous_words','next_words','time_manageable','evidence_sufficient'])) then
    raise exception 'Pilot and decided plan history are immutable' using errcode='23514';
  end if;
  return new;
end $$;
create trigger pilot_immutable before update on public.learning_pilots for each row execute function coach_private.guard_learning_pilot();

create function public.learning_pilot_start_available() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from coach_private.configuration where owner_id=auth.uid() and pilot_activation_enabled)
$$;
create function public.start_learning_pilot(p_timezone text) returns void language plpgsql security definer set search_path='' as $$
declare today date; started timestamptz:=clock_timestamp();
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  -- The protected flag is checked under a lock even for direct RPC callers.
  perform 1 from coach_private.configuration where owner_id=auth.uid() and pilot_activation_enabled for share;
  if not found then raise exception 'Pilot activation has not been operationally enabled' using errcode='42501'; end if;
  perform public.learner_today(p_timezone);
  today:=(started at time zone p_timezone)::date;
  insert into public.learning_pilots(user_id,started_at,start_date,reporting_timezone,end_date,cutoff_at)
    values(auth.uid(),started,today,p_timezone,today+13,((today+14)::timestamp at time zone p_timezone));
  -- Primary key rejects concurrent/duplicate starts; never reset or extend.
end $$;

create function public.decide_learning_plan(p_decision text,p_timezone text,p_manageable boolean,p_sufficient boolean) returns void
language plpgsql security definer set search_path='' as $$
declare pilot public.learning_pilots; decision_time timestamptz:=clock_timestamp(); today date;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_decision is null or p_decision not in ('adopt','stay') or p_manageable is null or p_sufficient is null then
    raise exception 'Explicit plan choice and judgments required' using errcode='23514'; end if;
  if p_decision='adopt' and not (p_manageable and p_sufficient) then
    raise exception 'Adoption requires affirmative owner judgments' using errcode='23514'; end if;
  perform public.learner_today(p_timezone);
  today:=(decision_time at time zone p_timezone)::date;
  select * into pilot from public.learning_pilots where user_id=auth.uid() for update;
  if not found then raise exception 'Owned pilot required' using errcode='42501'; end if;
  if decision_time<pilot.cutoff_at then raise exception 'Pilot has not ended' using errcode='23514'; end if;
  if pilot.decision is not null then
    if row(pilot.decision,pilot.time_manageable,pilot.evidence_sufficient) is not distinct from row(p_decision,p_manageable,p_sufficient) then return; end if;
    raise exception 'A different plan choice is already recorded' using errcode='23514';
  end if;
  update public.learning_pilots set decision=p_decision,decided_at=decision_time,decision_date=today,decision_timezone=p_timezone,
    effective_date=today+1,previous_words=2,next_words=case when p_decision='adopt' then 3 else 2 end,
    time_manageable=p_manageable,evidence_sufficient=p_sufficient where user_id=auth.uid();
end $$;

create function public.effective_learning_words(p_date date) returns smallint language sql stable security invoker set search_path='' as $$
  select coalesce((select next_words from public.learning_pilots where user_id=auth.uid() and effective_date<=p_date),2)::smallint
$$;
alter table public.study_sessions drop constraint study_sessions_planned_words_check;
alter table public.study_sessions add constraint study_sessions_planned_words_check check(planned_words in (2,3));
create function public.guard_session_plan() returns trigger language plpgsql set search_path='' as $$
begin
  if tg_op='INSERT' then
    new.planned_words:=public.effective_learning_words(new.local_date);
    if new.session_type='learning' then new.chosen_words:=new.planned_words; end if;
  elsif new.planned_words is distinct from old.planned_words then
    raise exception 'Historical session plan is immutable' using errcode='23514';
  end if;
  return new;
end $$;
create trigger slice04_session_plan before insert or update on public.study_sessions for each row execute function public.guard_session_plan();

-- Old manual word dates lack an immutable actual-action timezone. Leave those
-- rows NULL. Never infer/backfill them from the server or today's browser.
alter table public.words add column activity_date date;
alter table public.words add column activity_timezone text;
alter table public.words add constraint word_activity_pair check((activity_date is null)=(activity_timezone is null));
create function public.guard_word_activity() returns trigger language plpgsql set search_path='' as $$
declare tz text:=nullif(current_setting('vocabulary.progress_timezone',true),'');
begin
  if tz is not null then
    perform public.learner_today(tz);
    new.activity_timezone:=tz;
    new.activity_date:=(clock_timestamp() at time zone tz)::date;
  else new.activity_timezone:=null; new.activity_date:=null;
  end if;
  return new;
end $$;
create trigger slice04_word_activity before insert on public.words for each row execute function public.guard_word_activity();

-- Narrow wrappers add actual action-date evidence without changing accepted
-- learning/review predicates, timer persistence or original word dates.
create function public.save_dated_learning_word(p_session uuid,p_version integer,p_word jsonb,p_intervals jsonb,p_timezone text,p_exceptional boolean)
returns uuid language plpgsql security invoker set search_path='' as $$
declare result uuid;
begin
  perform public.learner_today(p_timezone);
  perform set_config('vocabulary.progress_timezone',p_timezone,true);
  result:=public.save_learning_word(p_session,p_version,p_word,p_intervals,p_timezone,p_exceptional);
  perform set_config('vocabulary.progress_timezone','',true);
  return result;
end $$;
create function public.save_dated_session_word(p_session_id uuid,p_version integer,p_word jsonb,p_intervals jsonb,p_timezone text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare result uuid;
begin
  perform public.learner_today(p_timezone);
  perform set_config('vocabulary.progress_timezone',p_timezone,true);
  result:=public.save_session_word(p_session_id,p_version,p_word,p_intervals);
  perform set_config('vocabulary.progress_timezone','',true);
  return result;
end $$;

revoke all on function public.learning_pilot_start_available(),public.start_learning_pilot(text),public.decide_learning_plan(text,text,boolean,boolean),public.effective_learning_words(date),
  public.save_dated_learning_word(uuid,integer,jsonb,jsonb,text,boolean),public.save_dated_session_word(uuid,integer,jsonb,jsonb,text) from public,anon,service_role;
grant execute on function public.learning_pilot_start_available(),public.start_learning_pilot(text),public.decide_learning_plan(text,text,boolean,boolean),public.effective_learning_words(date),
  public.save_dated_learning_word(uuid,integer,jsonb,jsonb,text,boolean),public.save_dated_session_word(uuid,integer,jsonb,jsonb,text) to authenticated;
commit;
