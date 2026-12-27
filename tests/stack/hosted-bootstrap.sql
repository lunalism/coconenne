-- TEST ONLY. Roles, schemas and grants that a hosted Supabase project has before any application migration runs.
-- Run once by the cluster's superuser (supabase_admin) in a new, empty database that is owned by "postgres".
-- As on the hosted platform, "postgres" is NOT a superuser and does not own the auth schema: the application's
-- migrations run as this role, so a missing grant shows up here. The Auth server creates every auth object itself.
-- Written from Supabase's public init scripts; the hosted platform can differ in detail.
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role authenticator login noinherit password 'stack';
grant anon, authenticated, service_role to authenticator;
grant anon, authenticated, service_role to postgres;
create role supabase_auth_admin login noinherit createrole password 'stack';
create role supabase_storage_admin login noinherit createrole password 'stack';

create schema extensions authorization postgres;
grant usage on schema extensions to anon, authenticated, service_role;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

create schema auth authorization supabase_auth_admin;
grant usage on schema auth to anon, authenticated, service_role;
grant all on schema auth to postgres;
alter role supabase_auth_admin set search_path = auth;
alter default privileges for role supabase_auth_admin in schema auth grant all on tables to postgres;
alter default privileges for role supabase_auth_admin in schema auth grant all on sequences to postgres;
alter default privileges for role supabase_auth_admin in schema auth grant all on routines to postgres;

-- Storage is a stub: the two tables the migrations and checks name, no Storage server.
create schema storage authorization supabase_storage_admin;
grant usage on schema storage to anon, authenticated, service_role;
grant all on schema storage to postgres;
create table storage.buckets (id text primary key, name text not null unique, owner uuid, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[], created_at timestamptz default now(), updated_at timestamptz default now());
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text,
  owner uuid, metadata jsonb, created_at timestamptz default now(), updated_at timestamptz default now());
alter table storage.buckets owner to supabase_storage_admin;
alter table storage.objects owner to supabase_storage_admin;
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant all on storage.buckets, storage.objects to postgres, service_role;

grant usage on schema public to anon, authenticated, service_role;
-- The project's settings (see tests/support/supabase-stub.sql): no automatic table grants, automatic RLS on.
create function extensions.stack_auto_rls() returns event_trigger language plpgsql as $$
declare
  item record;
begin
  for item in select * from pg_event_trigger_ddl_commands() where command_tag = 'CREATE TABLE' and schema_name = 'public' loop
    execute format('alter table %s enable row level security', item.object_identity);
  end loop;
end $$;
create event trigger stack_auto_rls on ddl_command_end when tag in ('CREATE TABLE') execute function extensions.stack_auto_rls();
