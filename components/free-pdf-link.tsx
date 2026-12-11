'use client';

import { Button } from '@mantine/core';
import { trackEvent } from '@/components/visitor-tracker';

/** The free PDF link. A click is recorded as a click (free_pdf_click), never as a completed download. */
export function FreePdfLink({ url, placement, children }: { url: string; placement: 'top' | 'bottom'; children: React.ReactNode }) {
  return <Button component="a" href={url} rel="noopener" onClick={() => trackEvent('free_pdf_click', { placement })}>{children}</Button>;
}
