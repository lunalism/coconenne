// Placeholder filling for dictionary strings. Pure, dependency-free (safe in client components).
/** Replaces `{name}` placeholders. Unknown placeholders are left as they are, so a test can spot them. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}
