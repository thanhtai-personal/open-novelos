-- Close the source-level database gaps identified by SECURITY_AUDIT.md.
-- Syndication progress is an internal publishing table and remains service-only.

alter table public.syndication_platform_progress enable row level security;

revoke all on table public.syndication_platform_progress
  from public, anon, authenticated;

create or replace function public.create_subscription_for_user(
  p_user_id uuid,
  p_plan_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan_row public.subscription_plans%rowtype;
  subscription_row public.subscriptions%rowtype;
begin
  perform 1
  from public.app_users
  where id = p_user_id and status = 'active'
  for update;
  if not found then
    raise exception 'ACTIVE_USER_REQUIRED';
  end if;

  select * into plan_row
  from public.subscription_plans
  where id = p_plan_id and active = true
  for share;
  if not found then
    raise exception 'SUBSCRIPTION_PLAN_NOT_FOUND';
  end if;
  if plan_row.price_vnd > 0 then
    raise exception 'VERIFIED_PAYMENT_REQUIRED';
  end if;

  update public.subscriptions
  set status = 'cancelled',
      cancelled_at = now(),
      cancel_at_period_end = false,
      updated_at = now()
  where user_id = p_user_id and status = 'active';

  insert into public.subscriptions (
    user_id,
    plan_id,
    starts_at,
    current_period_end,
    status
  )
  values (
    p_user_id,
    plan_row.id,
    now(),
    now() + make_interval(days => plan_row.duration_days),
    'active'
  )
  returning * into subscription_row;

  return to_jsonb(subscription_row);
end;
$$;

revoke execute on function public.create_subscription_for_user(uuid, uuid)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete
      on table public.syndication_platform_progress to service_role;
    grant execute on function public.create_subscription_for_user(uuid, uuid)
      to service_role;
  end if;
end;
$$;
