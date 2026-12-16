import React from 'react';
import { act, fireEvent, renderWithProviders, screen } from '../../../test/render';
import { initDB } from '@/api/db';
import { openLegacyDatabase } from '@/api/sqliteCompat';
import { useUserStore } from '@/store/useUserStore';
import { useRateStore } from '@/store/useRateStore';
import WelcomeScreen from '@/app/(auth)/welcome';
import CurrencyScreen from '@/app/(auth)/currency';
import FinalizeScreen, { FINALIZE_DELAY_MS } from '@/app/(auth)/finalize';
import { typed, upsertUser } from '@/features/onboarding';

const { mockRouter } = jest.requireMock('expo-router');
const db = openLegacyDatabase('dark-luxury.db');
const users = () => {
  let r: any[] = [];
  db.transaction(tx => tx.executeSql('SELECT userName, primaryCurrency FROM users', [], (_, x) => (r = x.rows._array)));
  return r;
};

beforeEach(() => {
  jest.useFakeTimers();
  initDB();
  useUserStore.setState({ userName: 'Guest', primaryCurrency: 'USD', isFirstLaunch: true });
  useRateStore.setState({ lastRate: 1, rateHistory: [] });
});
afterEach(() => jest.useRealTimers());

describe('typed', () => {
  it('reveals the full prompt including the last character', () => {
    expect(typed('Hi?', 3)).toBe('Hi?');
    expect(typed('Hi?', 99)).toBe('Hi?');
    expect(typed('Hi?', -1)).toBe('');
  });
});

describe('upsertUser', () => {
  it('keeps a single user row', () => {
    upsertUser({ userName: 'Taku' });
    upsertUser({ userName: 'Tk' });
    upsertUser({ primaryCurrency: 'ZiG' });
    expect(users()).toEqual([{ userName: 'Tk', primaryCurrency: 'ZiG' }]);
  });
});

describe('onboarding flow', () => {
  it('welcome: types the full prompt and saves a trimmed name', () => {
    renderWithProviders(<WelcomeScreen />);
    act(() => jest.advanceTimersByTime(3000));
    expect(screen.getByText('What should we call you?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
    fireEvent.changeText(screen.getByTestId('name-input'), '  Taku ');
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(useUserStore.getState().userName).toBe('Taku');
    expect(users()).toEqual([{ userName: 'Taku', primaryCurrency: 'USD' }]);
    expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/currency');
  });

  it('currency: picks ZiG and an optional starting rate', () => {
    upsertUser({ userName: 'Taku' });
    renderWithProviders(<CurrencyScreen />);
    fireEvent.press(screen.getByTestId('currency-ZiG'));
    expect(screen.getByRole('radio', { name: 'ZiG' })).toBeChecked();
    fireEvent.changeText(screen.getByTestId('rate-input'), 'abc');
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Enter a rate above 0, or leave it blank')).toBeTruthy();
    fireEvent.changeText(screen.getByTestId('rate-input'), '26.8');
    fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(useUserStore.getState().primaryCurrency).toBe('ZiG');
    expect(useRateStore.getState().lastRate).toBe(26.8);
    expect(users()).toEqual([{ userName: 'Taku', primaryCurrency: 'ZiG' }]);
    expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/finalize');
  });

  it('finalize: marks onboarding done and moves to PIN setup', () => {
    useUserStore.setState({ userName: 'Taku' });
    renderWithProviders(<FinalizeScreen />);
    expect(screen.getByText("You're all set, Taku!")).toBeTruthy();
    expect(useUserStore.getState().isFirstLaunch).toBe(false);
    act(() => jest.advanceTimersByTime(FINALIZE_DELAY_MS));
    expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/pin-setup');
  });
});
