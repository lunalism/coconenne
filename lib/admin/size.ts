/** Bytes in words. Pure module, for pages and browser components alike. */
export function sizeText(bytes: number): string {
  if (!(bytes > 0)) return '0B';
  const [unit, name] = bytes >= 1024 ** 3 * 0.9995 ? [1024 ** 3, 'GB'] as const : bytes >= 1024 ** 2 * 0.9995 ? [1024 ** 2, 'MB'] as const : [1024, 'KB'] as const;
  return name === 'KB' ? `${Math.max(1, Math.round(bytes / unit))}KB` : `${(bytes / unit).toFixed(name === 'GB' ? 2 : 1)}${name}`;
}
