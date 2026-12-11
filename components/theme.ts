import { createTheme } from '@mantine/core';

export const theme = createTheme({
  primaryColor: 'fern',
  primaryShade: 8,
  colors: {
    fern: ['#eff5ea', '#e2ecd9', '#ccdcbf', '#b5cba3', '#9dbb85', '#87a66c', '#709154', '#55773c', '#385a2a', '#2a4420'],
  },
  defaultRadius: 'sm',
  // Font stacks live in app/base.css so FUMIUNE can replace one token later.
  fontFamily: 'var(--font-sans)',
  headings: { fontFamily: 'var(--font-sans)', fontWeight: '600' },
});
