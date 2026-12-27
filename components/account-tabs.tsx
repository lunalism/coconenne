import Link from 'next/link';
import s from '@/app/site.module.css';

const tabs = [
  { key: 'library', href: '/library', label: '구매한 상품·주문' },
  { key: 'refunds', href: '/account/refunds', label: '환불 내역' },
  { key: 'account', href: '/account', label: '계정 설정' },
] as const;

/** The signed-in customer's pages. */
export function AccountTabs({ now }: { now: (typeof tabs)[number]['key'] }) {
  return <nav className={`${s.tabs} ${s.accountTabs}`} aria-label="내 계정">{tabs.map((tab) =>
    <Link key={tab.key} href={tab.href} aria-current={tab.key === now ? 'page' : undefined}>{tab.label}</Link>)}</nav>;
}
