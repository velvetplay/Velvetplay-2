drop index if exists public.vp_members_session_token_hash_uidx;

create index if not exists vp_ledger_payment_id_idx
  on public.vp_ledger (payment_id)
  where payment_id is not null;