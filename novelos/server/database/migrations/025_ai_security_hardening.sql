-- AI security hardening: make credit execution single-use and preserve admin audit evidence.

create table if not exists public.ai_security_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references public.app_users(id) on delete restrict,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  user_id uuid references public.app_users(id) on delete set null,
  before_status text,
  after_status text,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_security_audit_created
  on public.ai_security_audit_log(created_at desc);
create index if not exists idx_ai_security_audit_entity
  on public.ai_security_audit_log(entity_type, entity_id, created_at desc);

alter table public.ai_security_audit_log enable row level security;
revoke all on table public.ai_security_audit_log from public, anon, authenticated;
grant select, insert on table public.ai_security_audit_log to service_role;

drop function if exists public.reserve_ai_credits(uuid, uuid, text, text, text, bigint, text);

create or replace function public.reserve_ai_credits(
  p_user_id uuid,
  p_project_id uuid,
  p_request_id text,
  p_provider text,
  p_model text,
  p_estimated_credits bigint,
  p_terms_version text,
  p_daily_credit_limit bigint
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
  daily_usage bigint;
  normalized_request_id text := nullif(btrim(p_request_id), '');
begin
  if normalized_request_id is null
    or normalized_request_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
    raise exception 'AI_REQUEST_ID_INVALID';
  end if;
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

  select * into usage_row
  from public.ai_usage_events
  where request_id = normalized_request_id
  for update;
  if found then
    if usage_row.user_id <> p_user_id
      or usage_row.project_id is distinct from p_project_id
      or usage_row.provider <> p_provider
      or usage_row.model <> btrim(p_model)
      or usage_row.mode <> 'platform_credits' then
      raise exception 'AI_REQUEST_ID_CONFLICT';
    end if;
    raise exception 'AI_REQUEST_ID_REPLAY';
  end if;

  account_row := public.ensure_ai_credit_account(p_user_id);
  if p_daily_credit_limit is null or p_daily_credit_limit <= 0 then
    raise exception 'AI_DAILY_CREDIT_LIMIT_INVALID';
  end if;
  select coalesce(sum(
    case
      when status = 'reserved' then estimated_credits
      when status = 'completed' then actual_credits
      else 0
    end
  ), 0)
  into daily_usage
  from public.ai_usage_events
  where user_id = p_user_id
    and created_at >= now() - interval '24 hours';
  if daily_usage + p_estimated_credits > p_daily_credit_limit then
    raise exception 'AI_DAILY_CREDIT_LIMIT_EXCEEDED';
  end if;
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
    p_user_id, p_project_id, normalized_request_id, p_provider, btrim(p_model),
    'platform_credits', p_estimated_credits, 'reserved'
  )
  on conflict (request_id) do nothing
  returning * into usage_row;
  if not found then
    raise exception 'AI_REQUEST_ID_REPLAY';
  end if;

  insert into public.ai_credit_transactions (
    user_id, type, amount, balance_before, balance_after,
    locked_balance_before, locked_balance_after, source,
    idempotency_key, usage_id, status
  ) values (
    p_user_id, 'reserve', -p_estimated_credits, account_row.balance,
    balance_after, account_row.locked_balance, locked_after,
    'ai_usage_reserve', normalized_request_id, usage_row.id, 'completed'
  ) returning * into transaction_row;

  return jsonb_build_object(
    'status', 'reserved', 'usageId', usage_row.id,
    'transactionId', transaction_row.id, 'balanceAfter', balance_after,
    'reservedCredits', p_estimated_credits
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
  normalized_reason text := left(nullif(btrim(p_reason), ''), 500);
begin
  if not exists (
    select 1 from public.app_users
    where id = p_actor_id and role = 'admin'
  ) then
    raise exception 'AI_ADMIN_REQUIRED';
  end if;
  if normalized_reason is null then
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
  set status = 'cancelled', note = normalized_reason, updated_at = now()
  where id = payment_row.id;

  insert into public.ai_security_audit_log (
    actor_id, action, entity_type, entity_id, user_id,
    before_status, after_status, reason, metadata
  ) values (
    p_actor_id, 'AI_CREDIT_PAYMENT_REJECTED', 'ai_credit_payment', payment_row.id,
    payment_row.user_id, payment_row.status, 'cancelled', normalized_reason,
    jsonb_build_object('orderCode', payment_row.order_code)
  );

  return jsonb_build_object('status', 'cancelled', 'paymentId', payment_row.id,
    'actorId', p_actor_id);
end;
$$;

revoke all on function public.reserve_ai_credits(uuid, uuid, text, text, text, bigint, text, bigint)
  from public, anon, authenticated;
revoke all on function public.reject_ai_credit_payment(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.reserve_ai_credits(uuid, uuid, text, text, text, bigint, text, bigint)
  to service_role;
grant execute on function public.reject_ai_credit_payment(uuid, uuid, text)
  to service_role;
