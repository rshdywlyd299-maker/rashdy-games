-- 1) Players can no longer write XP / levels / scores directly
revoke insert, update on public.player_profiles from anon, authenticated;
grant insert (id, display_name, username, avatar_url, country_code, settings, metadata) on public.player_profiles to authenticated;
grant update (id, display_name, username, avatar_url, country_code, settings, metadata, updated_at) on public.player_profiles to authenticated;
revoke insert, update, delete, truncate on public.player_game_profiles, public.player_challenges, public.player_xp_events,
  public.leaderboard_entries, public.player_achievements, public.player_badges from anon, authenticated;
revoke execute on function public.rashdy_award_xp(uuid,integer,text,jsonb) from public, anon, authenticated;
revoke execute on function public.rashdy_create_room(text), public.rashdy_join_room(text), public.rashdy_my_rooms() from public, anon, authenticated;

-- 2) XP comes only from finished matches; the server decides the amount
create or replace function public.rashdy_submit_match(p_game_slug text, p_result text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); gid uuid; gain int; today int;
begin
  if uid is null or coalesce((auth.jwt()->>'is_anonymous')::boolean,false) then raise exception 'سجّل الدخول لتسجيل النقاط'; end if;
  if p_result is null or p_result not in ('win','draw','loss') then raise exception 'نتيجة غير صحيحة'; end if;
  select id into gid from public.games where slug = p_game_slug and is_active;
  if gid is null then raise exception 'اللعبة غير متاحة'; end if;
  insert into public.player_profiles(id, display_name) values (uid, coalesce(auth.jwt()->'user_metadata'->>'display_name', split_part(auth.jwt()->>'email','@',1), 'لاعب'))
    on conflict (id) do nothing;
  perform 1 from public.player_profiles where id = uid for update;
  if exists(select 1 from public.player_xp_events where player_id = uid and reason like 'match:%' and created_at > now() - interval '45 seconds') then
    return jsonb_build_object('amount',0,'limited','cooldown');
  end if;
  select count(*) into today from public.player_xp_events where player_id = uid and reason like 'match:%' and created_at > now() - interval '24 hours';
  if today >= 20 then return jsonb_build_object('amount',0,'limited','daily'); end if;
  gain := case p_result when 'win' then 30 when 'draw' then 15 else 10 end;
  perform public.rashdy_award_xp(gid, gain, 'match:'||p_result, '{}'::jsonb);
  insert into public.player_challenges as pc (player_id, challenge_id, progress, completed_at)
  select uid, c.id, 1, case when c.target <= 1 then now() end
  from public.challenges c
  where c.is_active and c.starts_at <= now() and c.ends_at > now() and (c.game_id is null or c.game_id = gid)
    and (p_result = 'win' or coalesce(c.metadata->>'kind', case when c.title ~ '(اربح|أربح|إربح|فوز|اكسب|أكسب)' then 'win' else 'play' end) = 'play')
  on conflict (player_id, challenge_id) do update set
    progress = pc.progress + 1,
    completed_at = coalesce(pc.completed_at, case when pc.progress + 1 >= (select target from public.challenges where id = pc.challenge_id) then now() end),
    updated_at = now();
  return jsonb_build_object('amount', gain);
end $$;
revoke execute on function public.rashdy_submit_match(text,text) from public, anon;
grant execute on function public.rashdy_submit_match(text,text) to authenticated;

-- 3) A challenge reward needs real progress
create or replace function public.rashdy_claim_challenge(p_challenge_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); c public.challenges; pc public.player_challenges;
begin
  if uid is null then raise exception 'login required'; end if;
  select * into c from public.challenges where id = p_challenge_id and is_active and starts_at <= now() and ends_at > now();
  if not found then raise exception 'التحدي غير متاح'; end if;
  select * into pc from public.player_challenges where player_id = uid and challenge_id = c.id for update;
  if pc.claimed_at is not null then return jsonb_build_object('claimed',true,'already_claimed',true,'xp_reward',0); end if;
  if coalesce(pc.progress,0) < c.target then raise exception 'لسه ما خلصتش التحدي'; end if;
  update public.player_challenges set claimed_at = now(), updated_at = now() where player_id = uid and challenge_id = c.id;
  perform public.rashdy_award_xp(c.game_id, c.xp_reward, 'challenge:'||c.id::text, jsonb_build_object('challenge_id',c.id));
  if c.badge_id is not null then insert into public.player_badges(player_id,badge_id) values (uid,c.badge_id) on conflict do nothing; end if;
  return jsonb_build_object('claimed',true,'already_claimed',false,'xp_reward',c.xp_reward);
end $$;
revoke execute on function public.rashdy_claim_challenge(uuid) from public, anon;

-- 4) Friend challenges on the real games: one score per player per room
alter table public.room_players add column if not exists finished_at timestamptz;

create or replace function app_private.rashdy_submit_room_score(p_room_id uuid, p_score integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); st text; n int;
begin
  if uid is null then raise exception 'يجب تسجيل الدخول أولاً'; end if;
  select status into st from public.game_rooms where id = p_room_id for update;
  if st is distinct from 'playing' then return false; end if;
  update public.room_players set score = least(greatest(coalesce(p_score,0),0),2000), finished_at = now()
    where room_id = p_room_id and user_id = uid and finished_at is null;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;
  if (select count(*) from public.room_players where room_id = p_room_id and finished_at is not null) >= 2 then
    update public.game_rooms set status = 'finished' where id = p_room_id;
  end if;
  return true;
end $$;
revoke execute on function app_private.rashdy_submit_room_score(uuid,integer) from public, anon;
grant execute on function app_private.rashdy_submit_room_score(uuid,integer) to authenticated;
create or replace function public.rashdy_submit_room_score(p_room_id uuid, p_score integer)
returns boolean language sql set search_path = '' as $$ select app_private.rashdy_submit_room_score(p_room_id, p_score) $$;
revoke execute on function public.rashdy_submit_room_score(uuid,integer) from public, anon;
grant execute on function public.rashdy_submit_room_score(uuid,integer) to authenticated;

create or replace function app_private.rashdy_get_friend_room(p_room_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r public.game_rooms%rowtype; players jsonb;
begin
  if auth.uid() is null or not app_private.is_room_member(p_room_id) then raise exception 'ليس لديك صلاحية مشاهدة هذه الغرفة'; end if;
  select * into r from public.game_rooms where id = p_room_id;
  if not found then raise exception 'الغرفة غير موجودة'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('user_id',user_id,'player_name',player_name,'score',score,'role',role,'joined_at',joined_at,'finished',finished_at is not null) order by joined_at),'[]'::jsonb)
    into players from public.room_players where room_id = p_room_id;
  return jsonb_build_object('id',r.id,'room_code',r.room_code,'game_type',r.game_type,'status',r.status,'players',players,'host_user_id',r.host_user_id);
end $$;
