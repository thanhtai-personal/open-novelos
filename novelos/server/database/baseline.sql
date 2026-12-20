-- Demo Story MVP database schema.
-- Run this as a single SQL setup file on a Supabase/Postgres project.

create extension if not exists pgcrypto;

create table if not exists public.app_users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  avatar_url text,
  role text not null default 'reader'
    check (role in ('reader', 'editor', 'admin')),
  status text not null default 'active'
    check (status in ('active', 'locked', 'disabled')),
  status_reason text,
  status_updated_at timestamptz,
  email_verified_at timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.app_user_login_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  author_name text not null,
  pen_name text,
  summary text,
  description text,
  cover_url text,
  status text not null default 'draft'
    check (status in ('draft', 'serializing', 'paused', 'completed', 'editing', 'unpublished')),
  genre text,
  total_chapters integer not null default 0 check (total_chapters >= 0),
  free_chapter_count integer not null default 0 check (free_chapter_count >= 0),
  started_at timestamptz,
  canon_version text,
  copyright_notice text,
  seo_intro text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  chapter_number integer not null check (chapter_number > 0),
  title text not null,
  slug text not null unique,
  content text not null,
  excerpt text,
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'published', 'archived')),
  access_type text not null default 'free'
    check (access_type in ('free', 'paid', 'paid_then_free', 'member_only', 'special', 'audio', 'unpublished')),
  price_credit integer not null default 0 check (price_credit >= 0),
  paid_publish_at timestamptz,
  free_publish_at timestamptz,
  syndication_publish_at timestamptz,
  has_audio boolean not null default false,
  has_related_extra boolean not null default false,
  version integer not null default 1 check (version > 0),
  content_hash text,
  edited_by uuid references public.app_users(id),
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  meta_title text,
  meta_description text,
  canonical_url text,
  unique (story_id, chapter_number)
);

create table if not exists public.chapter_versions (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  version integer not null default 1,
  content text not null,
  content_hash text not null,
  edited_by uuid references public.app_users(id),
  edit_note text,
  created_at timestamptz not null default now(),
  unique (chapter_id, version)
);

create table if not exists public.chapter_translations (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  language text not null
    check (language in ('vi', 'en', 'ko', 'ja', 'zh', 'th')),
  title text not null,
  content text not null,
  excerpt text,
  is_ai_translated boolean not null default false,
  content_hash text,
  edited_by uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (chapter_id, language)
);

alter table public.chapter_translations enable row level security;

create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.app_users(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  locked_balance integer not null default 0 check (locked_balance >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.credit_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  price_vnd integer not null check (price_vnd >= 0),
  credit_amount integer not null check (credit_amount > 0),
  bonus_credit integer not null default 0 check (bonus_credit >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  price_vnd integer not null check (price_vnd >= 0),
  duration_days integer not null default 30 check (duration_days > 0),
  monthly_credit integer not null default 0 check (monthly_credit >= 0),
  early_access boolean not null default false,
  audio_access boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  plan_id uuid not null references public.subscription_plans(id),
  status text not null default 'active'
    check (status in ('active', 'cancelled', 'expired')),
  starts_at timestamptz not null default now(),
  current_period_end timestamptz not null,
  cancel_at_period_end boolean not null default false,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  package_id uuid references public.credit_packages(id),
  order_code text not null unique,
  amount_money integer not null check (amount_money >= 0),
  credit_amount integer not null check (credit_amount > 0),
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

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  type text not null
    check (type in ('top_up', 'unlock_chapter', 'gift', 'promotion', 'refund', 'admin_adjustment', 'subscription_credit', 'expiration')),
  amount integer not null,
  balance_before integer not null check (balance_before >= 0),
  balance_after integer not null check (balance_after >= 0),
  locked_balance_before integer not null default 0 check (locked_balance_before >= 0),
  locked_balance_after integer not null default 0 check (locked_balance_after >= 0),
  source text not null,
  idempotency_key text,
  payment_id uuid references public.payments(id),
  chapter_id uuid references public.chapters(id),
  status text not null default 'completed'
    check (status in ('pending', 'completed', 'failed', 'cancelled')),
  actor_id uuid references public.app_users(id),
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, source, idempotency_key)
);

create table if not exists public.chapter_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  transaction_id uuid references public.wallet_transactions(id),
  purchased_at timestamptz not null default now(),
  unique (user_id, chapter_id)
);

alter table if exists public.wallets
  add column if not exists locked_balance integer not null default 0 check (locked_balance >= 0);

alter table if exists public.payments
  add column if not exists bank_message_code text,
  add column if not exists qr_url text,
  add column if not exists submitted_at timestamptz;

alter table if exists public.payments
  drop constraint if exists payments_status_check;

alter table if exists public.payments
  add constraint payments_status_check
  check (status in ('pending', 'submitted', 'paid', 'failed', 'cancelled', 'refunded'));

alter table if exists public.wallet_transactions
  add column if not exists locked_balance_before integer not null default 0 check (locked_balance_before >= 0),
  add column if not exists locked_balance_after integer not null default 0 check (locked_balance_after >= 0);

alter table if exists public.stories
  add column if not exists free_chapter_count integer not null default 0 check (free_chapter_count >= 0);

create table if not exists public.story_favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  story_id uuid not null references public.stories(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, story_id)
);

create table if not exists public.reading_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  story_slug text not null,
  chapter_slug text not null,
  chapter_number integer not null check (chapter_number > 0),
  chapter_title text not null,
  story_id uuid references public.stories(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete cascade,
  scroll_position numeric not null default 0,
  completed boolean not null default false,
  read_seconds integer not null default 0 check (read_seconds >= 0),
  read_at timestamptz,
  device_label text,
  updated_at timestamptz not null default now(),
  unique (user_id, story_slug, chapter_slug),
  unique (user_id, chapter_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  type text not null,
  title text not null,
  content text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.app_users(id) on delete cascade,
  new_chapter_enabled boolean not null default true,
  audio_enabled boolean not null default true,
  promotion_enabled boolean not null default false,
  system_enabled boolean not null default true,
  email_new_chapter_enabled boolean not null default false,
  email_transaction_enabled boolean not null default true,
  email_unlock_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.syndications (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  platform text not null,
  planned_at timestamptz,
  published_at timestamptz,
  url text,
  status text not null default 'not_posted'
    check (status in ('not_posted', 'scheduled', 'posted', 'needs_fix', 'removed', 'failed')),
  version integer not null default 1,
  note text,
  actor_id uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.syndication_platform_progress (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  platform text not null,
  last_published_chapter integer not null default 0 check (last_published_chapter >= 0),
  last_published_at timestamptz,
  status text not null default 'active'
    check (status in ('active', 'paused', 'error')),
  note text,
  actor_id uuid references public.app_users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (story_id, platform)
);

create table if not exists public.copyright_evidence (
  id uuid primary key default gen_random_uuid(),
  story_id uuid references public.stories(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete cascade,
  evidence_type text not null,
  file_url text,
  content_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.copyright_reports (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null,
  infringement_url text not null,
  copied_content text not null,
  screenshot_url text,
  note text,
  status text not null default 'new'
    check (status in ('new', 'reviewing', 'resolved', 'rejected')),
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.app_users(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_chapters_story_number on public.chapters(story_id, chapter_number);
create index if not exists idx_app_user_login_events_user_created on public.app_user_login_events(user_id, created_at desc);
create index if not exists idx_wallet_transactions_user_created on public.wallet_transactions(user_id, created_at desc);
create index if not exists idx_payments_order_code on public.payments(order_code);
create unique index if not exists idx_payments_provider_transaction
  on public.payments(provider_transaction_id)
  where provider_transaction_id is not null;
create index if not exists idx_audit_logs_created on public.audit_logs(created_at desc);
create index if not exists idx_reading_progress_user_updated on public.reading_progress(user_id, updated_at desc);
create index if not exists idx_notifications_user_created on public.notifications(user_id, created_at desc);
create index if not exists idx_subscriptions_user_status on public.subscriptions(user_id, status, current_period_end desc);
create index if not exists idx_story_favorites_user_created on public.story_favorites(user_id, created_at desc);
create index if not exists idx_chapter_translations_language
  on public.chapter_translations(language);
create index if not exists idx_chapter_translations_chapter_language
  on public.chapter_translations(chapter_id, language);
create unique index if not exists idx_syndications_chapter_platform_version
  on public.syndications(chapter_id, platform, version);
create index if not exists idx_syndication_platform_progress_story
  on public.syndication_platform_progress(story_id, platform);
create index if not exists idx_copyright_reports_status_created
  on public.copyright_reports(status, created_at desc);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_app_users_updated_at on public.app_users;
create trigger touch_app_users_updated_at
before update on public.app_users
for each row execute function public.touch_updated_at();

drop trigger if exists touch_stories_updated_at on public.stories;
create trigger touch_stories_updated_at
before update on public.stories
for each row execute function public.touch_updated_at();

drop trigger if exists touch_chapters_updated_at on public.chapters;
create trigger touch_chapters_updated_at
before update on public.chapters
for each row execute function public.touch_updated_at();

drop trigger if exists touch_chapter_translations_updated_at on public.chapter_translations;
create trigger touch_chapter_translations_updated_at
before update on public.chapter_translations
for each row execute function public.touch_updated_at();

drop trigger if exists touch_payments_updated_at on public.payments;
create trigger touch_payments_updated_at
before update on public.payments
for each row execute function public.touch_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.app_users (id, email, display_name, email_verified_at)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'display_name',
    case when new.email_confirmed_at is null then null else new.email_confirmed_at end
  )
  on conflict (id) do update
  set email = excluded.email,
      email_verified_at = excluded.email_verified_at;
  insert into public.wallets (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_auth_user();

create or replace function public.ensure_wallet(p_user_id uuid)
returns public.wallets
language plpgsql
security definer
set search_path = public
as $$
declare
  wallet_row public.wallets;
begin
  insert into public.wallets (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;

  select * into wallet_row
  from public.wallets
  where user_id = p_user_id
  for update;

  return wallet_row;
end;
$$;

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

create or replace function public.confirm_manual_payment(
  p_actor_id uuid,
  p_payment_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  payment_row public.payments;
  wallet_row public.wallets;
  transaction_id uuid;
  balance_after integer;
  locked_balance_after integer;
begin
  select * into payment_row
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'PAYMENT_NOT_FOUND';
  end if;

  if payment_row.status = 'paid' then
    return jsonb_build_object('status', 'already_paid', 'paymentId', payment_row.id);
  end if;

  if payment_row.status <> 'submitted' then
    raise exception 'PAYMENT_NOT_PENDING';
  end if;

  wallet_row := public.ensure_wallet(payment_row.user_id);
  balance_after := wallet_row.balance + payment_row.credit_amount;
  locked_balance_after := wallet_row.locked_balance - payment_row.credit_amount;

  if locked_balance_after < 0 then
    raise exception 'LOCKED_BALANCE_NOT_ENOUGH';
  end if;

  update public.wallets
  set balance = balance_after,
      locked_balance = locked_balance_after,
      updated_at = now()
  where id = wallet_row.id;

  update public.payments
  set status = 'paid', paid_at = now(), updated_at = now()
  where id = payment_row.id;

  insert into public.wallet_transactions (
    user_id, type, amount, balance_before, balance_after, source,
    locked_balance_before, locked_balance_after,
    payment_id, status, actor_id
  )
  values (
    payment_row.user_id, 'top_up', payment_row.credit_amount,
    wallet_row.balance, balance_after, 'manual_payment',
    wallet_row.locked_balance, locked_balance_after,
    payment_row.id, 'completed', p_actor_id
  )
  returning id into transaction_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    p_actor_id,
    'payment.confirm',
    'payment',
    payment_row.id,
    jsonb_build_object('transactionId', transaction_id, 'lockedBalanceAfter', locked_balance_after)
  );

  return jsonb_build_object(
    'status', 'paid',
    'transactionId', transaction_id,
    'balanceAfter', balance_after,
    'lockedBalanceAfter', locked_balance_after
  );
end;
$$;

create or replace function public.submit_manual_payment(
  p_user_id uuid,
  p_order_code text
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
begin
  select * into payment_row
  from public.payments
  where order_code = p_order_code
    and user_id = p_user_id
  for update;

  if not found then
    raise exception 'PAYMENT_NOT_FOUND';
  end if;

  if payment_row.status = 'submitted' then
    return jsonb_build_object('status', 'submitted', 'paymentId', payment_row.id);
  end if;

  if payment_row.status <> 'pending' then
    raise exception 'PAYMENT_NOT_PENDING';
  end if;

  wallet_row := public.ensure_wallet(payment_row.user_id);
  locked_balance_after := wallet_row.locked_balance + payment_row.credit_amount;

  update public.wallets
  set locked_balance = locked_balance_after,
      updated_at = now()
  where id = wallet_row.id;

  update public.payments
  set status = 'submitted',
      submitted_at = now(),
      updated_at = now()
  where id = payment_row.id;

  insert into public.wallet_transactions (
    user_id, type, amount, balance_before, balance_after, source,
    locked_balance_before, locked_balance_after,
    idempotency_key, payment_id, status
  )
  values (
    payment_row.user_id, 'top_up', payment_row.credit_amount,
    wallet_row.balance, wallet_row.balance, 'manual_payment_lock',
    wallet_row.locked_balance, locked_balance_after,
    payment_row.order_code, payment_row.id, 'pending'
  );

  return jsonb_build_object(
    'status', 'submitted',
    'paymentId', payment_row.id,
    'lockedBalanceAfter', locked_balance_after
  );
end;
$$;

create or replace function public.confirm_payment_webhook(
  p_order_code text,
  p_provider_transaction_id text,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  payment_row public.payments;
  wallet_row public.wallets;
  transaction_id uuid;
  balance_after integer;
  locked_balance_after integer;
begin
  if p_status not in ('submitted', 'failed', 'cancelled', 'refunded') then
    raise exception 'UNSUPPORTED_WEBHOOK_STATUS';
  end if;

  select * into payment_row
  from public.payments
  where order_code = p_order_code
  for update;

  if not found then
    raise exception 'PAYMENT_NOT_FOUND';
  end if;

  if payment_row.status = 'paid' then
    return jsonb_build_object('status', 'already_paid', 'paymentId', payment_row.id);
  end if;

  if payment_row.status <> 'pending' then
    return jsonb_build_object('status', payment_row.status, 'paymentId', payment_row.id);
  end if;

  if p_status <> 'paid' then
    if p_status = 'submitted' then
      wallet_row := public.ensure_wallet(payment_row.user_id);
      locked_balance_after := wallet_row.locked_balance + payment_row.credit_amount;

      update public.wallets
      set locked_balance = locked_balance_after,
          updated_at = now()
      where id = wallet_row.id;

      insert into public.wallet_transactions (
        user_id, type, amount, balance_before, balance_after, source,
        locked_balance_before, locked_balance_after,
        idempotency_key, payment_id, status
      )
      values (
        payment_row.user_id, 'top_up', payment_row.credit_amount,
        wallet_row.balance, wallet_row.balance, 'manual_payment_lock',
        wallet_row.locked_balance, locked_balance_after,
        payment_row.order_code, payment_row.id, 'pending'
      );
    end if;

    update public.payments
    set status = p_status,
        provider_transaction_id = coalesce(p_provider_transaction_id, provider_transaction_id),
        submitted_at = case when p_status = 'submitted' then now() else submitted_at end,
        updated_at = now()
    where id = payment_row.id;
    return jsonb_build_object('status', p_status, 'paymentId', payment_row.id);
  end if;
end;
$$;

create or replace function public.admin_adjust_wallet(
  p_actor_id uuid,
  p_user_id uuid,
  p_amount integer,
  p_note text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  wallet_row public.wallets;
  transaction_id uuid;
  balance_after integer;
begin
  if p_amount = 0 then
    raise exception 'ZERO_ADJUSTMENT';
  end if;

  wallet_row := public.ensure_wallet(p_user_id);
  balance_after := wallet_row.balance + p_amount;

  if balance_after < 0 then
    raise exception 'NEGATIVE_BALANCE';
  end if;

  update public.wallets
  set balance = balance_after
  where id = wallet_row.id;

  insert into public.wallet_transactions (
    user_id, type, amount, balance_before, balance_after, source,
    status, actor_id, note
  )
  values (
    p_user_id, 'admin_adjustment', p_amount,
    wallet_row.balance, balance_after, 'admin_adjustment',
    'completed', p_actor_id, p_note
  )
  returning id into transaction_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (p_actor_id, 'wallet.adjust', 'wallet', wallet_row.id, jsonb_build_object('amount', p_amount, 'note', p_note));

  return jsonb_build_object('status', 'adjusted', 'transactionId', transaction_id, 'balanceAfter', balance_after);
end;
$$;

create or replace function public.admin_refund_chapter_purchases(
  p_actor_id uuid,
  p_chapter_id uuid,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  purchase_row record;
  wallet_row public.wallets;
  balance_after integer;
  refunded_count integer := 0;
  refunded_credit integer := 0;
begin
  if not exists (select 1 from public.chapters where id = p_chapter_id) then
    raise exception 'CHAPTER_NOT_FOUND';
  end if;

  for purchase_row in
    select
      purchase.user_id,
      purchase.transaction_id,
      source_transaction.amount
    from public.chapter_purchases purchase
    join public.wallet_transactions source_transaction
      on source_transaction.id = purchase.transaction_id
    where purchase.chapter_id = p_chapter_id
      and source_transaction.type = 'unlock_chapter'
      and source_transaction.status = 'completed'
      and source_transaction.amount < 0
      and not exists (
        select 1
        from public.wallet_transactions refund_transaction
        where refund_transaction.user_id = purchase.user_id
          and refund_transaction.chapter_id = p_chapter_id
          and refund_transaction.type = 'refund'
          and refund_transaction.source = 'chapter_refund'
          and refund_transaction.idempotency_key = purchase.transaction_id::text
      )
  loop
    wallet_row := public.ensure_wallet(purchase_row.user_id);
    balance_after := wallet_row.balance + abs(purchase_row.amount);

    update public.wallets
    set balance = balance_after
    where id = wallet_row.id;

    insert into public.wallet_transactions (
      user_id, type, amount, balance_before, balance_after, source,
      idempotency_key, chapter_id, status, actor_id, note
    )
    values (
      purchase_row.user_id, 'refund', abs(purchase_row.amount),
      wallet_row.balance, balance_after, 'chapter_refund',
      purchase_row.transaction_id::text, p_chapter_id, 'completed', p_actor_id, p_note
    );

    refunded_count := refunded_count + 1;
    refunded_credit := refunded_credit + abs(purchase_row.amount);
  end loop;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  values (
    p_actor_id,
    'chapter.refund_purchases',
    'chapter',
    p_chapter_id,
    jsonb_build_object(
      'refundedCount', refunded_count,
      'refundedCredit', refunded_credit,
      'note', p_note
    )
  );

  return jsonb_build_object(
    'status', 'refunded',
    'refundedCount', refunded_count,
    'refundedCredit', refunded_credit
  );
end;
$$;

alter table public.app_users enable row level security;
alter table public.app_user_login_events enable row level security;
alter table public.stories enable row level security;
alter table public.chapters enable row level security;
alter table public.chapter_versions enable row level security;
alter table public.wallets enable row level security;
alter table public.credit_packages enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.chapter_purchases enable row level security;
alter table public.story_favorites enable row level security;
alter table public.reading_progress enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.syndications enable row level security;
alter table public.copyright_evidence enable row level security;
alter table public.copyright_reports enable row level security;
alter table public.audit_logs enable row level security;

revoke execute on all functions in schema public from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.unlock_chapter_for_user(uuid, uuid, text) to service_role;
    grant execute on function public.submit_manual_payment(uuid, text) to service_role;
    grant execute on function public.confirm_manual_payment(uuid, uuid) to service_role;
    grant execute on function public.confirm_payment_webhook(text, text, text) to service_role;
    grant execute on function public.admin_adjust_wallet(uuid, uuid, integer, text) to service_role;
    grant execute on function public.admin_refund_chapter_purchases(uuid, uuid, text) to service_role;
  end if;
end;
$$;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.stories, public.credit_packages, public.subscription_plans to anon, authenticated;
grant select on public.app_users, public.app_user_login_events, public.wallets, public.wallet_transactions,
  public.chapter_purchases, public.story_favorites, public.reading_progress, public.notifications, public.notification_preferences,
  public.subscriptions
  to authenticated;

drop policy if exists app_users_read_self on public.app_users;
create policy app_users_read_self on public.app_users
for select to authenticated
using ((select auth.uid()) = id);

drop policy if exists app_user_login_events_read_self on public.app_user_login_events;
create policy app_user_login_events_read_self on public.app_user_login_events
for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists wallets_read_self on public.wallets;
create policy wallets_read_self on public.wallets
for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists wallet_transactions_read_self on public.wallet_transactions;
create policy wallet_transactions_read_self on public.wallet_transactions
for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists chapter_purchases_read_self on public.chapter_purchases;
create policy chapter_purchases_read_self on public.chapter_purchases
for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists story_favorites_read_self on public.story_favorites;
create policy story_favorites_read_self on public.story_favorites
for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists notifications_read_self on public.notifications;
create policy notifications_read_self on public.notifications
for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists notification_preferences_read_self on public.notification_preferences;
create policy notification_preferences_read_self on public.notification_preferences
for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists stories_public_read on public.stories;
create policy stories_public_read on public.stories
for select to anon, authenticated
using (status <> 'unpublished');

drop policy if exists credit_packages_public_read on public.credit_packages;
create policy credit_packages_public_read on public.credit_packages
for select to anon, authenticated
using (active = true);

drop policy if exists subscription_plans_public_read on public.subscription_plans;
create policy subscription_plans_public_read on public.subscription_plans
for select to anon, authenticated
using (active = true);

drop policy if exists subscriptions_read_self on public.subscriptions;
create policy subscriptions_read_self on public.subscriptions
for select to authenticated
using ((select auth.uid()) = user_id);

insert into public.credit_packages (name, price_vnd, credit_amount, bonus_credit)
values
  ('Gói thử', 10000, 100, 0),
  ('Gói phổ thông', 30000, 300, 30),
  ('Gói tiết kiệm', 50000, 500, 80),
  ('Gói dài hạn', 100000, 1000, 250)
on conflict (name) do update
set price_vnd = excluded.price_vnd,
    credit_amount = excluded.credit_amount,
    bonus_credit = excluded.bonus_credit,
    active = true;

insert into public.subscription_plans (name, price_vnd, duration_days, monthly_credit, early_access, audio_access)
values
  ('Đạo hữu', 49000, 30, 300, true, false),
  ('Chân truyền', 99000, 30, 700, true, true)
on conflict (name) do update
set price_vnd = excluded.price_vnd,
    duration_days = excluded.duration_days,
    monthly_credit = excluded.monthly_credit,
    early_access = excluded.early_access,
    audio_access = excluded.audio_access,
    active = true;
