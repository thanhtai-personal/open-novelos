alter table public.stories
  add column if not exists free_chapter_count integer not null default 0 check (free_chapter_count >= 0);

create or replace function public.unlock_chapter_for_user(
  p_user_id uuid,
  p_chapter_id uuid,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  chapter_row public.chapters;
  story_row public.stories;
  wallet_row public.wallets;
  existing_purchase public.chapter_purchases;
  transaction_id uuid;
  balance_after integer;
begin
  select * into chapter_row
  from public.chapters
  where id = p_chapter_id
  for update;

  if not found then
    raise exception 'CHAPTER_NOT_FOUND';
  end if;

  if chapter_row.status <> 'published' then
    raise exception 'CHAPTER_NOT_PUBLISHED';
  end if;

  select * into story_row
  from public.stories
  where id = chapter_row.story_id;

  select * into existing_purchase
  from public.chapter_purchases
  where user_id = p_user_id and chapter_id = p_chapter_id;

  if found then
    return jsonb_build_object('status', 'already_purchased', 'purchaseId', existing_purchase.id);
  end if;

  if chapter_row.access_type = 'free'
    or chapter_row.price_credit = 0
    or chapter_row.chapter_number <= coalesce(story_row.free_chapter_count, 0)
    or (chapter_row.free_publish_at is not null and chapter_row.free_publish_at <= now()) then
    insert into public.chapter_purchases (user_id, chapter_id)
    values (p_user_id, p_chapter_id)
    on conflict (user_id, chapter_id) do nothing
    returning * into existing_purchase;
    return jsonb_build_object('status', 'free', 'purchaseId', existing_purchase.id);
  end if;

  wallet_row := public.ensure_wallet(p_user_id);
  if wallet_row.balance < chapter_row.price_credit then
    raise exception 'INSUFFICIENT_CREDIT';
  end if;

  balance_after := wallet_row.balance - chapter_row.price_credit;
  update public.wallets
  set balance = balance_after
  where id = wallet_row.id;

  insert into public.wallet_transactions (
    user_id, type, amount, balance_before, balance_after, source,
    idempotency_key, chapter_id, status
  )
  values (
    p_user_id, 'unlock_chapter', -chapter_row.price_credit,
    wallet_row.balance, balance_after, 'unlock_chapter',
    p_idempotency_key, p_chapter_id, 'completed'
  )
  returning id into transaction_id;

  insert into public.chapter_purchases (user_id, chapter_id, transaction_id)
  values (p_user_id, p_chapter_id, transaction_id)
  returning * into existing_purchase;

  return jsonb_build_object(
    'status', 'purchased',
    'purchaseId', existing_purchase.id,
    'transactionId', transaction_id,
    'balanceAfter', balance_after
  );
exception
  when unique_violation then
    select * into existing_purchase
    from public.chapter_purchases
    where user_id = p_user_id and chapter_id = p_chapter_id;
    return jsonb_build_object('status', 'already_purchased', 'purchaseId', existing_purchase.id);
end;
$$;
