-- NULL means the author has not answered the one-time invitation.
-- FALSE records a decline; TRUE enables the Vietnamese conversation skill.
alter table public.app_users
  add column if not exists vietnamese_author_conversation_enabled boolean;
