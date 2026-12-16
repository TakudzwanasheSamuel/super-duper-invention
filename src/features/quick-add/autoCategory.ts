/**
 * Guess a category from what you typed in the note. Your own history wins
 * ("kombi" went to Transport the last 12 times); otherwise a built-in list of
 * everyday Zimbabwean words is matched against your category names.
 */
import { all } from '@/api/sql';
import { isManagedCategoryName } from '@/utils/finance';

type Cat = { id: number; name: string; type: 'income' | 'expense' };

export type CategoryGuess = { categoryId: number; word: string; from: 'history' | 'keyword' };

/** Words people use → category names they'd file them under (first match wins). */
export const KEYWORDS: readonly { words: readonly string[]; names: readonly string[] }[] = [
  {
    words: ['kombi', 'zupco', 'bus', 'taxi', 'uber', 'indrive', 'fuel', 'petrol', 'diesel', 'fare', 'toll', 'mushikashika'],
    names: ['transport', 'fuel', 'travel'],
  },
  {
    words: ['airtime', 'data', 'bundle', 'bundles', 'econet', 'netone', 'telecel', 'wifi', 'internet', 'liquid', 'starlink'],
    names: ['airtime', 'data', 'internet', 'phone', 'airtime & data', 'tech'],
  },
  {
    words: ['zesa', 'electricity', 'tokens', 'water', 'council', 'rates', 'gas'],
    names: ['utilities', 'electricity', 'bills', 'zesa'],
  },
  { words: ['rent', 'lodging', 'landlord'], names: ['rent', 'housing'] },
  {
    words: [
      'ok', 'okmart', 'pnp', 'spar', 'tm', 'choppies', 'sasco', 'mealie', 'mealiemeal', 'bread', 'milk', 'sugar', 'eggs',
      'groceries', 'grocery', 'veggies', 'vegetables', 'tomatoes', 'butchery', 'kapenta', 'matemba', 'flour', 'rice',
    ],
    names: ['groceries', 'food'],
  },
  {
    words: [
      'chicken', 'pizza', 'kfc', 'nandos', 'galitos', 'sadza', 'lunch', 'dinner', 'breakfast', 'takeaway', 'takeout',
      'restaurant', 'coffee', 'creamy', 'snack', 'snacks', 'drinks',
    ],
    names: ['food', 'eating out', 'restaurants', 'dining', 'takeaways'],
  },
  {
    words: ['dstv', 'netflix', 'showmax', 'spotify', 'youtube', 'subscription', 'icloud', 'chatgpt', 'apple'],
    names: ['subscriptions', 'entertainment'],
  },
  {
    words: ['fees', 'school', 'tuition', 'books', 'stationery', 'uniform', 'exam', 'exams'],
    names: ['education', 'school', 'school fees'],
  },
  {
    words: ['church', 'tithe', 'offering', 'donation', 'funeral', 'wedding', 'gift', 'gifts', 'chema'],
    names: ['giving', 'gifts', 'donations', 'church'],
  },
  {
    words: ['doctor', 'clinic', 'pharmacy', 'medicine', 'meds', 'hospital', 'medical', 'dentist', 'tablets'],
    names: ['health', 'medical', 'healthcare'],
  },
  { words: ['salary', 'wages', 'payday', 'payslip'], names: ['salary', 'income'] },
  { words: ['freelance', 'gig', 'client', 'invoice', 'commission', 'sales'], names: ['side hustle', 'business', 'income'] },
  {
    words: ['clothes', 'shoes', 'salon', 'barber', 'haircut', 'braids', 'wig', 'lotion', 'perfume'],
    names: ['clothing', 'personal care', 'shopping', 'beauty'],
  },
  { words: ['laptop', 'charger', 'earphones', 'phone', 'repair', 'screen'], names: ['tech', 'electronics'] },
];

/** Lower-case words of a note, letters and digits only. */
export function noteWords(note: string): string[] {
  return note
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Category most often used for notes containing one of `words` (≥3 letters) in the past year. */
export function historyGuess(words: string[], type: 'income' | 'expense', now = Date.now()): { id: number; word: string } | null {
  const usable = [...new Set(words.filter(w => w.length >= 3))].slice(0, 6);
  for (const word of usable) {
    const hit = all<{ category_id: number; n: number }>(
      `SELECT t.category_id, COUNT(*) AS n FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.type = ? AND t.timestamp >= ? AND (' ' || lower(t.note) || ' ') LIKE ?
         AND lower(c.name) NOT IN ('ious', 'mukando')
       GROUP BY t.category_id ORDER BY n DESC, MAX(t.timestamp) DESC LIMIT 1`,
      [type, now - 365 * 864e5, `%${word}%`],
    )[0];
    if (hit) return { id: hit.category_id, word };
  }
  return null;
}

/** Match a word against the built-in list and your category names. */
export function keywordGuess(words: string[], categories: Cat[], type: 'income' | 'expense'): { id: number; word: string } | null {
  const mine = categories.filter(c => c.type === type && !isManagedCategoryName(c.name));
  const byName = new Map(mine.map(c => [c.name.trim().toLowerCase(), c.id]));
  for (const word of words) {
    // A category named like the word itself ("rent" → Rent) beats the list.
    if (byName.has(word)) return { id: byName.get(word)!, word };
    for (const k of KEYWORDS) {
      if (!k.words.includes(word)) continue;
      for (const name of k.names) if (byName.has(name)) return { id: byName.get(name)!, word };
    }
  }
  return null;
}

export function guessCategory(note: string, type: 'income' | 'expense', categories: Cat[], now = Date.now()): CategoryGuess | null {
  const words = noteWords(note);
  if (!words.length) return null;
  const valid = new Set(categories.filter(c => c.type === type).map(c => c.id));
  const h = historyGuess(words, type, now);
  if (h && valid.has(h.id)) return { categoryId: h.id, word: h.word, from: 'history' };
  const k = keywordGuess(words, categories, type);
  return k ? { categoryId: k.id, word: k.word, from: 'keyword' } : null;
}
