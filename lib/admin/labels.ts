// Authenticator labels: display text chosen by the operator. Same rule as private.studio_label_valid
// in SQL (which is the authority): 1-40 characters after trimming, no control characters.
export const LABEL_MAX = 40;

export function cleanLabel(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const label = value.trim();
  if (label.length < 1 || [...label].length > LABEL_MAX || /\p{Cc}/u.test(label)) return null;
  return label;
}

export const sameLabel = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
