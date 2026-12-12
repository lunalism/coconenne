import { hasAnySeller, mailtoHref, sellerFields, telHref, type SellerKey, type SellerValues } from '@/lib/commerce/seller';
import s from '@/app/site.module.css';

// Presentational only (no data access): used by the public pages with saved values and by the Studio
// preview with the operator's unsaved draft. Text is rendered as React text (escaped); the only links
// are mailto:/tel: built from validated values.

const identity: SellerKey[] = ['business_name', 'representative', 'business_number', 'mail_order_number', 'registration_authority', 'address'];

function Value({ field, values }: { field: SellerKey; values: SellerValues }) {
  const value = values[field];
  if (field === 'support_email') {
    const href = mailtoHref(value);
    return href ? <a href={href}>{value}</a> : <>{value}</>;
  }
  if (field === 'support_phone') {
    const href = telHref(value);
    return href ? <a href={href}>{value}</a> : <>{value}</>;
  }
  return <>{value}</>;
}

/**
 * Footer block: seller identification and support contacts that are set, one line each group. Nothing
 * set yet → an honest “판매자 정보 준비 중”. Unset fields are simply absent (never a placeholder value).
 */
export function SellerFooterLines({ values }: { values: SellerValues }) {
  if (!hasAnySeller(values)) return <p className={s.sellerFooter} data-seller="empty">판매자 정보 준비 중</p>;
  // One text node per label and value (template strings), so the server HTML reads exactly as shown.
  const registered = values.mail_order_number
    ? `${sellerFields.mail_order_number.publicLabel} ${values.mail_order_number}${values.registration_authority ? ` (${values.registration_authority})` : ''}`
    : values.registration_authority ? `${sellerFields.registration_authority.publicLabel} ${values.registration_authority}` : null;
  const first = (['business_name', 'representative', 'business_number'] as const).filter((key) => values[key])
    .map((key) => <span key={key}>{`${sellerFields[key].publicLabel} ${values[key]}`}</span>);
  const contact = (['support_phone', 'support_email'] as const).filter((key) => values[key])
    .map((key) => <span key={key}>{`${sellerFields[key].publicLabel} `}<Value field={key} values={values} /></span>);
  return <address className={s.sellerFooter} data-seller="set">
    {first.length > 0 && <p>{first}</p>}
    {registered && <p><span>{registered}</span></p>}
    {values.address && <p><span>{`${sellerFields.address.publicLabel} ${values.address}`}</span></p>}
    {(contact.length > 0 || values.support_hours) && <p>{contact}{values.support_hours && <span>{`${sellerFields.support_hours.publicLabel} ${values.support_hours}`}</span>}</p>}
  </address>;
}

/**
 * Customer support on purchase and order pages: contact routes (only those set), support hours, and the
 * operator's payment-confirmation note when one is saved. Returns null when no contact is set, so the
 * caller can fall back to its existing wording.
 */
export function SupportContact({ values, confirmation = false, title = '문의' }: { values: SellerValues; confirmation?: boolean; title?: string }) {
  const rows = (['support_email', 'support_phone', 'support_hours'] as const).filter((key) => values[key]);
  const timing = confirmation && values.confirmation_timing;
  if (rows.length === 0 && !timing) return null;
  return <dl className={s.summary} aria-label={title}>
    {timing && <div><dt>{sellerFields.confirmation_timing.publicLabel}</dt><dd>{values.confirmation_timing}</dd></div>}
    {rows.map((key) => <div key={key}><dt>{sellerFields[key].publicLabel}</dt><dd><Value field={key} values={values} /></dd></div>)}
  </dl>;
}

/** Full seller identification as a list (Studio preview and the purchase card's 판매자 정보). */
export function SellerDetails({ values, missing = false }: { values: SellerValues; missing?: boolean }) {
  const keys = identity.filter((key) => values[key] || missing);
  if (keys.length === 0) return null;
  return <dl className={s.summary}>
    {keys.map((key) => <div key={key}><dt>{sellerFields[key].publicLabel}</dt>
      <dd>{values[key] ? <Value field={key} values={values} /> : <span className={s.missingValue}>미입력</span>}</dd></div>)}
  </dl>;
}
