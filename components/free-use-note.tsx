import type { Locale } from '@/lib/i18n/config';
import s from '@/app/site.module.css';

const text: Partial<Record<Locale, string>> = {
  ko: '개인 학습과 비영리 교육을 위해 자유롭게 인쇄하고 수업에 필요한 만큼 무료로 나누어 사용할 수 있습니다.',
  en: 'You can freely print this workbook for personal study and non-profit education, and hand out as many copies as your class needs at no charge.',
};

/** What a free workbook may be used for, beside its download button (license, clause “free”). Japanese follows once its license page exists. */
export const FreeUseNote = ({ locale }: { locale: Locale }) => (text[locale] ? <p className={s.meta} data-free-use>{text[locale]}</p> : null);
