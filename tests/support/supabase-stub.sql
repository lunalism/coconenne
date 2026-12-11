-- TEST ONLY. Minimal stand-in for the parts of a Supabase project that the
-- migrations depend on, so they can run in PGlite without credentials.
-- auth.uid()/auth.jwt() follow Supabase's definitions (request.jwt.claims).
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb not null default '{}'::jsonb
);
-- Supabase deletes the row on sign-out; access tokens stay signed until exp.
create table auth.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  not_after timestamptz
);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema storage to service_role;

-- Mirrors the owner's project settings: automatic table grants DISABLED (no
-- default privileges for anon/authenticated/service_role on new public
-- objects) and automatic RLS ENABLED (an event trigger turns RLS on for every
-- new public table). The migrations must grant everything they rely on.
create function public.stub_auto_rls() returns event_trigger language plpgsql as $$
declare
  item record;
begin
  for item in select * from pg_event_trigger_ddl_commands() where command_tag = 'CREATE TABLE' and schema_name = 'public' loop
    execute format('alter table %s enable row level security', item.object_identity);
  end loop;
end $$;
create event trigger stub_auto_rls on ddl_command_end when tag in ('CREATE TABLE') execute function public.stub_auto_rls();
