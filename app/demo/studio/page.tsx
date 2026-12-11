import { notFound, redirect } from 'next/navigation';
import { localHost } from '@/lib/demo/session';

/** Local synthetic Studio review copy: starts with the populated scenario. */
export default async function DemoStudio() {
  if (!await localHost()) notFound();
  redirect('/demo/studio/populated');
}
