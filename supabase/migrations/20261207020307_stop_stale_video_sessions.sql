update public.vp_video_sessions
set status = 'stopped', updated_at = now()
where status = 'playing'
  and last_heartbeat_at < now() - interval '10 minutes';
