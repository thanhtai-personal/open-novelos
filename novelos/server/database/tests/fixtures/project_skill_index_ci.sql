-- CI-only seed for the project-scoped data migration 165.
-- Keep the production migration fail-fast when the expected project is absent.
insert into auth.users (id, email)
values ('68ab8803-ea22-5895-a1f3-0203ea9bde29', 'author@example.com')
on conflict (id) do nothing;

insert into public.app_users (id, email, display_name, role, status)
values (
  '68ab8803-ea22-5895-a1f3-0203ea9bde29',
  'author@example.com',
  'Migration CI Fixture',
  'editor',
  'active'
)
on conflict (id) do nothing;

insert into public.projects (id, slug, name, owner_user_id)
values (
  '363b0ec2-a645-5623-be11-f1faabdd1d39',
  'demo-story',
  'Demo Story (CI fixture)',
  '68ab8803-ea22-5895-a1f3-0203ea9bde29'
)
on conflict do nothing;
