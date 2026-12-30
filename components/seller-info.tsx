import { businessCheckHref, hasAnySeller, internationalPhone, mailtoHref, pendingText, sellerFields, sellerFor, telHref, type SellerKey, type SellerValues } from '@/lib/commerce/seller';
import type { AiContact } from '@/lib/commerce/ai-support';
import s from '@/app/site.module.css';

// Presentational only (no data access): used by the public pages with saved values and by the Studio
// preview with the operator's unsaved draft. Text is rendered as React text (escaped); the only links
// are mailto:/tel: built from validated values.

const identity: SellerKey[] = ['business_name', 'representative', 'business_number', 'mail_order_number', 'registration_authority', 'address'];

// The seller's legal identification exists in Korean; English and Japanese pages use their own labels and the English values saved in Studio.
const english: Partial<Record<SellerKey, string>> = {
  business_name: 'Business name', representative: 'Representative', business_number: 'Business registration no.', mail_order_number: 'Mail-order business report no.',
  registration_authority: 'Reported to', address: 'Address', support_phone: 'General inquiries', support_email: 'Email', support_hours: 'Support hours', closed_days: 'Closed',
};
const japanese: Partial<Record<SellerKey, string>> = {
  business_name: '商号', representative: '代表者', business_number: '事業者登録番号（韓国）', mail_order_number: '通信販売業申告番号（韓国）',
  registration_authority: '申告先', address: '所在地', support_phone: '代表電話', support_email: 'メール', support_hours: '受付時間', closed_days: '休業日',
};
export const hostingLabel = (locale: string) => (locale === 'en' ? 'Hosting provider' : locale === 'ja' ? 'ホスティング提供会社' : '호스팅 서비스 제공자');
const labelIn = (locale: string, key: SellerKey) => (locale === 'en' && english[key]) || (locale === 'ja' && japanese[key]) || sellerFields[key].publicLabel;

function Value({ field, values, locale = 'ko' }: { field: SellerKey; values: SellerValues; locale?: string }) {
  const value = values[field];
  if (field === 'support_email') {
    const href = mailtoHref(value);
    return href ? <a href={href}>{value}</a> : <>{value}</>;
  }
  if (field === 'support_phone') {
    const href = telHref(value);
    return href ? <a href={href}>{locale !== 'ko' ? internationalPhone(value!) : value}</a> : <>{value}</>;
  }
  return <>{value}</>;
}

/**
 * The telephone assistant, with what a caller has to know before calling: that an AI answers, that calls are recorded, and the way by
 * email. The number is written as it is dialled in Korea. Null while it is switched off in Studio: nothing at all.
 */
export function AiFooterLines({ contact }: { contact: AiContact | null | undefined }) {
  const href = telHref(contact?.phone ?? null);
  return contact && href ? <div data-ai-contact><p><span>{`${contact.label} `}<a href={href}>{contact.phone}</a></span>{contact.hours && <span>{contact.hours}</span>}</p><p data-ai-notice>{contact.notice}</p></div> : null;
}

/**
 * Footer block: seller identification and support contacts that are set, one line each group. Nothing
 * set yet → an honest “판매자 정보 (준비중)”. An unset field is absent, or says “(준비중)” where the owner chose that (never a
 * placeholder value).
 */
export function SellerFooterLines({ values: saved, pending = [], locale = 'ko', hosting = null, ai = null }: { values: SellerValues; pending?: readonly string[]; locale?: string; ai?: AiContact | null;
  /** The company that runs the servers (lib/site/settings-server.ts; shown as the E-commerce Act's decree art. 11-4 asks). */ hosting?: string | null }) {
  const values = sellerFor(locale, saved);
  const hosted = hosting && <p><span>{`${hostingLabel(locale)} ${hosting}`}</span></p>;
  if (!hasAnySeller(values)) return <div className={s.sellerFooter}><p data-seller="empty">{`${locale === 'en' ? 'Business details' : locale === 'ja' ? '事業者情報' : '판매자 정보'} ${pendingText(locale)}`}</p>{hosted}</div>;
  // One text node per label and value (template strings), so the server HTML reads exactly as shown.
  const registered = values.mail_order_number
    ? `${labelIn(locale, 'mail_order_number')} ${values.mail_order_number}${values.registration_authority ? ` (${values.registration_authority})` : ''}`
    : values.registration_authority ? `${labelIn(locale, 'registration_authority')} ${values.registration_authority}` : null;
  const check = businessCheckHref(saved);
  const first = (['business_name', 'representative', 'business_number'] as const).filter((key) => values[key])
    .map((key) => <span key={key}>{`${labelIn(locale, key)} ${values[key]}`}</span>);
  const contact = (['support_phone', 'support_email', 'support_hours', 'closed_days'] as const).filter((key) => values[key] || pending.includes(key))
    .map((key) => <span key={key} data-pending={values[key] ? undefined : key}>{!values[key] || key === 'support_hours' || key === 'closed_days' ? `${labelIn(locale, key)} ${values[key] ?? pendingText(locale)}`
      : <>{`${labelIn(locale, key)} `}<Value field={key} values={values} locale={locale} /></>}</span>);
  return <address className={s.sellerFooter} data-seller="set">
    {first.length > 0 && <p>{first}</p>}
    {registered && <p><span>{registered}</span>{check && <span><a href={check} target="_blank" rel="noopener noreferrer" data-business-check>{locale === 'en' ? 'Check this business (Korea FTC)' : locale === 'ja' ? '事業者情報の確認（韓国公正取引委員会）' : '사업자정보 확인'}</a></span>}</p>}
    {values.address && <p><span>{`${labelIn(locale, 'address')} ${values.address}`}</span></p>}
    {contact.length > 0 && <p>{contact}</p>}
    <AiFooterLines contact={ai} />
    {hosted}
  </address>;
}

/**
 * Customer support on purchase and order pages: contact routes (only those set), support hours, and the
 * operator's payment-confirmation note when one is saved. Returns null when no contact is set, so the
 * caller can fall back to its existing wording.
 */
export function SupportContact({ values: saved, confirmation = false, title = '문의' }: { values: SellerValues; confirmation?: boolean; title?: string }) {
  const values = sellerFor('ko', saved);
  const rows = (['support_email', 'support_phone', 'support_hours', 'closed_days'] as const).filter((key) => values[key]);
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
