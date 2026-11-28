
-- VelvetPlay base database schema
-- Creates the foundational tables required by the backend.
-- Safe for an empty database and preserves existing records.

create extension if not exists pgcrypto;

create table if not exists public.vp_members (
  id uuid primary key default gen_random_uuid(),
  session_token_hash text not null unique,
  session_expires_at timestamptz not null,
  balance_seconds bigint not null default 0
    check (balance_seconds >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.vp_payments (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null
    references public.vp_members(id) on delete cascade,
  amount_kes integer not null check (amount_kes > 0),
  minutes integer not null check (minutes > 0),
  seconds_credited bigint not null
    check (seconds_credited > 0),
  phone_number text not null,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'expired')),
  merchant_request_id text,
  checkout_request_id text unique,
  mpesa_receipt text unique,
  result_code text,
  result_description text,
  callback_payload jsonb,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create table if not exists public.vp_ledger (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null
    references public.vp_members(id) on delete cascade,
  payment_id uuid
    references public.vp_payments(id) on delete set null,
  entry_type text not null
    check (entry_type in (
      'payment_credit',
      'video_usage',
      'admin_adjustment'
    )),
  seconds_delta bigint not null check (seconds_delta <> 0),
  idempotency_key text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Indexes for session lookup, payment history and wallet ledger.

create index if not exists vp_members_session_expiry_idx
  on public.vp_members(session_expires_at);

create index if not exists vp_payments_member_created_idx
  on public.vp_payments(member_id, created_at desc);

create index if not exists vp_payments_status_created_idx
  on public.vp_payments(status, created_at desc);

create unique index if not exists vp_ledger_idempotency_key_uidx
  on public.vp_ledger(idempotency_key)
  where idempotency_key is not null;

create index if not exists vp_ledger_member_created_idx
  on public.vp_ledger(member_id, created_at desc);
