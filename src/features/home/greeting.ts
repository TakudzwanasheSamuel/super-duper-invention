export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';
export type GreetingLanguage = 'en' | 'sn' | 'nd';

export function dayPart(d: Date): DayPart {
  const h = d.getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 17) return 'afternoon';
  if (h >= 17 && h < 22) return 'evening';
  return 'night';
}

const HELLO: Record<GreetingLanguage, Record<DayPart, string>> = {
  en: { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Up late' },
  sn: { morning: 'Mangwanani', afternoon: 'Masikati', evening: 'Manheru', night: 'Manheru' },
  nd: { morning: 'Livukile', afternoon: 'Litshonile', evening: 'Litshonile', night: 'Lilale kuhle' },
};

const NUDGES: Record<DayPart, string[]> = {
  morning: ['Fresh day, fresh budget.', 'Log the kombi fare before you forget.', 'Small wins add up.'],
  afternoon: ["How's the wallet holding up?", 'Lunch money logged?', "You're doing better than you think."],
  evening: ['Quick check-in before the day ends.', 'Tap + to log today’s spends.', 'Nice work showing up.'],
  night: ['Tomorrow-you says thanks.', 'Rest up. Your money is tracked.', 'One last log, then sleep.'],
};

function dayOfYear(d: Date) {
  const start = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d.getTime() - start.getTime()) / 864e5);
}

/** Greeting that rotates between English, Shona and Ndebele day by day. */
export function greeting(d: Date, name?: string) {
  const part = dayPart(d);
  const n = dayOfYear(d);
  const lang = (['en', 'sn', 'nd'] as const)[n % 3];
  const hello = HELLO[lang][part];
  const who = name && name !== 'Guest' ? name.split(' ')[0] : '';
  const nudges = NUDGES[part];
  return {
    lang,
    part,
    title: who ? `${hello}, ${who}` : hello,
    subtitle: nudges[n % nudges.length],
  };
}
