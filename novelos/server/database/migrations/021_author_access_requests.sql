-- Reader accounts may request NovelOS Studio author access. Requests are
-- reviewed by an admin; only the trusted NestJS backend can read or mutate them.

create table if not exists public.author_access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  requested_role text not null default 'editor'
    check (requested_role = 'editor'),
  status text not null default 'PENDING'
    check (status in ('PENDING','APPROVED','REJECTED')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references public.app_users(id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (review_note is null or char_length(review_note) <= 2000)
);

create unique index if not exists idx_author_access_requests_one_pending
  on public.author_access_requests(user_id)
  where status = 'PENDING';

create index if not exists idx_author_access_requests_status_requested
  on public.author_access_requests(status, requested_at desc);

alter table public.author_access_requests enable row level security;

revoke all on table public.author_access_requests from public, anon, authenticated;

create or replace function public.review_author_access_request(
  p_request_id uuid,
  p_admin_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_row public.author_access_requests%rowtype;
begin
  if p_decision not in ('APPROVED', 'REJECTED') then
    raise exception 'INVALID_AUTHOR_ACCESS_DECISION';
  end if;
  if char_length(coalesce(p_note, '')) > 2000 then
    raise exception 'AUTHOR_ACCESS_NOTE_TOO_LONG';
  end if;
  if not exists (
    select 1 from public.app_users
    where id = p_admin_id and role = 'admin' and status = 'active'
  ) then
    raise exception 'ADMIN_REQUIRED';
  end if;

  select * into request_row
  from public.author_access_requests
  where id = p_request_id and status = 'PENDING'
  for update;
  if not found then
    raise exception 'AUTHOR_ACCESS_REQUEST_NOT_PENDING';
  end if;

  if p_decision = 'APPROVED' then
    update public.app_users
    set role = case when role = 'admin' then role else 'editor' end,
        updated_at = now()
    where id = request_row.user_id and status = 'active';
    if not found then
      raise exception 'ACTIVE_USER_REQUIRED';
    end if;
  end if;

  update public.author_access_requests
  set status = p_decision,
      reviewed_by = p_admin_id,
      reviewed_at = now(),
      review_note = nullif(btrim(coalesce(p_note, '')), '')
  where id = request_row.id
  returning * into request_row;

  insert into public.audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata
  )
  values (
    p_admin_id,
    'author_access_request.review',
    'author_access_request',
    request_row.id,
    jsonb_build_object(
      'decision', p_decision,
      'targetUserId', request_row.user_id
    )
  );

  return to_jsonb(request_row);
end;
$$;

revoke execute on function public.review_author_access_request(uuid, uuid, text, text)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete
      on table public.author_access_requests to service_role;
    grant execute on function public.review_author_access_request(
      uuid, uuid, text, text
    ) to service_role;
  end if;
end;
$$;
