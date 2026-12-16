// Typed interface dictionaries. Korean is the source shape; `satisfies Messages` in each locale file makes a missing,
// extra or misspelled key a type error, and tests/i18n-messages.test.ts checks that every string is filled and that
// every {placeholder} matches the Korean one. Pure module (relative imports) for node --test.
import type { Locale } from '../config.ts';
import { en } from './en.ts';
import { ja } from './ja.ts';
import { ko } from './ko.ts';

/** The Korean dictionary's shape with every string literal widened to string. Lists (lines of a heading or lead) may
 * differ in length between languages. */
export type Widen<T> = T extends string ? string : T extends readonly unknown[] ? readonly Widen<T[number]>[] : { readonly [K in keyof T]: Widen<T[K]> };
export type Messages = Widen<typeof ko>;

export const messages: Record<Locale, Messages> = { ko, en, ja };

export { fill } from '../fill.ts';
