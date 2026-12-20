create or replace function public.reject_manual_payment(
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
  payment_row public.payments;
  wallet_row public.wallets;
  locked_balance_after integer;
  clean_reason text;
begin
  clean_reason := nullif(btrim(p_reason), '');
  if clean_reason is null then
    raise exception 'REJECT_REASON_REQUIRED';
  end if;

  select * into payment_row
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'PAYMENT_NOT_FOUND';
  end if;

  if payment_row.status in ('failed', 'cancelled') then
    return jsonb_build_object('status', payment_row.status, 'paymentId', payment_row.id);
  end if;

  if payment_row.status not in ('pending', 'submitted') then
    raise exception 'PAYMENT_NOT_REJECTABLE';
  end if;

  if payment_row.status = 'submitted' then
    wallet_row := public.ensure_wallet(payment_row.user_id);
    locked_balance_after := wallet_row.locked_balance - payment_row.credit_amount;

    if locked_balance_after < 0 then
      raise exception 'LOCKED_BALANCE_NOT_ENOUGH';
    end if;

    update public.wallets
    set locked_balance = locked_balance_after,
        updated_at = now()
    where id = wallet_row.id;

    update public.wallet_transactions
    set status = 'cancelled',
        note = concat_ws(E'\n', nullif(note, ''), 'Admin rejected payment: ' || clean_reason)
    where payment_id = payment_row.id
      and source = 'manual_payment_lock'
      and status = 'pending';
  else
    locked_balance_after := null;
  end if;

  update public.payments
  set status = 'failed',
      note = concat_ws(E'\n', nullif(note, ''), 'Admin rejected: ' || clean_reason),
      updated_at = now()
  where id = payment_row.id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    p_actor_id,
    'payment.reject',
    'payment',
    payment_row.id,
    jsonb_build_object('reason', clean_reason, 'lockedBalanceAfter', locked_balance_after)
  );

  return jsonb_build_object(
    'status', 'failed',
    'paymentId', payment_row.id,
    'lockedBalanceAfter', locked_balance_after
  );
end;
$$;

grant execute on function public.reject_manual_payment(uuid, uuid, text) to service_role;
