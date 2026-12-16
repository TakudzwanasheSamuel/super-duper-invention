import React from 'react';
import * as SecureStore from 'expo-secure-store';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '../../../../test/render';
import { initDB } from '@/api/db';
import { openLegacyDatabase } from '@/api/sqliteCompat';
import { PIN_KEY } from '@/constants/auth';
import { useUserStore } from '@/store/useUserStore';
import { useRateStore } from '@/store/useRateStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { changePin, SecurityCard } from '../SecurityCard';
import { ProfileCard } from '../ProfileCard';
import { ExchangeRateCard, parseRate } from '../ExchangeRateCard';

const db = openLegacyDatabase('dark-luxury.db');

beforeEach(() => initDB());

describe('changePin', () => {
  beforeEach(async () => SecureStore.setItemAsync(PIN_KEY, '1234'));

  it('validates and updates', async () => {
    expect(await changePin('12', '5678', '5678')).toBe('length');
    expect(await changePin('1234', '5678', '5679')).toBe('mismatch');
    expect(await changePin('0000', '5678', '5678')).toBe('incorrect');
    expect(await changePin('1234', '5678', '5678')).toBeNull();
    expect(await SecureStore.getItemAsync(PIN_KEY)).toBe('5678');
  });

  it('shows inline errors in the card', async () => {
    renderWithProviders(<SecurityCard />);
    fireEvent.changeText(screen.getByLabelText('Current PIN'), '0000');
    fireEvent.changeText(screen.getByLabelText('New PIN'), '1111');
    fireEvent.changeText(screen.getByLabelText('Confirm'), '1111');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Update PIN' })));
    await waitFor(() => expect(screen.getByText('Current PIN is incorrect')).toBeTruthy());
  });
});

describe('ProfileCard', () => {
  it('saves the name to the store and database', () => {
    useUserStore.setState({ userName: 'Guest', primaryCurrency: 'USD' });
    renderWithProviders(<ProfileCard />);
    fireEvent.changeText(screen.getByLabelText('Your name'), '  Taku ');
    fireEvent.press(screen.getByRole('button', { name: 'Save name' }));
    expect(useUserStore.getState().userName).toBe('Taku');
    let rows: any[] = [];
    db.transaction(tx => tx.executeSql('SELECT userName FROM users', [], (_, r) => (rows = r.rows._array)));
    expect(rows).toEqual([{ userName: 'Taku' }]);
    expect(screen.getByText('Nice to meet you, Taku')).toBeTruthy();
  });

  it('rejects a blank name', () => {
    useUserStore.setState({ userName: 'Taku' });
    renderWithProviders(<ProfileCard />);
    fireEvent.changeText(screen.getByLabelText('Your name'), '   ');
    fireEvent.press(screen.getByRole('button', { name: 'Save name' }));
    expect(screen.getByText('Enter a name')).toBeTruthy();
  });
});

describe('ExchangeRateCard', () => {
  it('parses rates', () => {
    expect(parseRate('26.8')).toBe(26.8);
    expect(parseRate('1,250')).toBe(1250);
    expect(parseRate('0')).toBeNull();
    expect(parseRate('abc')).toBeNull();
  });

  it('updates the stored and working rate', () => {
    useRateStore.setState({ lastRate: 1, rateHistory: [] });
    renderWithProviders(<ExchangeRateCard />);
    fireEvent.changeText(screen.getByLabelText('New exchange rate'), '26.80');
    fireEvent.press(screen.getByRole('button', { name: 'Update' }));
    expect(useRateStore.getState().lastRate).toBe(26.8);
    expect(useTransactionStore.getState().currentExchangeRate).toBe(26.8);
    expect(screen.getByTestId('current-rate')).toHaveTextContent('26.80');
  });

  it('shows a validation error', () => {
    renderWithProviders(<ExchangeRateCard />);
    fireEvent.press(screen.getByRole('button', { name: 'Update' }));
    expect(screen.getByText('Enter a rate above 0')).toBeTruthy();
  });
});
