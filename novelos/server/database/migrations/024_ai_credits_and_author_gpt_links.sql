-- AI platform credits are a separate product from reader chapter credits.
-- All writes are server-mediated so the browser cannot forge balances or prices.

create table if not exists public.ai_credit_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.app_users(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  locked_balance bigint not null default 0 check (locked_balance >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_credit_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  price_vnd integer not null check (price_vnd > 0),
  credit_amount bigint not null check (credit_amount > 0),
  bonus_credit bigint not null default 0 check (bonus_credit >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_credit_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  package_id uuid not null references public.ai_credit_packages(id),
  order_code text not null unique,
  amount_money integer not null check (amount_money > 0),
  credit_amount bigint not null check (credit_amount > 0),
  provider text not null default 'manual_bank_transfer',
  status text not null default 'pending'
    check (status in ('pending', 'submitted', 'paid', 'failed', 'cancelled', 'refunded')),
  bank_message_code text,
  qr_url text,
  provider_transaction_id text,
  note text,
  paid_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  type text not null check (type in (
    'top_up', 'reserve', 'settle', 'refund', 'admin_adjustment', 'expiration'
  )),
  amount bigint not null,
  balance_before bigint not null check (balance_before >= 0),
  balance_after bigint not null check (balance_after >= 0),
  locked_balance_before bigint not null default 0 check (locked_balance_before >= 0),
  locked_balance_after bigint not null default 0 check (locked_balance_after >= 0),
  source text not null,
  idempotency_key text,
  payment_id uuid references public.ai_credit_payments(id),
  usage_id uuid,
  status text not null default 'completed'
    check (status in ('pending', 'completed', 'failed', 'cancelled')),
  actor_id uuid references public.app_users(id),
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, source, idempotency_key)
);

create table if not exists public.ai_platform_terms_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  terms_version text not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  request_id text not null unique,
  provider text not null,
  model text not null,
  mode text not null check (mode in ('ollama_local', 'byok', 'platform_credits')),
  estimated_credits bigint not null default 0 check (estimated_credits >= 0),
  actual_credits bigint not null default 0 check (actual_credits >= 0),
  input_tokens bigint,
  output_tokens bigint,
  status text not null default 'reserved'
    check (status in ('reserved', 'completed', 'failed', 'cancelled')),
  error_code text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.author_gpt_links (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.projects(id) on delete cascade,
  owner_user_id uuid not null references public.app_users(id) on delete cascade,
  url text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_credit_transactions_user_created
  on public.ai_credit_transactions(user_id, created_at desc);
create index if not exists idx_ai_credit_payments_user_created
  on public.ai_credit_payments(user_id, created_at desc);
create index if not exists idx_ai_usage_events_user_created
  on public.ai_usage_events(user_id, created_at desc);
create index if not exists idx_ai_usage_events_project_created
  on public.ai_usage_events(project_id, created_at desc);

alter table public.ai_credit_accounts enable row level security;
alter table public.ai_credit_packages enable row level security;
alter table public.ai_credit_payments enable row level security;
alter table public.ai_credit_transactions enable row level security;
alter table public.ai_platform_terms_acceptances enable row level security;
alter table public.ai_usage_events enable row level security;
alter table public.author_gpt_links enable row level security;

revoke all on table public.ai_credit_accounts from anon, authenticated;
revoke all on table public.ai_credit_packages from anon, authenticated;
revoke all on table public.ai_credit_payments from anon, authenticated;
revoke all on table public.ai_credit_transactions from anon, authenticated;
revoke all on table public.ai_platform_terms_acceptances from anon, authenticated;
revoke all on table public.ai_usage_events from anon, authenticated;
revoke all on table public.author_gpt_links from anon, authenticated;

create or replace function public.ensure_ai_credit_account(p_user_id uuid)
returns public.ai_credit_accounts
language plpgsql
security definer
set search_path = public
as $$
declare
  account_row public.ai_credit_accounts;
begin
  insert into public.ai_credit_accounts (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
  select * into account_row
  from public.ai_credit_accounts
  where user_id = p_user_id
  for update;
  return account_row;
end;
$$;

create or replace function public.accept_ai_platform_terms(
  p_user_id uuid,
  p_terms_version text,
  p_ip_address text default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if nullif(btrim(p_terms_version), '') is null then
    raise exception 'AI_TERMS_VERSION_REQUIRED';
  end if;
  insert into public.ai_platform_terms_acceptances (
    user_id, terms_version, ip_address, user_agent
  ) values (
    p_user_id, btrim(p_terms_version), nullif(btrim(p_ip_address), ''),
    nullif(btrim(p_user_agent), '')
  );
  return jsonb_build_object('accepted', true, 'termsVersion', btrim(p_terms_version));
end;
$$;

create or replace function public.reserve_ai_credits(
  p_user_id uuid,
  p_project_id uuid,
  p_request_id text,
  p_provider text,
  p_model text,
  p_estimated_credits bigint,
  p_terms_version text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  account_row public.ai_credit_accounts;
  usage_row public.ai_usage_events;
  transaction_row public.ai_credit_transactions;
  balance_after bigint;
  locked_after bigint;
begin
  if p_estimated_credits is null or p_estimated_credits <= 0 then
    raise exception 'AI_CREDIT_ESTIMATE_REQUIRED';
  end if;
  if not exists (
    select 1 from public.projects
    where id = p_project_id and owner_user_id = p_user_id
  ) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;
  if not exists (
    select 1 from public.ai_platform_terms_acceptances
    where user_id = p_user_id and terms_version = p_terms_version
  ) then
    raise exception 'AI_PLATFORM_TERMS_REQUIRED';
  end if;
  select * into usage_row from public.ai_usage_events
  where request_id = p_request_id;
  if found then
    return jsonb_build_object(
      'status', usage_row.status,
      'usageId', usage_row.id,
      'reservedCredits', usage_row.estimated_credits
    );
  end if;

  account_row := public.ensure_ai_credit_account(p_user_id);
  if account_row.balance < p_estimated_credits then
    raise exception 'AI_INSUFFICIENT_CREDIT';
  end if;
  balance_after := account_row.balance - p_estimated_credits;
  locked_after := account_row.locked_balance + p_estimated_credits;
  update public.ai_credit_accounts
  set balance = balance_after, locked_balance = locked_after, updated_at = now()
  where id = account_row.id;

  insert into public.ai_usage_events (
    user_id, project_id, request_id, provider, model, mode,
    estimated_credits, status
  ) values (
    p_user_id, p_project_id, p_request_id, p_provider, p_model,
    'platform_credits', p_estimated_credits, 'reserved'
  ) returning * into usage_row;

  insert into public.ai_credit_transactions (
    user_id, type, amount, balance_before, balance_after,
    locked_balance_before, locked_balance_after, source,
    idempotency_key, usage_id, status
  ) values (
    p_user_id, 'reserve', -p_estimated_credits, account_row.balance,
    balance_after, account_row.locked_balance, locked_after,
    'ai_usage_reserve', p_request_id, usage_row.id, 'completed'
  ) returning * into transaction_row;

  return jsonb_build_object(
    'status', 'reserved', 'usageId', usage_row.id,
    'transactionId', transaction_row.id, 'balanceAfter', balance_after,
    'reservedCredits', p_estimated_credits
  );
end;
$$;

create or replace function public.settle_ai_usage(
  p_usage_id uuid,
  p_actual_credits bigint,
  p_input_tokens bigint default null,
  p_output_tokens bigint default null,
  p_status text default 'completed',
  p_error_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  usage_row public.ai_usage_events;
  account_row public.ai_credit_accounts;
  adjustment bigint;
  balance_after bigint;
  locked_after bigint;
begin
  if p_actual_credits is null or p_actual_credits < 0 then
    raise exception 'AI_ACTUAL_CREDIT_INVALID';
  end if;
  select * into usage_row from public.ai_usage_events where id = p_usage_id for update;
  if not found then raise exception 'AI_USAGE_NOT_FOUND'; end if;
  if usage_row.status <> 'reserved' then
    return jsonb_build_object('status', usage_row.status, 'usageId', usage_row.id);
  end if;
  if p_status not in ('completed', 'failed', 'cancelled') then
    raise exception 'AI_USAGE_STATUS_INVALID';
  end if;

  account_row := public.ensure_ai_credit_account(usage_row.user_id);
  adjustment := usage_row.estimated_credits - p_actual_credits;
  balance_after := account_row.balance + adjustment;
  locked_after := account_row.locked_balance - usage_row.estimated_credits;
  if balance_after < 0 or locked_after < 0 then
    raise exception 'AI_CREDIT_SETTLEMENT_INVALID';
  end if;
  update public.ai_credit_accounts
  set balance = balance_after, locked_balance = locked_after, updated_at = now()
  where id = account_row.id;
  update public.ai_usage_events
  set actual_credits = p_actual_credits, input_tokens = p_input_tokens,
      output_tokens = p_output_tokens, status = p_status,
      error_code = nullif(btrim(p_error_code), ''), completed_at = now()
  where id = usage_row.id;
  insert into public.ai_credit_transactions (
    user_id, type, amount, balance_before, balance_after,
    locked_balance_before, locked_balance_after, source,
    idempotency_key, usage_id, status, note
  ) values (
    usage_row.user_id, case when adjustment >= 0 then 'refund' else 'settle' end,
    adjustment, account_row.balance, balance_after,
    account_row.locked_balance, locked_after, 'ai_usage_settle',
    usage_row.request_id || ':settle', usage_row.id, 'completed', p_status
  );
  return jsonb_build_object(
    'status', p_status, 'usageId', usage_row.id,
    'actualCredits', p_actual_credits, 'balanceAfter', balance_after
  );
end;
$$;

create or replace function public.confirm_ai_credit_payment(
  p_actor_id uuid,
  p_payment_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  payment_row public.ai_credit_payments;
  account_row public.ai_credit_accounts;
  transaction_row public.ai_credit_transactions;
  balance_after bigint;
begin
  select * into payment_row from public.ai_credit_payments
  where id = p_payment_id for update;
  if not found then raise exception 'AI_PAYMENT_NOT_FOUND'; end if;
  if payment_row.status = 'paid' then
    return jsonb_build_object('status', 'already_paid', 'paymentId', payment_row.id);
  end if;
  if payment_row.status not in ('pending', 'submitted') then
    raise exception 'AI_PAYMENT_NOT_CONFIRMABLE';
  end if;
  account_row := public.ensure_ai_credit_account(payment_row.user_id);
  balance_after := account_row.balance + payment_row.credit_amount;
  update public.ai_credit_accounts
  set balance = balance_after, updated_at = now()
  where id = account_row.id;
  update public.ai_credit_payments
  set status = 'paid', paid_at = now(), updated_at = now()
  where id = payment_row.id;
  insert into public.ai_credit_transactions (
    user_id, type, amount, balance_before, balance_after,
    locked_balance_before, locked_balance_after, source,
    idempotency_key, payment_id, actor_id, status
  ) values (
    payment_row.user_id, 'top_up', payment_row.credit_amount,
    account_row.balance, balance_after, account_row.locked_balance,
    account_row.locked_balance, 'ai_payment', payment_row.order_code,
    payment_row.id, p_actor_id, 'completed'
  ) returning * into transaction_row;
  return jsonb_build_object(
    'status', 'paid', 'paymentId', payment_row.id,
    'transactionId', transaction_row.id, 'balanceAfter', balance_after
  );
end;
$$;

create or replace function public.reject_ai_credit_payment(
  p_actor_id uuid,
  p_payment_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  payment_row public.ai_credit_payments;
begin
  if nullif(btrim(p_reason), '') is null then
    raise exception 'AI_PAYMENT_REJECTION_REASON_REQUIRED';
  end if;
  select * into payment_row from public.ai_credit_payments
  where id = p_payment_id for update;
  if not found then raise exception 'AI_PAYMENT_NOT_FOUND'; end if;
  if payment_row.status = 'cancelled' then
    return jsonb_build_object('status', 'already_cancelled', 'paymentId', payment_row.id);
  end if;
  if payment_row.status = 'paid' then
    raise exception 'AI_PAYMENT_ALREADY_PAID';
  end if;
  if payment_row.status not in ('pending', 'submitted') then
    raise exception 'AI_PAYMENT_NOT_REJECTABLE';
  end if;
  update public.ai_credit_payments
  set status = 'cancelled', note = left(btrim(p_reason), 500), updated_at = now()
  where id = payment_row.id;
  return jsonb_build_object('status', 'cancelled', 'paymentId', payment_row.id,
    'actorId', p_actor_id);
end;
$$;

insert into public.ai_credit_packages (name, price_vnd, credit_amount, bonus_credit)
values
  ('AI Beta · 100 credit', 50000, 100, 0),
  ('AI Beta · 250 credit', 100000, 250, 25),
  ('AI Beta · 700 credit', 250000, 700, 100)
on conflict (name) do nothing;

revoke all on function public.ensure_ai_credit_account(uuid) from public, anon, authenticated;
revoke all on function public.accept_ai_platform_terms(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.reserve_ai_credits(uuid, uuid, text, text, text, bigint, text) from public, anon, authenticated;
revoke all on function public.settle_ai_usage(uuid, bigint, bigint, bigint, text, text) from public, anon, authenticated;
revoke all on function public.confirm_ai_credit_payment(uuid, uuid) from public, anon, authenticated;
revoke all on function public.reject_ai_credit_payment(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.ensure_ai_credit_account(uuid) to service_role;
grant execute on function public.accept_ai_platform_terms(uuid, text, text, text) to service_role;
grant execute on function public.reserve_ai_credits(uuid, uuid, text, text, text, bigint, text) to service_role;
grant execute on function public.settle_ai_usage(uuid, bigint, bigint, bigint, text, text) to service_role;
grant execute on function public.confirm_ai_credit_payment(uuid, uuid) to service_role;
grant execute on function public.reject_ai_credit_payment(uuid, uuid, text) to service_role;
