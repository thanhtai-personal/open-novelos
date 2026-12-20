-- One app user per email.
-- Switching Supabase projects issues new Auth UUIDs, which created duplicate,
-- empty app_users rows for existing emails. This migration:
--   1. adds app_users.auth_user_id so a row can be linked to a newer Supabase
--      Auth UUID while keeping its original id (and all story data);
--   2. merges duplicate emails into the row that owns the most story data,
--      re-pointing every user reference to the kept row;
--   3. enforces case-insensitive unique email.

alter table public.app_users
  add column if not exists auth_user_id uuid;

create unique index if not exists app_users_auth_user_id_unique
  on public.app_users (auth_user_id)
  where auth_user_id is not null;

update public.app_users
set email = lower(trim(email))
where email is not null and email <> lower(trim(email));

update public.app_users set email = null where email = '';

do $merge_duplicate_emails$
declare
  ref record;
  dup record;
  r record;
  n bigint;
  v_keeper public.app_users%rowtype;
  v_latest uuid;
  v_role text;
begin
  -- Every app user involved in a duplicate email.
  create temporary table merge_candidates on commit drop as
  select u.id, u.email, u.role, u.created_at, u.last_login_at,
         0::bigint as projects_owned, 0::bigint as references_count
  from public.app_users u
  where u.email is not null
    and u.email in (
      select email from public.app_users
      where email is not null
      group by email having count(*) > 1
    );

  if not exists (select 1 from merge_candidates) then
    raise notice 'app_users: no duplicate emails';
    return;
  end if;

  -- Columns that can hold an app user id: every uuid column, plus text columns
  -- whose name looks like a user/actor reference (legacy tables lost their FKs).
  create temporary table merge_ref_columns on commit drop as
  select c.table_schema, c.table_name, c.column_name, c.data_type
  from information_schema.columns c
  join information_schema.tables t
    on t.table_schema = c.table_schema and t.table_name = c.table_name
  where c.table_schema = 'public'
    and t.table_type = 'BASE TABLE'
    and c.table_name not in ('app_users', 'novelos_selfhosted_migrations',
                             'novelos_selfhosted_legacy_migrations')
    and (
      c.data_type = 'uuid'
      or (c.data_type in ('text', 'character varying')
          and c.column_name ~ '(user|owner|actor|author|_by|_by_id|created_by|updated_by|reviewer|member)')
    );

  -- Score each candidate by how much data references it.
  for ref in select * from merge_ref_columns loop
    for r in execute format(
      'select %I::text as uid, count(*) as cnt from %I.%I where %I::text in (select id::text from merge_candidates) group by 1',
      ref.column_name, ref.table_schema, ref.table_name, ref.column_name)
    loop
      update merge_candidates
      set references_count = references_count + r.cnt,
          projects_owned = projects_owned + case
            when ref.table_name = 'projects' and ref.column_name = 'owner_user_id'
            then r.cnt else 0 end
      where id::text = r.uid;
    end loop;
  end loop;

  for dup in select distinct email from merge_candidates loop
    -- Keeper: owns the most story data, then highest role, then oldest.
    select u.* into v_keeper
    from public.app_users u
    join merge_candidates c on c.id = u.id
    where c.email = dup.email
    order by c.projects_owned desc,
             c.references_count desc,
             case u.role when 'admin' then 3 when 'editor' then 2 else 1 end desc,
             u.created_at asc
    limit 1
    for update of u;

    -- The most recently used row carries the current Supabase Auth UUID.
    select c.id into v_latest
    from merge_candidates c
    where c.email = dup.email
    order by c.last_login_at desc nulls last, c.created_at desc
    limit 1;

    -- Free unique usernames held by the rows being merged away.
    create temporary table merge_losers on commit drop as
    select u.* from public.app_users u
    join merge_candidates c on c.id = u.id
    where c.email = dup.email and u.id <> v_keeper.id;
    update public.app_users set username = null
    where id in (select id from merge_losers);

    -- Highest role across the merged rows.
    select x.role into v_role
    from (select v_keeper.role as role union all select l.role from merge_losers l) x
    order by case x.role when 'admin' then 3 when 'editor' then 2 else 1 end desc
    limit 1;

    update public.app_users k set
      username = coalesce(k.username, (select l.username from merge_losers l where l.username is not null order by l.created_at limit 1)),
      display_name = coalesce(k.display_name, (select l.display_name from merge_losers l where l.display_name is not null order by l.created_at limit 1)),
      avatar_url = coalesce(k.avatar_url, (select l.avatar_url from merge_losers l where l.avatar_url is not null order by l.created_at limit 1)),
      vietnamese_author_conversation_enabled = coalesce(k.vietnamese_author_conversation_enabled,
        (select l.vietnamese_author_conversation_enabled from merge_losers l where l.vietnamese_author_conversation_enabled is not null order by l.created_at limit 1)),
      role = v_role,
      email_verified_at = greatest(k.email_verified_at, (select max(l.email_verified_at) from merge_losers l)),
      last_login_at = greatest(k.last_login_at, (select max(l.last_login_at) from merge_losers l)),
      created_at = least(k.created_at, (select min(l.created_at) from merge_losers l)),
      registration_site = case when k.registration_site = 'unknown'
        then coalesce((select l.registration_site from merge_losers l where l.registration_site <> 'unknown' order by l.created_at limit 1), k.registration_site)
        else k.registration_site end,
      auth_user_id = case when v_latest <> k.id then v_latest else k.auth_user_id end,
      updated_at = now()
    where k.id = v_keeper.id;

    -- Re-point every reference from merged rows to the keeper. A row that would
    -- duplicate one the keeper already has (unique constraint) is dropped.
    for ref in select * from merge_ref_columns loop
      for r in execute format(
        'select ctid from %I.%I where %I::text in (select id::text from merge_losers)',
        ref.table_schema, ref.table_name, ref.column_name)
      loop
        begin
          execute format(
            'update %I.%I set %I = $1::%s where ctid = $2',
            ref.table_schema, ref.table_name, ref.column_name,
            case when ref.data_type = 'uuid' then 'uuid' else 'text' end)
          using v_keeper.id::text, r.ctid;
        exception when unique_violation then
          execute format('delete from %I.%I where ctid = $1',
            ref.table_schema, ref.table_name)
          using r.ctid;
          raise notice 'dropped duplicate %.% row while merging %',
            ref.table_name, ref.column_name, dup.email;
        end;
      end loop;
    end loop;

    delete from public.app_users where id in (select id from merge_losers);
    get diagnostics n = row_count;
    raise notice 'merged % duplicate row(s) for % into % (auth_user_id=%)',
      n, dup.email, v_keeper.id,
      case when v_latest <> v_keeper.id then v_latest::text else '-' end;

    drop table merge_losers;
  end loop;
end;
$merge_duplicate_emails$;

create unique index if not exists app_users_email_unique
  on public.app_users (lower(email))
  where email is not null;
