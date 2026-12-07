create or replace function public.vp_start_video_session(
  p_member_id uuid,
  p_video_session_id uuid,
  p_creator_name text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance_seconds bigint;
begin
  -- Lock the member first so starting a new playlist and charging usage
  -- follow the same lock order and cannot deadlock each other.
  select balance_seconds into v_balance_seconds
  from public.vp_members
  where id = p_member_id and session_expires_at > now()
  for update;

  if not found or v_balance_seconds <= 0 then
    raise exception 'No active member session or wallet balance';
  end if;

  -- A member can have only one active viewing sequence at a time.
  -- Old sessions are stopped; their existing ledger charges are untouched.
  update public.vp_video_sessions
  set status = 'stopped', updated_at = now()
  where member_id = p_member_id
    and status in ('playing', 'paused');

  insert into public.vp_video_sessions (id, member_id, creator_name, status)
  values (p_video_session_id, p_member_id, left(p_creator_name, 80), 'paused');

  return jsonb_build_object('video_session_id', p_video_session_id,
    'status', 'paused', 'balance_seconds', v_balance_seconds);
end;
$$;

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

  -- Keep the same member -> session lock order as session creation.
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

  -- Resolve a retry before checking current playback state. If the first
  -- request committed but its response was lost, retrying must not charge twice.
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
    if not found or v_existing_ledger.member_id is distinct from p_member_id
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

  if v_session.status <> 'playing' then
    raise exception 'Video session is not playing';
  end if;

  update public.vp_members
  set balance_seconds = balance_seconds - p_seconds, updated_at = now()
  where id = p_member_id and balance_seconds >= p_seconds
  returning balance_seconds into v_balance_seconds;

  if not found then
    raise exception 'Insufficient balance';
  end if;

  update public.vp_video_sessions
  set last_heartbeat_at = now(), updated_at = now()
  where id = p_video_session_id;

  return jsonb_build_object('balance_seconds', v_balance_seconds,
    'duplicate', false, 'deducted_seconds', p_seconds);
end;
$$;

revoke all on function public.vp_start_video_session(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.vp_record_video_usage(uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.vp_start_video_session(uuid, uuid, text) to service_role;
grant execute on function public.vp_record_video_usage(uuid, uuid, integer, text) to service_role;