import { builtInPolicy, policySlugs, unsettled } from '../policies/index.ts';
import { policyNames } from '../policies/content.ts';
import { policyLanguage } from '../policies/types.ts';
import { policySlots, policyStatusLabel, type PolicyRow, type PolicyStatus } from './policies.ts';
import type { PolicyFact, ReadinessState } from './readiness.ts';

/** The newest text of each policy as it is in this deployment: published or draft, its date, and facts still to be settled. */
export const policyFacts = (): PolicyFact[] => policySlugs.map((slug) => {
  const latest = builtInPolicy(slug);
  const strings: string[] = [];
  const walk = (value: unknown): void => { if (typeof value === 'string') strings.push(value); else if (value && typeof value === 'object') Object.values(value).forEach(walk); };
  walk(latest.text.ko);
  return { slug, title: latest.text.ko.title, published: latest.status === 'published', effective: latest.effective, open: strings.filter((text) => unsettled.test(text)).length };
});

const states: Record<PolicyStatus, ReadinessState> = { missing: 'todo', draft: 'todo', review: 'review', scheduled: 'preparing', waiting: 'preparing', live: 'running', earlier: 'check', archived: 'todo' };
/** The same facts once policies are kept in Studio: one row per policy and language. Publishing refuses unsettled text, so `open` is 0. */
export const storedPolicyFacts = (rows: readonly PolicyRow[], base: string, now = new Date()): PolicyFact[] => policySlots(rows, now).map((slot) => {
  const shown = slot.live ?? slot.waiting;
  return { slug: slot.slug, title: `${policyNames[slot.slug]} (${policyLanguage[slot.locale]})`, japanese: slot.locale === 'ja', published: !!shown, effective: shown?.effective_on ?? null, open: 0, state: slot.outdated && slot.live ? 'check' : states[slot.status],
    detail: slot.outdated && slot.live ? '한국어 새 버전과 대조 필요' : [policyStatusLabel[slot.status], shown && `버전 ${shown.version}`, slot.waiting?.effective_on && `${slot.waiting.effective_on} 시행`].filter(Boolean).join(' · '),
    href: `${base}/settings/policies${slot.open ? `/${slot.open.id}` : ''}` };
});
