import 'react-native-gesture-handler/jestSetup';
import { initFakeSqlite, resetFakeSqlite } from './fakeSqlite';

jest.mock('expo-sqlite', () => require('./fakeSqlite'));

// Icon fonts load asynchronously and trigger act() warnings; render a stub
// that keeps the glyph name so tests can still assert on it.
jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const make = (family: string) => {
    const Icon = ({ name, testID }: { name: string; testID?: string }) =>
      React.createElement(Text, { testID: testID ?? `icon-${name}` }, '');
    Icon.displayName = family;
    Icon.glyphMap = new Proxy({}, { get: () => 0 });
    return Icon;
  };
  return {
    Ionicons: make('Ionicons'),
    MaterialIcons: make('MaterialIcons'),
    MaterialCommunityIcons: make('MaterialCommunityIcons'),
    FontAwesome: make('FontAwesome'),
  };
});

jest.mock('react-native-confetti-cannon', () => {
  const React = require('react');
  const { View } = require('react-native');
  return function Confetti() {
    return React.createElement(View, { testID: 'confetti' });
  };
});

// Router hooks for component tests; assert on navigation via `mockRouter`.
jest.mock('expo-router', () => {
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    navigate: jest.fn(),
  };
  return {
    __esModule: true,
    mockRouter: router,
    useRouter: () => router,
    router,
    useSegments: () => [],
    useLocalSearchParams: () => ({}),
    Link: ({ children }: { children: unknown }) => children,
  };
});

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(async () => false),
  isEnrolledAsync: jest.fn(async () => false),
  authenticateAsync: jest.fn(async () => ({ success: false })),
}));

jest.mock('expo-notifications', () => {
  // Tracks scheduled reminders so tests can assert what is pending.
  const scheduled = new Map<string, unknown>();
  return {
    __scheduled: scheduled,
    getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
    setNotificationChannelAsync: jest.fn(async () => {}),
    cancelAllScheduledNotificationsAsync: jest.fn(async () => scheduled.clear()),
    getAllScheduledNotificationsAsync: jest.fn(async () => [...scheduled.keys()].map(identifier => ({ identifier }))),
    cancelScheduledNotificationAsync: jest.fn(async (id: string) => void scheduled.delete(id)),
    scheduleNotificationAsync: jest.fn(async (req: { identifier: string }) => {
      scheduled.set(req.identifier, req);
      return req.identifier;
    }),
    getDevicePushTokenAsync: jest.fn(async () => ({ type: 'android', data: 'fcm-token-0123456789abcdef' })),
    setNotificationHandler: jest.fn(),
    AndroidImportance: { DEFAULT: 3 },
  };
});

// In-memory file system + share sheet + document picker for backup tests.
jest.mock('expo-file-system', () => {
  const files = new Map<string, string>();
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map(p => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    create() {
      files.set(this.uri, '');
    }
    write(text: string) {
      files.set(this.uri, text);
    }
    async text() {
      if (!files.has(this.uri)) throw new Error('missing file');
      return files.get(this.uri)!;
    }
  }
  return { __files: files, File, Paths: { cache: { uri: 'file:///cache' }, document: { uri: 'file:///docs' } } };
});
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => {}),
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

beforeAll(async () => {
  await initFakeSqlite();
});

afterEach(() => {
  resetFakeSqlite();
  jest.clearAllMocks();
  jest.requireMock('expo-notifications').__scheduled.clear();
});

// ReanimatedSwipeable's internal gesture trips this check only under the
// Jest mocks (worklet transforms don't run there). Keep every other error.
const realError = console.error;
console.error = (...args: unknown[]) => {
  if (typeof args[0] === 'string' && args[0].includes('Some of the callbacks in the gesture are worklets')) return;
  realError(...args);
};

// Nothing in tests may reach the network: the portal check sees an offline phone.
globalThis.fetch = jest.fn(async () => {
  throw new Error('offline in tests');
}) as unknown as typeof fetch;
