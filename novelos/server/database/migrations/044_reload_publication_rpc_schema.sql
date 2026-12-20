-- Ensure PostgREST sees publication RPCs introduced by migration 043 immediately.
-- Safe to run repeatedly; the notification only asks PostgREST to refresh its schema cache.
notify pgrst, 'reload schema';
