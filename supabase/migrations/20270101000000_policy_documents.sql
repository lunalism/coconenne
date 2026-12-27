-- Migration 22: policies written, versioned and published in Studio.
--
-- Needs migrations 1–15, 17 and 18 only, so it can go live before the refund, closure and retention migrations
-- (16, 19–21): nothing here refers to them. Publishes nothing: until a version is published in Studio the site keeps
-- showing what it showed before.
--
-- * private.policy_documents: one row per version of one policy in one language. A visitor sees a row only after it is
--   published. Until then only operators can read it.
-- * draft → review → scheduled → published. An unfinished version can be archived; no row is ever deleted.
--   At most one unfinished version per policy and language. A published row never changes: a correction is a new version.
-- * No job runs a scheduled publication. A scheduled row counts as published from publish_at on, in every query, by the
--   database clock; its state is written down the next time Studio touches the policies.
-- * published is not yet in force: a version applies from effective_on (Seoul day). Between the two, the earlier version
--   stays in force and the new one is announced. A version can never take effect before the day it is published.
-- * public.order_policies: which versions were in force when an order was placed. This records what applied. It is not
--   an agreement (those are in consent_records), and orders placed before this migration get none.
-- * Contact details are printed from the saved seller details at view time. Who the seller is (name, representative,
--   numbers, address, privacy officer) is copied into the version when it is published, because such a change needs a new version.

create or replace function private.policy_tokens()
returns text[] language sql immutable set search_path = '' as $$
  select array['business.name', 'business.representative', 'business.number', 'business.mail_order', 'business.address',
    'support.phone', 'support.email', 'support.hours', 'privacy.officer', 'privacy.email', 'privacy.phone', 'policy.effective', 'policy.version']
$$;

create or replace function private.policy_text_ok(p_text jsonb, p_max integer)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(p_text) = 'string' and char_length(p_text #>> '{}') between 1 and p_max
    and p_text #>> '{}' !~ '[\x01-\x1f\x7f\u200b-\u200f\u2028-\u202e\u2060-\u2064\ufeff]', false)
$$;

create or replace function private.policy_texts_ok(p_list jsonb, p_count integer, p_max integer)
returns boolean language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(p_list) is distinct from 'array' then false
    else jsonb_array_length(p_list) between 1 and p_count
      and not exists (select 1 from jsonb_array_elements(p_list) t(item) where not private.policy_text_ok(t.item, p_max)) end
$$;

-- A paragraph, or an object of exactly one known shape.
create or replace function private.policy_block_ok(b jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  keys text[];
begin
  if jsonb_typeof(b) = 'string' then
    return private.policy_text_ok(b, 4000);
  elsif jsonb_typeof(b) is distinct from 'object' then
    return false;
  end if;
  select array_agg(k order by k) into keys from jsonb_object_keys(b) k;
  return case keys
    when array['list'] then private.policy_texts_ok(b -> 'list', 60, 2000)
    when array['steps'] then private.policy_texts_ok(b -> 'steps', 60, 2000)
    when array['heading'] then private.policy_text_ok(b -> 'heading', 160)
    when array['note'] then private.policy_text_ok(b -> 'note', 2000)
    when array['seller'] then b ->> 'seller' in ('identity', 'contact', 'privacy')
    when array['head', 'label', 'rows'] then private.policy_text_ok(b -> 'label', 160) and private.policy_texts_ok(b -> 'head', 8, 160)
      and jsonb_typeof(b -> 'rows') = 'array' and jsonb_array_length(b -> 'rows') between 1 and 60
      and not exists (select 1 from jsonb_array_elements(b -> 'rows') r(cells)
        where not private.policy_texts_ok(r.cells, 8, 2000) or jsonb_array_length(r.cells) <> jsonb_array_length(b -> 'head'))
    else false end;
end $$;

-- The whole text of one version. Pages print it as text, never as HTML; links are limited to safe addresses here too.
create or replace function private.policy_content_ok(c jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  clause jsonb;
begin
  if jsonb_typeof(c) is distinct from 'object' or pg_column_size(c) > 400000 or octet_length(c::text) > 400000
     or (select array_agg(k order by k) from jsonb_object_keys(c) k) is distinct from array['clauses', 'description', 'summary', 'title']
     or not private.policy_text_ok(c -> 'title', 120) or not private.policy_text_ok(c -> 'description', 400)
     or not private.policy_texts_ok(c -> 'summary', 12, 400)
     or jsonb_typeof(c -> 'clauses') is distinct from 'array' or jsonb_array_length(c -> 'clauses') not between 1 and 60 then
    return false;
  end if;
  for clause in select * from jsonb_array_elements(c -> 'clauses') loop
    if jsonb_typeof(clause) is distinct from 'object'
       or (select array_agg(k order by k) from jsonb_object_keys(clause) k) is distinct from array['body', 'id', 'title']
       or coalesce(clause ->> 'id', '') !~ '^[a-z][a-z0-9-]{0,39}$' or not private.policy_text_ok(clause -> 'title', 160)
       or jsonb_typeof(clause -> 'body') is distinct from 'array' or jsonb_array_length(clause -> 'body') not between 1 and 80
       or exists (select 1 from jsonb_array_elements(clause -> 'body') b(item) where not private.policy_block_ok(b.item)) then
      return false;
    end if;
  end loop;
  if (select count(*) <> count(distinct e.item ->> 'id') from jsonb_array_elements(c -> 'clauses') e(item)) then
    return false;
  end if;
  return not exists (select 1 from regexp_matches(c::text, '\]\(([^)]*)\)', 'g') m(hit)
      where m.hit[1] !~ '^(/([a-z0-9][a-z0-9/-]*)?(#[a-z0-9-]+)?|#[a-z0-9-]+|https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[A-Za-z0-9._~/?&=%#+-]*)?|mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+|tel:[0-9+-]+)$')
    and not exists (select 1 from regexp_matches(c::text, '\{\{([^}]*)\}\}', 'g') m(hit) where not m.hit[1] = any (private.policy_tokens()));
end $$;

create table private.policy_documents (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (slug in ('terms', 'privacy', 'refund', 'license')),
  locale text not null check (locale in ('ko', 'en', 'ja')),
  -- Given when the version is scheduled or published; a returned schedule gives it back.
  version integer check (version > 0),
  state text not null default 'draft' check (state in ('draft', 'review', 'scheduled', 'published', 'archived')),
  content jsonb not null check (private.policy_content_ok(content)),
  change_note text check (change_note is null or private.policy_text_ok(to_jsonb(change_note), 300)),
  -- none: a correction or the first version. advance: customers are told beforehand. reconsent: customers must agree again.
  notice text not null default 'none' check (notice in ('none', 'advance', 'reconsent')),
  effective_on date,
  publish_at timestamptz,
  published_at timestamptz,
  based_on uuid references private.policy_documents (id),
  -- For a translation: the Korean version its text was last checked against.
  source_id uuid references private.policy_documents (id),
  revision integer not null default 1,
  identity jsonb,
  created_at timestamptz not null default now(),
  created_by uuid,
  updated_at timestamptz not null default now(),
  updated_by uuid,
  published_by uuid,
  unique (slug, locale, version),
  check ((state in ('scheduled', 'published')) = (version is not null and publish_at is not null and effective_on is not null and identity is not null and change_note is not null)),
  check ((state = 'published') = (published_at is not null))
);
create unique index policy_documents_one_open on private.policy_documents (slug, locale) where state in ('draft', 'review', 'scheduled');
revoke all on private.policy_documents from public, anon, authenticated, service_role;

create or replace function private.policy_documents_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' or old.state in ('published', 'archived')
     or (old.state = 'scheduled' and old.publish_at <= now()
       and (new.state <> 'published' or to_jsonb(new) - '{state,published_at}'::text[] <> to_jsonb(old) - '{state,published_at}'::text[]))
     or new.id <> old.id or new.slug <> old.slug or new.locale <> old.locale or new.created_at <> old.created_at then
    raise exception using errcode = '42501', message = 'CN_IMMUTABLE';
  end if;
  return new;
end $$;
create trigger policy_documents_guard before update or delete on private.policy_documents
  for each row execute function private.policy_documents_guard();

create or replace function private.seoul_day(p_at timestamptz)
returns date language sql immutable set search_path = '' as $$ select (p_at at time zone 'Asia/Seoul')::date $$;

-- The version in force at an instant: published by then, and its day has come.
create or replace function private.policy_in_force(p_slug text, p_locale text, p_at timestamptz)
returns private.policy_documents language sql stable security definer set search_path = '' as $$
  select d.* from private.policy_documents d
  where d.slug = p_slug and d.locale = p_locale and d.state in ('scheduled', 'published') and d.publish_at <= p_at
    and d.effective_on <= private.seoul_day(p_at)
  order by d.version desc limit 1
$$;

create or replace function private.policy_public(d private.policy_documents)
returns jsonb language sql stable set search_path = '' as $$
  select case when d.id is null then null else jsonb_build_object('version', d.version, 'effective_on', d.effective_on, 'published_at', d.publish_at,
    'notice', d.notice, 'change_note', d.change_note, 'identity', d.identity, 'content', d.content) end
$$;

-- One policy for visitors: what applies now, what has been announced, and the list of versions. p_version picks an older one.
create or replace function public.policy_page(p_slug text, p_locale text, p_version integer default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  current private.policy_documents := private.policy_in_force(p_slug, p_locale, now());
  upcoming private.policy_documents;
  chosen private.policy_documents;
begin
  select * into upcoming from private.policy_documents d where d.slug = p_slug and d.locale = p_locale and d.state in ('scheduled', 'published')
    and d.publish_at <= now() and d.version > coalesce(current.version, 0) order by d.version limit 1;
  if p_version is not null then
    select * into chosen from private.policy_documents d where d.slug = p_slug and d.locale = p_locale and d.version = p_version
      and d.state in ('scheduled', 'published') and d.publish_at <= now();
  end if;
  return jsonb_build_object('current', private.policy_public(current), 'upcoming', private.policy_public(upcoming), 'chosen', private.policy_public(chosen),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('version', d.version, 'effective_on', d.effective_on, 'change_note', d.change_note) order by d.version desc)
      from private.policy_documents d where d.slug = p_slug and d.locale = p_locale and d.state in ('scheduled', 'published') and d.publish_at <= now()), '[]'::jsonb));
end $$;

-- Which policies can be read, for links.
create or replace function public.policy_index()
returns table (slug text, locale text, title text, version integer, effective_on date)
language sql stable security definer set search_path = '' as $$
  select distinct on (d.slug, d.locale) d.slug, d.locale, d.content ->> 'title', d.version, d.effective_on
  from private.policy_documents d where d.state in ('scheduled', 'published') and d.publish_at <= now()
  order by d.slug, d.locale, (d.effective_on <= private.seoul_day(now())) desc,
    case when d.effective_on <= private.seoul_day(now()) then -d.version else d.version end
$$;

-- ---------------------------------------------------------------------------
-- Studio
-- ---------------------------------------------------------------------------

create or replace function private.policy_promote()
returns void language sql volatile security definer set search_path = '' as $$
  update private.policy_documents set state = 'published', published_at = publish_at where state = 'scheduled' and publish_at <= now()
$$;

create or replace function private.policy_row(d private.policy_documents)
returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(d) - '{content,created_by,updated_by,published_by}'::text[] || jsonb_build_object('title', d.content ->> 'title',
    'clauses', jsonb_array_length(d.content -> 'clauses'),
    'created_name', (select p.display_name from public.profiles p where p.id = d.created_by),
    'updated_name', (select p.display_name from public.profiles p where p.id = d.updated_by),
    'in_force', d.id is not distinct from (private.policy_in_force(d.slug, d.locale, now())).id)
$$;

create or replace function public.studio_policies()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  perform private.require_admin();
  perform private.policy_promote();
  return coalesce((select jsonb_agg(private.policy_row(d) order by d.slug, d.locale, d.created_at desc) from private.policy_documents d), '[]'::jsonb);
end $$;

create or replace function public.studio_policy(p_id uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  d private.policy_documents;
begin
  perform private.require_admin();
  perform private.policy_promote();
  select * into d from private.policy_documents where id = p_id;
  if not found then
    perform private.fail('CN_POLICY_NOT_FOUND');
  end if;
  return private.policy_row(d) || jsonb_build_object('content', d.content);
end $$;

-- A new draft: a copy of an earlier version (p_from), or the given text (the texts the site was built with, or a blank page).
create or replace function public.studio_policy_start(p_slug text, p_locale text, p_from uuid, p_content jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  origin private.policy_documents;
  created uuid;
begin
  perform private.policy_promote();
  if p_from is not null then
    select * into origin from private.policy_documents where id = p_from and slug = p_slug and locale = p_locale;
    if not found then
      perform private.fail('CN_POLICY_NOT_FOUND');
    end if;
    p_content := origin.content;
  end if;
  if p_slug is null or p_slug not in ('terms', 'privacy', 'refund', 'license') or p_locale is null or p_locale not in ('ko', 'en', 'ja')
     or not private.policy_content_ok(p_content) then
    perform private.fail('CN_POLICY_INVALID');
  end if;
  insert into private.policy_documents (slug, locale, content, based_on, source_id, created_by, updated_by)
    values (p_slug, p_locale, p_content, p_from, origin.source_id, uid, uid)
    on conflict do nothing returning id into created;
  if created is null then
    perform private.fail('CN_POLICY_OPEN');
  end if;
  insert into public.audit_events (actor, kind, detail) values (uid, 'policy_started', jsonb_build_object('policy', p_slug, 'locale', p_locale, 'document', created, 'from', p_from));
  return created;
end $$;

create or replace function private.policy_open_row(p_id uuid, p_revision integer, p_states text[])
returns private.policy_documents language plpgsql security definer set search_path = '' as $$
declare
  d private.policy_documents;
begin
  perform private.policy_promote();
  select * into d from private.policy_documents where id = p_id for update;
  if not found then
    perform private.fail('CN_POLICY_NOT_FOUND');
  end if;
  if not d.state = any (p_states) then
    perform private.fail('CN_POLICY_STATE');
  end if;
  if p_revision is distinct from d.revision then
    perform private.fail('CN_POLICY_STALE');
  end if;
  return d;
end $$;

-- Autosave and manual save. Refused when another window saved first; nothing a visitor sees changes.
create or replace function public.studio_policy_save(p_id uuid, p_revision integer, p_content jsonb, p_change_note text, p_notice text, p_effective_on date, p_source uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  d private.policy_documents := private.policy_open_row(p_id, p_revision, array['draft', 'review']);
  note text := nullif(btrim(coalesce(p_change_note, '')), '');
begin
  if not private.policy_content_ok(p_content) or p_notice is null or p_notice not in ('none', 'advance', 'reconsent')
     or (note is not null and not private.policy_text_ok(to_jsonb(note), 300))
     or (p_source is not null and not exists (select 1 from private.policy_documents k where k.id = p_source and k.slug = d.slug and k.locale = 'ko' and d.locale <> 'ko')) then
    perform private.fail('CN_POLICY_INVALID');
  end if;
  update private.policy_documents set content = p_content, change_note = note, notice = p_notice, effective_on = p_effective_on, source_id = p_source,
    revision = revision + 1, updated_at = now(), updated_by = uid where id = d.id returning * into d;
  return jsonb_build_object('revision', d.revision, 'updated_at', d.updated_at);
end $$;

-- review: hand over for checking. draft: back to writing (also cancels a schedule). archive: put an unfinished version away.
create or replace function public.studio_policy_move(p_id uuid, p_revision integer, p_to text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  d private.policy_documents := private.policy_open_row(p_id, p_revision, array['draft', 'review', 'scheduled']);
begin
  if p_to is null or p_to not in ('review', 'draft', 'archived') or p_to = d.state or (p_to = 'review' and d.state <> 'draft') then
    perform private.fail('CN_POLICY_STATE');
  end if;
  update private.policy_documents set state = p_to, version = null, publish_at = null, identity = null, published_by = null,
    revision = revision + 1, updated_at = now(), updated_by = uid where id = d.id;
  insert into public.audit_events (actor, kind, detail) values (uid, case when d.state = 'scheduled' then 'policy_schedule_cancelled' else 'policy_moved' end,
    jsonb_build_object('policy', d.slug, 'locale', d.locale, 'document', d.id, 'from', d.state, 'to', p_to));
  return p_to;
end $$;

-- p_publish_at null: now. The version becomes unchangeable at that instant. An amendment customers must be told about
-- needs 7 days between publication and effect, one they must agree to again 30 (the first version is exempt).
create or replace function public.studio_policy_publish(p_id uuid, p_revision integer, p_publish_at timestamptz, p_confirmed boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
  d private.policy_documents := private.policy_open_row(p_id, p_revision, array['draft', 'review']);
  at_time timestamptz := coalesce(p_publish_at, now());
  last_version integer;
  last_effective date;
  s private.seller_settings;
begin
  if p_confirmed is not true then
    perform private.fail('CN_POLICY_CONFIRM_REQUIRED');
  end if;
  if p_publish_at is not null and (p_publish_at <= now() or p_publish_at > now() + interval '1 year') then
    perform private.fail('CN_POLICY_TIME_INVALID');
  end if;
  if d.content::text ~* '확인 중|to be confirmed' then
    perform private.fail('CN_POLICY_UNSETTLED');
  end if;
  if d.change_note is null then
    perform private.fail('CN_POLICY_NOTE_REQUIRED');
  end if;
  perform pg_advisory_xact_lock(hashtextextended('policy:' || d.slug || ':' || d.locale, 0));
  select max(version), max(effective_on) into last_version, last_effective from private.policy_documents
    where slug = d.slug and locale = d.locale and version is not null;
  if d.effective_on is null or d.effective_on < private.seoul_day(at_time) or d.effective_on < last_effective
     or (last_version is not null and d.effective_on < private.seoul_day(at_time) + case d.notice when 'advance' then 7 when 'reconsent' then 30 else 0 end) then
    perform private.fail('CN_POLICY_EFFECTIVE_INVALID');
  end if;
  select * into s from private.seller_settings where id;
  update private.policy_documents set state = case when p_publish_at is null then 'published' else 'scheduled' end,
    version = coalesce(last_version, 0) + 1, publish_at = at_time, published_at = case when p_publish_at is null then at_time end, published_by = uid,
    identity = jsonb_build_object('seller_revision', coalesce(s.revision, 0), 'values', (select jsonb_object_agg(k, to_jsonb(s) -> k)
      from unnest(array['business_name', 'representative', 'business_number', 'address', 'mail_order_number', 'registration_authority',
        'business_name_en', 'representative_en', 'address_en', 'privacy_officer']) k)),
    revision = revision + 1, updated_at = now(), updated_by = uid
    where id = d.id returning * into d;
  insert into public.audit_events (actor, kind, detail) values (uid, case when p_publish_at is null then 'policy_published' else 'policy_scheduled' end,
    jsonb_build_object('policy', d.slug, 'locale', d.locale, 'document', d.id, 'version', d.version, 'effective_on', d.effective_on, 'publish_at', d.publish_at));
  return jsonb_build_object('state', d.state, 'version', d.version, 'publish_at', d.publish_at, 'effective_on', d.effective_on);
end $$;

-- ---------------------------------------------------------------------------
-- What applied to an order
-- ---------------------------------------------------------------------------

create table public.order_policies (
  order_id uuid not null references public.orders (id),
  slug text not null,
  locale text not null,
  version integer not null,
  document_id uuid not null references private.policy_documents (id),
  -- private.seller_settings.revision when the order was placed (0: nothing saved yet).
  seller_revision integer not null,
  recorded_at timestamptz not null default now(),
  primary key (order_id, slug)
);
create trigger order_policies_immutable before update or delete on public.order_policies for each row execute function private.forbid_change();
alter table public.order_policies enable row level security;
revoke all on public.order_policies from public, anon, authenticated, service_role;
grant select (order_id, slug, locale, version, recorded_at) on public.order_policies to authenticated;
create policy order_policies_read on public.order_policies for select to authenticated
  using ((select public.is_admin()) or exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select auth.uid())));

-- The page language comes from the order function (set_config 'coconenne.locale'); without one the order page is Korean.
create or replace function private.order_policies_record()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  lang text := coalesce(nullif(current_setting('coconenne.locale', true), ''), 'ko');
begin
  insert into public.order_policies (order_id, slug, locale, version, document_id, seller_revision)
    select new.id, d.slug, d.locale, d.version, d.id, coalesce((select s.revision from private.seller_settings s where s.id), 0)
    from unnest(array['terms', 'privacy', 'refund', 'license']) k(slug) cross join lateral private.policy_in_force(k.slug, lang, now()) d
    where d.id is not null;
  return null;
end $$;
create trigger orders_policies after insert on public.orders for each row execute function private.order_policies_record();

-- The seller details as they were at a saved revision; null when that far back was not recorded.
create or replace function private.seller_at(p_revision integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  s private.seller_settings;
  shown jsonb;
  h record;
  expected integer;
begin
  select * into s from private.seller_settings where id;
  if not found or p_revision is null or p_revision > s.revision then
    return null;
  end if;
  shown := private.seller_values(s);
  expected := s.revision;
  for h in select * from private.seller_history where revision > p_revision order by revision desc loop
    if h.revision <> expected then
      return null;
    end if;
    shown := shown || h.before;
    expected := expected - 1;
  end loop;
  return case when expected = p_revision then shown end;
end $$;

create or replace function public.studio_order_policies(p_order uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'policies', coalesce((select jsonb_agg(jsonb_build_object('slug', p.slug, 'locale', p.locale, 'version', p.version, 'title', d.content ->> 'title',
        'effective_on', d.effective_on, 'document_id', p.document_id, 'recorded_at', p.recorded_at) order by p.slug)
      from public.order_policies p join private.policy_documents d on d.id = p.document_id where p.order_id = p_order), '[]'::jsonb),
    'seller', (select private.seller_at(p.seller_revision) from public.order_policies p where p.order_id = p_order limit 1));
end $$;

-- ---------------------------------------------------------------------------
-- What visitors see where a detail is not entered yet
-- ---------------------------------------------------------------------------

-- Listed: the empty field is shown as "(준비중)". Not listed: the line is left out. Never counts as entered.
alter table private.seller_settings add column pending_shown text[] not null default array['support_phone', 'support_email', 'support_hours']
  check (pending_shown <@ array['support_phone', 'support_email', 'support_hours', 'closed_days', 'privacy_phone', 'privacy_email', 'card_payment']);

create or replace function public.seller_public()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('values', private.seller_values(s), 'pending', to_jsonb(coalesce(s.pending_shown, array['support_phone', 'support_email', 'support_hours'])), 'revision', coalesce(s.revision, 0))
  from (select 1) one left join private.seller_settings s on s.id
$$;

create or replace function public.studio_pending_save(p_keys text[])
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := private.require_admin();
begin
  if p_keys is null or not p_keys <@ array['support_phone', 'support_email', 'support_hours', 'closed_days', 'privacy_phone', 'privacy_email', 'card_payment'] then
    perform private.fail('CN_SELLER_FIELDS');
  end if;
  insert into private.seller_settings (id) values (true) on conflict do nothing;
  update private.seller_settings set pending_shown = (select coalesce(array_agg(distinct k order by k), '{}') from unnest(p_keys) k) where id;
  insert into public.audit_events (actor, kind, detail) values (uid, 'pending_display_updated', jsonb_build_object('fields', to_jsonb(p_keys)));
  return true;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.policy_page(text, text, integer), public.policy_index(), public.seller_public(), public.studio_policies(), public.studio_policy(uuid),
  public.studio_policy_start(text, text, uuid, jsonb), public.studio_policy_save(uuid, integer, jsonb, text, text, date, uuid), public.studio_policy_move(uuid, integer, text),
  public.studio_policy_publish(uuid, integer, timestamptz, boolean), public.studio_order_policies(uuid), public.studio_pending_save(text[])
  from public, anon, authenticated, service_role;
grant execute on function public.policy_page(text, text, integer), public.policy_index(), public.seller_public() to anon, authenticated;
grant execute on function public.studio_policies(), public.studio_policy(uuid), public.studio_policy_start(text, text, uuid, jsonb),
  public.studio_policy_save(uuid, integer, jsonb, text, text, date, uuid), public.studio_policy_move(uuid, integer, text),
  public.studio_policy_publish(uuid, integer, timestamptz, boolean), public.studio_order_policies(uuid), public.studio_pending_save(text[]) to authenticated;
