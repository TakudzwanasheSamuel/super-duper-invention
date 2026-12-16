import { initDB } from '@/api/db';
import { run } from '@/api/sql';
import { guessCategory, keywordGuess, noteWords } from '../autoCategory';

const cats = [
  { id: 1, name: 'Groceries', type: 'expense' as const },
  { id: 2, name: 'Tech', type: 'expense' as const },
  { id: 3, name: 'Transport', type: 'expense' as const },
  { id: 4, name: 'Rent', type: 'expense' as const },
  { id: 5, name: 'Income', type: 'income' as const },
  { id: 6, name: 'IOUs', type: 'expense' as const },
];

describe('noteWords', () => {
  it('splits into lower-case words', () => expect(noteWords("Kombi to Town, Nando's!")).toEqual(['kombi', 'to', 'town', 'nandos']));
});

describe('keywordGuess', () => {
  it.each([
    ['Kombi to town', 3, 'kombi'],
    ['Econet bundle', 2, 'econet'],
    ['OK mart', 1, 'ok'],
    ['mealie meal 10kg', 1, 'mealie'],
    ['Room rent', 4, 'rent'],
  ])('%s → category %i', (note, id, word) => expect(keywordGuess(noteWords(note), cats, 'expense')).toEqual({ id, word }));

  it('needs a matching category of the right type', () => {
    expect(keywordGuess(['sadza'], cats, 'expense')).toBeNull(); // no Food category
    expect(keywordGuess(['salary'], cats, 'income')).toEqual({ id: 5, word: 'salary' });
    expect(keywordGuess(['salary'], cats, 'expense')).toBeNull();
  });
});

describe('guessCategory', () => {
  beforeEach(() => initDB());
  const now = new Date(2026, 11, 16).getTime();
  const past = (note: string, category: number, daysAgo = 3) =>
    run("INSERT INTO transactions (type, amount, currency, rate, category_id, note, timestamp) VALUES ('expense', 100, 'USD', 1, ?, ?, ?)", [
      category,
      note,
      now - daysAgo * 864e5,
    ]);

  it('prefers what you did before over the built-in list', () => {
    const real = [
      { id: 1, name: 'Groceries', type: 'expense' as const },
      { id: 4, name: 'Transport', type: 'expense' as const },
    ];
    past('Kombi to work', 1);
    past('kombi', 1);
    past('Kombi home', 4);
    expect(guessCategory('kombi', 'expense', real, now)).toEqual({ categoryId: 1, word: 'kombi', from: 'history' });
  });

  it('ignores old history and falls back to keywords', () => {
    const real = [
      { id: 1, name: 'Groceries', type: 'expense' as const },
      { id: 4, name: 'Transport', type: 'expense' as const },
    ];
    past('kombi', 1, 400);
    expect(guessCategory('kombi', 'expense', real, now)).toEqual({ categoryId: 4, word: 'kombi', from: 'keyword' });
  });

  it('returns nothing for an empty or unknown note', () => {
    expect(guessCategory('  ', 'expense', cats, now)).toBeNull();
    expect(guessCategory('zzz', 'expense', cats, now)).toBeNull();
  });
});
