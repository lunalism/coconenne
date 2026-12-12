-- Read-only, AFTER migration 9 only (it names the new table). Expected right after the migration:
-- rows 1, values_set 0, revision 0, audit_rows 0. After the owner saves in Studio, values_set is the number
-- of filled fields (0–10), revision counts saves that changed something, and audit_rows equals revision.
-- It returns counts only, never the values.
select
  (select count(*) from private.seller_settings) as rows,
  (select (business_name is not null)::int + (representative is not null)::int + (business_number is not null)::int
     + (address is not null)::int + (mail_order_number is not null)::int + (registration_authority is not null)::int
     + (support_phone is not null)::int + (support_email is not null)::int + (support_hours is not null)::int
     + (confirmation_timing is not null)::int
   from private.seller_settings where id) as values_set,
  (select revision from private.seller_settings where id) as revision,
  (select count(*) from public.audit_events where kind = 'seller_settings_updated') as audit_rows;
