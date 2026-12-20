-- Public-reader and payment invariants. RPCs stay service-role-only.
-- Apply through the repository migration runner, after 012.

create or replace function public.unlock_chapter_for_user(
  p_user_id uuid, p_chapter_id uuid, p_idempotency_key text default null
)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  chapter_row public.chapters;
  story_row public.stories;
  wallet_row public.wallets;
  purchase_row public.chapter_purchases;
  transaction_row public.wallet_transactions;
  next_balance integer;
begin
  if not exists (select 1 from public.app_users where id = p_user_id and status = 'active') then
    raise exception 'ACTIVE_USER_REQUIRED';
  end if;
  select * into chapter_row from public.chapters where id = p_chapter_id for update;
  if not found then raise exception 'CHAPTER_NOT_FOUND'; end if;
  if chapter_row.status <> 'published' then raise exception 'CHAPTER_NOT_PUBLISHED'; end if;
  select * into story_row from public.stories where id = chapter_row.story_id;
  if not found or story_row.status not in ('serializing', 'paused', 'completed', 'editing') then
    raise exception 'STORY_NOT_PUBLISHED';
  end if;
  select * into purchase_row from public.chapter_purchases
    where user_id = p_user_id and chapter_id = p_chapter_id;
  if found then
    return jsonb_build_object('status', 'already_purchased', 'purchaseId', purchase_row.id);
  end if;

  -- Serialize all debits for this wallet before inspecting its idempotency key.
  wallet_row := public.ensure_wallet(p_user_id);
  if p_idempotency_key is not null then
    select * into transaction_row from public.wallet_transactions
      where user_id = p_user_id and source = 'unlock_chapter' and idempotency_key = p_idempotency_key;
    if found then raise exception 'IDEMPOTENCY_KEY_CONFLICT'; end if;
  end if;
  if chapter_row.access_type = 'free' or chapter_row.price_credit = 0
    or chapter_row.chapter_number <= story_row.free_chapter_count
    or (chapter_row.free_publish_at is not null and chapter_row.free_publish_at <= now()) then
    insert into public.chapter_purchases (user_id, chapter_id)
      values (p_user_id, p_chapter_id) returning * into purchase_row;
    return jsonb_build_object('status', 'free', 'purchaseId', purchase_row.id);
  end if;
  if wallet_row.balance < chapter_row.price_credit then raise exception 'INSUFFICIENT_CREDIT'; end if;
  next_balance := wallet_row.balance - chapter_row.price_credit;
  update public.wallets set balance = next_balance, updated_at = now() where id = wallet_row.id;
  insert into public.wallet_transactions (
    user_id, type, amount, balance_before, balance_after, locked_balance_before,
    locked_balance_after, source, idempotency_key, chapter_id, status
  ) values (
    p_user_id, 'unlock_chapter', -chapter_row.price_credit, wallet_row.balance,
    next_balance, wallet_row.locked_balance, wallet_row.locked_balance,
    'unlock_chapter', p_idempotency_key, p_chapter_id, 'completed'
  ) returning * into transaction_row;
  insert into public.chapter_purchases (user_id, chapter_id, transaction_id)
    values (p_user_id, p_chapter_id, transaction_row.id) returning * into purchase_row;
  return jsonb_build_object('status', 'purchased', 'purchaseId', purchase_row.id,
    'transactionId', transaction_row.id, 'balanceAfter', next_balance);
end;
$$;

create or replace function public.confirm_payment_webhook(
  p_order_code text, p_provider_transaction_id text, p_status text
)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  payment_row public.payments;
  wallet_row public.wallets;
  next_balance integer;
  next_locked integer;
  transaction_id uuid;
begin
  if p_status is null or p_status not in ('submitted', 'paid', 'failed', 'cancelled', 'refunded') then
    raise exception 'UNSUPPORTED_WEBHOOK_STATUS';
  end if;
  if nullif(btrim(p_provider_transaction_id), '') is null then
    raise exception 'PROVIDER_TRANSACTION_ID_REQUIRED';
  end if;
  -- A provider transfer may settle one order only, including concurrent callbacks.
  perform pg_advisory_xact_lock(hashtextextended('payment-webhook:' || p_provider_transaction_id, 0));
  select * into payment_row from public.payments where order_code = p_order_code for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  if exists (select 1 from public.payments where id <> payment_row.id
      and provider = payment_row.provider and provider_transaction_id = p_provider_transaction_id) then
    raise exception 'PROVIDER_TRANSACTION_CONFLICT';
  end if;
  if payment_row.provider_transaction_id is not null
    and payment_row.provider_transaction_id <> p_provider_transaction_id then
    raise exception 'PROVIDER_TRANSACTION_CONFLICT';
  end if;
  if payment_row.status = p_status or payment_row.status in ('failed', 'cancelled', 'refunded')
    or (payment_row.status = 'paid' and p_status <> 'refunded')
    or (payment_row.status = 'submitted' and p_status = 'submitted') then
    return jsonb_build_object('status', case when payment_row.status = 'paid' then 'already_paid' else payment_row.status end,
      'paymentId', payment_row.id);
  end if;
  if p_status = 'refunded' and payment_row.status <> 'paid' then
    raise exception 'PAYMENT_NOT_PAID';
  end if;

  wallet_row := public.ensure_wallet(payment_row.user_id);
  next_balance := wallet_row.balance;
  next_locked := wallet_row.locked_balance;
  if payment_row.status = 'submitted' then
    next_locked := next_locked - payment_row.credit_amount;
    if next_locked < 0 then raise exception 'LOCKED_BALANCE_NOT_ENOUGH'; end if;
  end if;
  if p_status = 'submitted' then
    next_locked := next_locked + payment_row.credit_amount;
  elsif p_status = 'paid' then
    next_balance := next_balance + payment_row.credit_amount;
  elsif p_status = 'refunded' then
    next_balance := next_balance - payment_row.credit_amount;
    if next_balance < 0 then raise exception 'INSUFFICIENT_CREDIT_FOR_REFUND'; end if;
  end if;
  update public.wallets set balance = next_balance, locked_balance = next_locked,
    updated_at = now() where id = wallet_row.id;
  update public.payments set status = p_status,
    provider_transaction_id = p_provider_transaction_id,
    submitted_at = case when p_status = 'submitted' then now() else submitted_at end,
    paid_at = case when p_status = 'paid' then now() else paid_at end,
    updated_at = now() where id = payment_row.id;
  if payment_row.status = 'submitted' then
    update public.wallet_transactions set status = case when p_status = 'paid' then 'completed' else 'cancelled' end
      where payment_id = payment_row.id and source = 'manual_payment_lock' and status = 'pending';
  end if;
  insert into public.wallet_transactions (
    user_id, type, amount, balance_before, balance_after, locked_balance_before,
    locked_balance_after, source, idempotency_key, payment_id, status
  ) values (
    payment_row.user_id, case when p_status = 'refunded' then 'refund' else 'top_up' end,
    case when p_status = 'submitted' then payment_row.credit_amount else next_balance - wallet_row.balance end,
    wallet_row.balance, next_balance, wallet_row.locked_balance, next_locked,
    case when p_status = 'submitted' then 'manual_payment_lock' else 'payment_webhook' end,
    case when p_status = 'submitted' then payment_row.order_code else payment_row.order_code || ':' || p_status end,
    payment_row.id, case when p_status = 'submitted' then 'pending' else 'completed' end
  ) returning id into transaction_id;
  return jsonb_build_object('status', p_status, 'paymentId', payment_row.id,
    'transactionId', transaction_id, 'balanceAfter', next_balance, 'lockedBalanceAfter', next_locked);
end;
$$;

create or replace function public.create_subscription_for_user(p_user_id uuid, p_plan_id uuid)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  plan_row public.subscription_plans;
  subscription_row public.subscriptions;
begin
  -- Lock the owner even before a subscription exists, serializing replacements.
  perform 1 from public.app_users where id = p_user_id and status = 'active' for update;
  if not found then raise exception 'ACTIVE_USER_REQUIRED'; end if;
  select * into plan_row from public.subscription_plans where id = p_plan_id and active = true for share;
  if not found then raise exception 'SUBSCRIPTION_PLAN_NOT_FOUND'; end if;
  update public.subscriptions set status = 'cancelled', cancelled_at = now(),
    cancel_at_period_end = false, updated_at = now()
    where user_id = p_user_id and status = 'active';
  insert into public.subscriptions (user_id, plan_id, starts_at, current_period_end, status)
    values (p_user_id, plan_row.id, now(), now() + make_interval(days => plan_row.duration_days), 'active')
    returning * into subscription_row;
  return to_jsonb(subscription_row);
end;
$$;

create or replace function public.cancel_subscription_for_user(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare subscription_row public.subscriptions;
begin
  perform 1 from public.app_users where id = p_user_id and status = 'active' for update;
  if not found then raise exception 'ACTIVE_USER_REQUIRED'; end if;
  update public.subscriptions set cancel_at_period_end = true,
    cancelled_at = coalesce(cancelled_at, now()), updated_at = now()
    where id = (select id from public.subscriptions where user_id = p_user_id
      and status = 'active' and starts_at <= now() and current_period_end > now()
      order by current_period_end desc limit 1)
    returning * into subscription_row;
  if not found then raise exception 'SUBSCRIPTION_NOT_FOUND'; end if;
  return to_jsonb(subscription_row);
end;
$$;

create or replace function public.restore_chapter_version(p_actor_id uuid, p_chapter_id uuid, p_version integer)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  chapter_row public.chapters;
  selected_version public.chapter_versions;
  next_version integer;
begin
  if not exists (select 1 from public.app_users where id = p_actor_id and role = 'admin' and status = 'active') then
    raise exception 'ADMIN_REQUIRED';
  end if;
  select * into chapter_row from public.chapters where id = p_chapter_id for update;
  if not found then raise exception 'CHAPTER_NOT_FOUND'; end if;
  select * into selected_version from public.chapter_versions where chapter_id = p_chapter_id and version = p_version;
  if not found then raise exception 'CHAPTER_VERSION_NOT_FOUND'; end if;
  select greatest(chapter_row.version, coalesce(max(version), 0)) + 1 into next_version
    from public.chapter_versions where chapter_id = p_chapter_id;
  update public.chapters set content = selected_version.content, content_hash = selected_version.content_hash,
    edited_by = p_actor_id, version = next_version, updated_at = now()
    where id = p_chapter_id returning * into chapter_row;
  insert into public.chapter_translations (chapter_id, language, title, content, content_hash,
    excerpt, is_ai_translated, edited_by, updated_at)
    values (p_chapter_id, 'vi', chapter_row.title, selected_version.content, selected_version.content_hash,
      chapter_row.excerpt, false, p_actor_id, now())
    on conflict (chapter_id, language) do update set content = excluded.content, content_hash = excluded.content_hash,
      is_ai_translated = false, edited_by = excluded.edited_by, updated_at = excluded.updated_at;
  insert into public.chapter_versions (chapter_id, version, content, content_hash, edited_by, edit_note)
    values (p_chapter_id, next_version, selected_version.content, selected_version.content_hash, p_actor_id,
      'Restored from version ' || p_version);
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
    values (p_actor_id, 'chapter.version.restore', 'chapter', p_chapter_id,
      jsonb_build_object('fromVersion', p_version, 'newVersion', next_version));
  return to_jsonb(chapter_row);
end;
$$;

revoke execute on function public.unlock_chapter_for_user(uuid, uuid, text),
  public.confirm_payment_webhook(text, text, text),
  public.create_subscription_for_user(uuid, uuid), public.cancel_subscription_for_user(uuid),
  public.restore_chapter_version(uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.unlock_chapter_for_user(uuid, uuid, text),
  public.confirm_payment_webhook(text, text, text),
  public.create_subscription_for_user(uuid, uuid), public.cancel_subscription_for_user(uuid),
  public.restore_chapter_version(uuid, uuid, integer) to service_role;

-- Public PostgREST access observes the same story publication boundary as Nest.
drop policy if exists stories_public_read on public.stories;
create policy stories_public_read on public.stories for select to anon, authenticated
  using (status in ('serializing', 'paused', 'completed', 'editing'));
