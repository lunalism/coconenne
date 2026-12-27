import { policies, policySlugs, unsettled } from '../policies/index.ts';
import type { PolicyFact } from './readiness.ts';

/** The newest text of each policy as it is in this deployment: published or draft, its date, and facts still to be settled. */
export const policyFacts = (): PolicyFact[] => policySlugs.map((slug) => {
  const [latest] = policies[slug];
  const strings: string[] = [];
  const walk = (value: unknown): void => { if (typeof value === 'string') strings.push(value); else if (value && typeof value === 'object') Object.values(value).forEach(walk); };
  walk(latest.text.ko);
  return { slug, title: latest.text.ko.title, published: latest.status === 'published', effective: latest.effective, open: strings.filter((text) => unsettled.test(text)).length };
});
