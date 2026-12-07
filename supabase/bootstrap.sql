\set ON_ERROR_STOP on
-- Run once on a Supabase database with Auth and Storage already installed.
-- Run as the database owner and use a direct or session-pooler connection.
-- Grant milestone_backend to your dedicated server login after creating it.
begin;
\ir install_core.sql
\ir schemas/11_storage.sql
commit;
