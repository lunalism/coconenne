'use client';

import Link from 'next/link';
import { Button } from '@mantine/core';

export function ActionLink({ href, children, light = false, size }: { href: string; children: React.ReactNode; light?: boolean; size?: 'xs' }) {
  return <Button component={Link} href={href} size={size} variant={light ? 'default' : 'filled'}>{children}</Button>;
}
