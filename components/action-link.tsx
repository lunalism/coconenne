'use client';

import Link from 'next/link';
import { Button } from '@mantine/core';

export function ActionLink({ href, children, light = false }: { href: string; children: React.ReactNode; light?: boolean }) {
  return <Button component={Link} href={href} variant={light ? 'default' : 'filled'}>{children}</Button>;
}
