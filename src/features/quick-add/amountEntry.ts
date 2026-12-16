/**
 * Numpad input rules for money entry. Pure so they are easy to test.
 * The entry is kept as the string the user typed ("12.5"), not a number,
 * so we can show exactly what they pressed.
 */
export type NumpadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back' | 'clear';

export const MAX_WHOLE_DIGITS = 9;

export function applyKey(entry: string, key: NumpadKey): string {
  if (key === 'clear') return '';
  if (key === 'back') return entry.slice(0, -1);

  const [whole, frac] = entry.split('.');

  if (key === '.') {
    if (entry.includes('.')) return entry;
    return entry === '' ? '0.' : `${entry}.`;
  }

  // Digits
  if (frac !== undefined) {
    return frac.length >= 2 ? entry : entry + key;
  }
  if (whole === '0') return key; // replace a lone leading zero
  if (whole.length >= MAX_WHOLE_DIGITS) return entry;
  return entry + key;
}

/**
 * Entry → integer cents, computed from the digits rather than via floats so
 * "0.29" is always 29. Anything past two decimals is truncated.
 */
export function entryToCents(entry: string): number {
  if (!/^\d*\.?\d*$/.test(entry)) return 0;
  const [whole = '', frac = ''] = entry.split('.');
  const cents = Number(whole || '0') * 100 + Number((frac + '00').slice(0, 2));
  return Number.isFinite(cents) ? cents : 0;
}

/** Display form with thousands separators, preserving a trailing dot/decimals. */
export function formatEntry(entry: string): string {
  if (!entry) return '0';
  const [whole, frac] = entry.split('.');
  const grouped = Number(whole || '0').toLocaleString('en-US');
  return frac === undefined ? grouped : `${grouped}.${frac}`;
}
