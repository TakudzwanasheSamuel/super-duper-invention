import { applyKey, entryToCents, formatEntry, MAX_WHOLE_DIGITS, NumpadKey } from '../amountEntry';

const type = (keys: NumpadKey[], start = '') => keys.reduce(applyKey, start);

describe('applyKey', () => {
  it('types digits and decimals', () => {
    expect(type(['1', '2', '.', '5'])).toBe('12.5');
  });

  it('starts a bare dot with a zero and allows only one dot', () => {
    expect(type(['.', '5', '.'])).toBe('0.5');
  });

  it('caps cents at two digits', () => {
    expect(type(['3', '.', '9', '9', '9'])).toBe('3.99');
  });

  it('replaces a lone leading zero', () => {
    expect(type(['0', '0', '7'])).toBe('7');
  });

  it('caps the whole part', () => {
    const many = Array(MAX_WHOLE_DIGITS + 3).fill('9') as NumpadKey[];
    expect(type(many)).toHaveLength(MAX_WHOLE_DIGITS);
  });

  it('backspaces and clears', () => {
    expect(type(['back'], '12.5')).toBe('12.');
    expect(type(['back'], '')).toBe('');
    expect(type(['clear'], '12.5')).toBe('');
  });
});

describe('entryToCents', () => {
  it.each([
    ['', 0],
    ['.', 0],
    ['0.', 0],
    ['12', 1200],
    ['12.5', 1250],
    ['0.07', 7],
    ['1.005', 100],
    ['0.29', 29],
    ['abc', 0],
  ])('%p -> %p', (entry, cents) => expect(entryToCents(entry)).toBe(cents));
});

describe('formatEntry', () => {
  it('groups thousands and keeps what was typed after the dot', () => {
    expect(formatEntry('')).toBe('0');
    expect(formatEntry('1234567')).toBe('1,234,567');
    expect(formatEntry('1234.')).toBe('1,234.');
    expect(formatEntry('1234.5')).toBe('1,234.5');
  });
});
