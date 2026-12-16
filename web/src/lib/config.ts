/** App-wide settings the admin controls and the app reads through /api/latest. */

export type AnnouncementLevel = 'info' | 'warning';

export type AppConfig = {
  /** Shown as a banner in the app until dismissed (id changes re-show it). */
  announcement: { id: string; text: string; level: AnnouncementLevel } | null;
  /** Versions below this are told they must update. */
  minVersion: string | null;
  updatedAt: number | null;
};

export const DEFAULT_CONFIG: AppConfig = { announcement: null, minVersion: null, updatedAt: null };

const VERSION = /^\d+(\.\d+){0,3}$/;

export type ConfigInput = { announcement?: { text?: unknown; level?: unknown } | null; minVersion?: unknown };

/** Check and normalise an admin edit. Returns errors or the cleaned config. */
export function validateConfig(input: ConfigInput, now = Date.now(), previous: AppConfig = DEFAULT_CONFIG):
  | { ok: true; config: AppConfig }
  | { ok: false; errors: string[] } {
  const errors: string[] = [];
  let announcement: AppConfig['announcement'] = null;
  if (input.announcement) {
    const text = typeof input.announcement.text === 'string' ? input.announcement.text.trim() : '';
    const level = input.announcement.level === 'warning' ? 'warning' : 'info';
    if (!text) errors.push('Announcement text is empty');
    else if (text.length > 280) errors.push('Announcement must be 280 characters or fewer');
    else {
      const same = previous.announcement && previous.announcement.text === text && previous.announcement.level === level;
      announcement = { id: same ? previous.announcement!.id : String(now), text, level };
    }
  }
  let minVersion: string | null = null;
  if (input.minVersion != null && input.minVersion !== '') {
    if (typeof input.minVersion !== 'string' || !VERSION.test(input.minVersion.trim().replace(/^v/i, ''))) {
      errors.push('Minimum version must look like 1.2.0');
    } else minVersion = input.minVersion.trim().replace(/^v/i, '');
  }
  return errors.length ? { ok: false, errors } : { ok: true, config: { announcement, minVersion, updatedAt: now } };
}
