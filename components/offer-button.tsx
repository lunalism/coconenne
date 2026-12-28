'use client';

import { Button } from '@mantine/core';
import { useOptionsLoading } from '@/components/diary-options';
import s from '@/app/site.module.css';

/**
 * A link to the product's page on another site. No referrer and no opener: the other site learns nothing about this visit.
 * While another colour is loading it is a disabled button, so the previous colour cannot be bought by mistake.
 */
export function OfferButton({ href, label, tab, primary = true }: { href: string; label: string; tab: string; primary?: boolean }) {
  const loading = useOptionsLoading(), variant = primary ? 'filled' : 'default';
  if (loading) return <Button size="md" className={s.offerButton} variant={variant} disabled aria-busy>{label}</Button>;
  return <Button size="md" className={s.offerButton} variant={variant} component="a" href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" data-offer>{label}<span aria-hidden>&nbsp;↗</span><span className={s.visuallyHidden}>{` (${tab})`}</span></Button>;
}
