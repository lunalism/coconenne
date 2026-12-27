-- Read-only. Accounts, orders and delivery after a release: counts and yes/no only, no names, emails or ids.
-- Change the order number in the first line to look at another order. Writes nothing.
-- Expected for the owner's test order (no real bank transfer): order_rows 1, order_attempts 2, order_receipts 2,
-- order_google_identities 1, accounts_with_that_email 1; accounts_without_profile, duplicate_emails and
-- paid_versions_without_file 0; paid_bucket_public false.
with chosen as (select * from public.orders where order_number = 'CN-261213-2F06ACE7')
select
  (select count(*) from chosen) as order_rows,
  (select status from chosen) as order_status,
  (select title_snapshot from chosen) as order_title,
  (select price_krw from chosen) as order_price,
  (select count(*) from public.download_attempts a join chosen c on c.id = a.order_id) as order_attempts,
  (select count(*) from public.download_attempts a join chosen c on c.id = a.order_id where a.state = 'receipt_verified') as order_receipts,
  (select count(*) from public.asset_versions v join chosen c on c.asset_version_id = v.id
    join storage.objects o on o.bucket_id = v.storage_bucket and o.name = v.object_path) as order_file_present,
  (select count(*) from auth.identities i join chosen c on c.user_id = i.user_id where i.provider = 'google') as order_google_identities,
  (select count(*) from auth.users u where lower(u.email) = (select lower(x.email) from auth.users x join chosen c on c.user_id = x.id)) as accounts_with_that_email,
  (select count(*) from auth.users) as accounts,
  (select count(*) from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id)) as accounts_without_profile,
  (select count(*) from (select 1 from auth.users where email is not null group by lower(email) having count(*) > 1) d) as duplicate_emails,
  (select count(*) from public.admin_grants where revoked_at is null) as operators,
  (select count(*) from public.orders) as orders,
  (select count(*) from public.orders where status = 'paid') as paid_orders,
  (select count(*) from public.products where status = 'published') as published_products,
  (select count(*) from public.asset_versions v where not exists (
    select 1 from storage.objects o where o.bucket_id = v.storage_bucket and o.name = v.object_path)) as paid_versions_without_file,
  (select public from storage.buckets where id = 'paid-workbooks') as paid_bucket_public;
