'use client';

import Link from 'next/link';
import { Button } from '@mantine/core';
import { useOptionsLoading } from '@/components/diary-options';

/**
 * “구매하기” on a diary page (DEC-075): a plain link to the checkout page of exactly this SKU. Opening it creates no
 * order; the order exists only after the final submission on the checkout page. While another colour is loading it
 * is a disabled button, so the previous SKU's checkout cannot be opened by mistake.
 */
export function BuyButton({ href, label }: { href: string; label: string }) {
  const loading = useOptionsLoading();
  if (loading) return <Button size="md" disabled aria-busy>{label}</Button>;
  return <Button size="md" component={Link} href={href} data-buy>{label}</Button>;
}
