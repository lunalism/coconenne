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
  created_at timestamptz default now(),
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  -- Set by a soft delete (admin API, should_soft_delete), which also clears email, metadata, identities and sessions.
  deleted_at timestamptz
);
-- Same enum types and MFA columns as Supabase Auth's migrations
-- (20221003041349_add_mfa_schema, 20221003041400_add_aal_and_factor_id_to_sessions,
-- 20260824000000_add_recovery_codes_factor_type).
create type auth.aal_level as enum ('aal1', 'aal2', 'aal3');
create type auth.factor_type as enum ('totp', 'webauthn', 'phone', 'recovery_code');
create type auth.factor_status as enum ('unverified', 'verified');
-- Supabase deletes the row on sign-out; access tokens stay signed until exp.
-- On a successful MFA verification it sets aal = 'aal2' and factor_id on the session.
create table auth.sessions (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz default now(),
  not_after timestamptz,
  factor_id uuid,
  aal auth.aal_level
);
create table auth.mfa_factors (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  friendly_name text,
  factor_type auth.factor_type not null,
  status auth.factor_status not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  secret text
);
-- One row per sign-in method of a session; verifying a code again moves updated_at.
create table auth.mfa_amr_claims (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references auth.sessions (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  authentication_method text not null,
  unique (session_id, authentication_method)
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
