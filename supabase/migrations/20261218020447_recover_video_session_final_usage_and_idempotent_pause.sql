alter table public.vp_video_sessions
  add column if not exists final_usage_recorded boolean not null default false;

create or replace function public.vp_record_video_usage(
  p_member_id uuid,
  p_video_session_id uuid,
  p_seconds integer,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.vp_video_sessions%rowtype;
  v_ledger_id uuid;
  v_balance_seconds bigint;
  v_idempotency_key text;
  v_existing_ledger public.vp_ledger%rowtype;
begin
  if p_seconds is null or p_seconds < 1 or p_seconds > 15
      or p_idempotency_key is null or length(p_idempotency_key) > 80 then
    raise exception 'Invalid video usage event';
  end if;

  -- Keep the member -> session lock order consistent with session creation.
  select balance_seconds into v_balance_seconds
  from public.vp_members
  where id = p_member_id and session_expires_at > now()
  for update;

  if not found then
    raise exception 'No active member session';
  end if;

  select * into v_session
  from public.vp_video_sessions
  where id = p_video_session_id and member_id = p_member_id
  for update;

  if not found then
    raise exception 'Video session not found';
  end if;

  v_idempotency_key := 'video:' || p_member_id::text || ':' || p_idempotency_key;

  -- Resolve committed retries before checking the current session state.
  insert into public.vp_ledger (
    member_id, payment_id, entry_type, seconds_delta, idempotency_key, metadata
  ) values (
    p_member_id, null, 'video_usage', -p_seconds, v_idempotency_key,
    jsonb_build_object('creator_name', v_session.creator_name,
      'video_session_id', p_video_session_id)
  )
  on conflict (idempotency_key) where idempotency_key is not null do nothing
  returning id into v_ledger_id;

  if v_ledger_id is null then
    select * into v_existing_ledger from public.vp_ledger
    where idempotency_key = v_idempotency_key;

    if not found
      or v_existing_ledger.member_id is distinct from p_member_id
      or v_existing_ledger.entry_type is distinct from 'video_usage'
      or v_existing_ledger.seconds_delta is distinct from -p_seconds
      or v_existing_ledger.metadata->>'video_session_id' is distinct from p_video_session_id::text then
      raise exception 'Video idempotency key was reused for a different usage event';
    end if;

    select balance_seconds into v_balance_seconds
    from public.vp_members where id = p_member_id;

    return jsonb_build_object('balance_seconds', coalesce(v_balance_seconds, 0),
      'duplicate', true, 'deducted_seconds', 0);
  end if;

  if v_session.status = 'stopped' then
    -- A competing tab may stop a session before its final locally buffered
    -- usage chunk reaches the server. Accept exactly one final chunk, only
    -- when the last playback heartbeat is recent.
    if v_session.final_usage_recorded
      or v_session.last_heartbeat_at < now() - interval '30 seconds' then
      raise exception 'Video session is not playing';
    end if;

    update public.vp_video_sessions
    set final_usage_recorded = true, updated_at = now()
    where id = p_video_session_id;
  elsif v_session.status <> 'playing' then
    raise exception 'Video session is not playing';
  end if;

  update public.vp_members
  set balance_seconds = balance_seconds - p_seconds, updated_at = now()
  where id = p_member_id and session_expires_at > now()
    and balance_seconds >= p_seconds
  returning balance_seconds into v_balance_seconds;

  if not found then
    raise exception 'Insufficient balance or expired member session';
  end if;

  if v_session.status = 'playing' then
    update public.vp_video_sessions
    set last_heartbeat_at = now(), updated_at = now()
    where id = p_video_session_id;
  end if;

  return jsonb_build_object('balance_seconds', v_balance_seconds,
    'duplicate', false, 'deducted_seconds', p_seconds);
end;
$$;

create or replace function public.vp_set_video_session_state(
  p_member_id uuid,
  p_video_session_id uuid,
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.vp_video_sessions%rowtype;
  v_balance_seconds bigint;
begin
  select * into v_session
  from public.vp_video_sessions
  where id = p_video_session_id and member_id = p_member_id
  for update;

  if not found then
    raise exception 'Video session not found';
  end if;

  if p_action = 'pause' and v_session.status = 'playing' then
    update public.vp_video_sessions
    set status = 'paused', updated_at = now()
    where id = p_video_session_id;
  elsif p_action = 'pause' and v_session.status in ('paused', 'stopped') then
    -- A late pause event from a tab must not fail after another tab stopped
    -- this session. It is an idempotent no-op.
    null;
  elsif p_action = 'resume' and v_session.status = 'paused'
      and exists (
        select 1 from public.vp_members
        where id = p_member_id and session_expires_at > now()
          and balance_seconds > 0
      ) then
    update public.vp_video_sessions
    set status = 'playing', last_heartbeat_at = now(), updated_at = now()
    where id = p_video_session_id;
  elsif p_action = 'resume' and v_session.status = 'playing' then
    null;
  elsif p_action = 'stop' and v_session.status <> 'stopped' then
    update public.vp_video_sessions
    set status = 'stopped', updated_at = now()
    where id = p_video_session_id;
  elsif not (
    (p_action = 'stop' and v_session.status = 'stopped')
  ) then
    raise exception 'Invalid video session transition';
  end if;

  select balance_seconds into v_balance_seconds
  from public.vp_members where id = p_member_id;

  return jsonb_build_object(
    'status',
    case
      when p_action = 'resume' then 'playing'
      when p_action = 'pause' then 'paused'
      else 'stopped'
    end,
    'balance_seconds', coalesce(v_balance_seconds, 0)
  );
end;
$$;

revoke all on function public.vp_record_video_usage(uuid, uuid, integer, text) from public, anon, authenticated;
revoke all on function public.vp_set_video_session_state(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.vp_record_video_usage(uuid, uuid, integer, text) to service_role;
grant execute on function public.vp_set_video_session_state(uuid, uuid, text) to service_role;
