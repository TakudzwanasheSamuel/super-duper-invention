import { getPref, setPref } from '@/api/prefs';
import { replaceReminders } from './notify';

export const DAILY_PREF = 'reminders.daily';
export type DailySetting = { enabled: boolean; hour: number; minute: number };
export const DEFAULT_DAILY: DailySetting = { enabled: false, hour: 19, minute: 30 };

export function readDaily(): DailySetting {
  try {
    const p = JSON.parse(getPref(DAILY_PREF) ?? 'null');
    if (p && typeof p.enabled === 'boolean' && Number.isInteger(p.hour) && Number.isInteger(p.minute)) return p;
  } catch {
    // fall through
  }
  return DEFAULT_DAILY;
}

export function writeDaily(s: DailySetting) {
  setPref(DAILY_PREF, JSON.stringify(s));
}

/**
 * When the next "log today" nudge should fire: today at the chosen time if
 * nothing has been logged yet and the time hasn't passed, otherwise tomorrow.
 * Rescheduled every time you log or open the app, so it never nags on a day
 * you've already logged.
 */
export function nextNudgeAt(s: Pick<DailySetting, 'hour' | 'minute'>, loggedToday: boolean, now: Date = new Date()): Date {
  const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), s.hour, s.minute, 0, 0);
  if (loggedToday || at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);
  return at;
}

export function nudgeText(streak: number): { title: string; body: string } {
  if (streak >= 2) return { title: `🔥 ${streak}-day streak`, body: "Keep it alive: log today's spends. Takes 10 seconds." };
  return { title: 'Quick check-in', body: 'Anything spent today? Tap + to log it while you remember.' };
}

/** (Re)schedule the single upcoming daily nudge, or clear it when off. */
export async function syncDailyNudge(opts: { loggedToday: boolean; streak: number; now?: Date; askPermission?: boolean }) {
  const s = readDaily();
  if (!s.enabled) return replaceReminders('daily-', [], false);
  const at = nextNudgeAt(s, opts.loggedToday, opts.now);
  return replaceReminders(
    'daily-',
    [{ identifier: 'daily-log', ...nudgeText(opts.streak), trigger: { type: 'date', date: at.getTime() } }],
    opts.askPermission ?? false,
  );
}
