-- Defense in depth: payment confirmation must authorize the actor inside the SECURITY DEFINER RPC.
-- Run this only after 025_ai_security_hardening.sql has been applied.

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
  if not exists (
    select 1 from public.app_users
    where id = p_actor_id and role = 'admin'
  ) then
    raise exception 'AI_ADMIN_REQUIRED';
  end if;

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

  insert into public.ai_security_audit_log (
    actor_id, action, entity_type, entity_id, user_id,
    before_status, after_status, reason, metadata
  ) values (
    p_actor_id, 'AI_CREDIT_PAYMENT_CONFIRMED', 'ai_credit_payment', payment_row.id,
    payment_row.user_id, payment_row.status, 'paid', null,
    jsonb_build_object(
      'orderCode', payment_row.order_code,
      'creditAmount', payment_row.credit_amount
    )
  );

  return jsonb_build_object(
    'status', 'paid', 'paymentId', payment_row.id,
    'transactionId', transaction_row.id, 'balanceAfter', balance_after
  );
end;
$$;

revoke all on function public.confirm_ai_credit_payment(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.confirm_ai_credit_payment(uuid, uuid)
  to service_role;
