import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { setPref, getPref } from '@/api/prefs';
import { backupFileName, createBackup, csvFileName, transactionsCsv, validateBackup, ValidationResult } from './backup';

export const LAST_BACKUP_KEY = 'backup.lastAt';

async function shareText(name: string, text: string, mimeType: string, dialogTitle: string) {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(text);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle, UTI: mimeType === 'application/json' ? 'public.json' : 'public.comma-separated-values-text' });
}

/** Write a backup file and open the share sheet (save to Drive, WhatsApp it to yourself...). */
export async function shareBackup(now = new Date()) {
  const backup = createBackup(now.getTime());
  await shareText(backupFileName(now), JSON.stringify(backup), 'application/json', 'Save your myBudget backup');
  setPref(LAST_BACKUP_KEY, String(now.getTime()));
  return backup;
}

export async function shareCsv(now = new Date()) {
  await shareText(csvFileName(now), transactionsCsv(), 'text/csv', 'Export transactions');
}

export function lastBackupAt(): number | null {
  const v = Number(getPref(LAST_BACKUP_KEY));
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Let the user pick a backup file and validate it. `null` = cancelled. */
export async function pickBackup(): Promise<ValidationResult | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.[0]) return null;
  try {
    const text = await new File(res.assets[0].uri).text();
    return validateBackup(JSON.parse(text));
  } catch {
    return { ok: false, error: "Couldn't read that file. Pick a myBudget backup (.json)." };
  }
}
