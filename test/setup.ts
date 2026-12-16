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
});
