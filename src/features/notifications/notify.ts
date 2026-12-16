import { Platform } from 'react-native';

/**
 * One place for local notifications. Every reminder is scheduled under an
 * identifier with a prefix ("bill-", "daily-"), so each feature replaces only
 * its own reminders instead of wiping everyone else's.
 */

type NotificationsModule = typeof import('expo-notifications');

export const CHANNEL_ID = 'default';

export type ReminderRequest = {
  identifier: string;
  title: string;
  body: string;
  trigger:
    | { type: 'monthly'; day: number; hour: number; minute: number }
    | { type: 'daily'; hour: number; minute: number }
    | { type: 'date'; date: number };
};

/** Load expo-notifications, or null in Expo Go / when unavailable or not permitted. */
export async function loadNotifications(askPermission = true): Promise<NotificationsModule | null> {
  let Notifications: NotificationsModule;
  try {
    // Lazy so Expo Go and tests never load the native module eagerly.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Constants = require('expo-constants').default;
    // Expo Go dropped local notification support in SDK 53+.
    if (Constants?.appOwnership === 'expo') return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Notifications = require('expo-notifications');
  } catch {
    return null;
  }
  try {
    const current = await Notifications.getPermissionsAsync();
    let granted = current.granted || current.status === 'granted';
    if (!granted && askPermission) {
      const req = await Notifications.requestPermissionsAsync();
      granted = req.granted || req.status === 'granted';
    }
    if (!granted) return null;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Reminders',
        importance: Notifications.AndroidImportance?.DEFAULT ?? 3,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF6B4A',
      });
    }
    return Notifications;
  } catch {
    return null;
  }
}

/**
 * Replace every scheduled reminder whose identifier starts with `prefix`
 * with `requests`. Returns false when notifications aren't available.
 */
export async function replaceReminders(prefix: string, requests: ReminderRequest[], askPermission = true): Promise<boolean> {
  const N = await loadNotifications(askPermission);
  if (!N) return false;
  try {
    const scheduled = (await N.getAllScheduledNotificationsAsync?.()) ?? [];
    for (const s of scheduled) {
      if (s.identifier?.startsWith(prefix)) await N.cancelScheduledNotificationAsync(s.identifier);
    }
    for (const r of requests) {
      await N.scheduleNotificationAsync({
        identifier: r.identifier,
        content: { title: r.title, body: r.body, color: '#FF6B4A' },
        trigger: { ...r.trigger, channelId: CHANNEL_ID } as never,
      });
    }
    return true;
  } catch (error) {
    if (__DEV__) console.warn('Reminder scheduling skipped:', error);
    return false;
  }
}
