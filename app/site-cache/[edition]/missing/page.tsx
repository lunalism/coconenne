import { notFound } from 'next/navigation';

export const revalidate = 86400;

/** Every unknown address: one stored 404 per language. */
export default function Missing() { notFound(); }
