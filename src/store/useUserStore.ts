import { create } from 'zustand';
import { setPref } from '@/api/prefs';

export type ThemeMode = 'dark' | 'light' | 'system';
export const THEME_PREF_KEY = 'themeMode';

export function parseThemeMode(value: string | null | undefined): ThemeMode {
  return value === 'light' || value === 'system' ? value : 'dark';
}

type State = {
  userName: string;
  primaryCurrency: 'USD' | 'ZiG';
  isFirstLaunch: boolean;
  themeMode: ThemeMode;
  isUnlocked: boolean;
};

type Actions = {
  setUserName: (userName: string) => void;
  setPrimaryCurrency: (primaryCurrency: 'USD' | 'ZiG') => void;
  setIsFirstLaunch: (isFirstLaunch: boolean) => void;
  /** Persists to app_prefs. */
  setThemeMode: (themeMode: ThemeMode) => void;
  /** Restore without writing back (used on launch). */
  hydrateThemeMode: (themeMode: ThemeMode) => void;
  setUnlocked: (isUnlocked: boolean) => void;
};

export const useUserStore = create<State & Actions>((set) => ({
  userName: 'Guest',
  primaryCurrency: 'USD',
  isFirstLaunch: true,
  themeMode: 'dark',
  isUnlocked: false,
  setUserName: (userName) => set({ userName }),
  setPrimaryCurrency: (primaryCurrency) => set({ primaryCurrency }),
  setIsFirstLaunch: (isFirstLaunch) => set({ isFirstLaunch }),
  setThemeMode: (themeMode) => {
    setPref(THEME_PREF_KEY, themeMode);
    set({ themeMode });
  },
  hydrateThemeMode: (themeMode) => set({ themeMode }),
  setUnlocked: (isUnlocked) => set({ isUnlocked }),
}));
