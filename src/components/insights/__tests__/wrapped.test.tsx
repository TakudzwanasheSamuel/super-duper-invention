import React from 'react';
import { Share } from 'react-native';
import { act, fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { initDB } from '@/api/db';
import { getPref } from '@/api/prefs';
import { useCategoryStore } from '@/store/useCategoryStore';
import { useRateStore } from '@/store/useRateStore';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import InsightsScreen from '@/app/(tabs)/insights';
import { WrappedBanner, WRAPPED_SEEN_PREF } from '@/components/home/WrappedBanner';
import { WrappedStory } from '../WrappedStory';

const cat = (name: string) => useCategoryStore.getState().categories.find(c => c.name === name)!.id;

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2027, 0, 3, 10) });
  initDB();
  useUserStore.setState({ primaryCurrency: 'USD', hideAmounts: false });
  useRateStore.setState({ lastRate: 25 });
  useTransactionStore.setState({ transactions: [], currentExchangeRate: 25, paymentMethodFilter: 'all' });
  useCategoryStore.getState().fetchCategories();
  act(() => {
    const add = useTransactionStore.getState().addTransaction;
    add({ type: 'expense', amount: 6000, currency: 'USD', rate: 1, category_id: cat('Groceries'), note: 'OK Mart', payment_method: 'cash', timestamp: new Date(2026, 11, 4, 9).getTime() });
    add({ type: 'expense', amount: 2000, currency: 'USD', rate: 1, category_id: cat('Transport'), note: 'Kombi', payment_method: 'cash', timestamp: new Date(2026, 11, 9, 9).getTime() });
  });
});
afterEach(() => jest.useRealTimers());

describe('WrappedStory', () => {
  it('taps through the month and shares it', () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as any);
    const onClose = jest.fn();
    renderWithProviders(<WrappedStory month="2026-12" onClose={onClose} />);
    expect(screen.getByText(/December,/)).toBeTruthy();

    fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-spent')).toHaveTextContent('$80.00');
    fireEvent.press(screen.getByTestId('wrapped-prev'));
    expect(screen.queryByTestId('wrapped-spent')).toBeNull();
    fireEvent.press(screen.getByTestId('wrapped-next'));
    fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-top')).toHaveTextContent('Groceries');
    fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-biggest')).toHaveTextContent('$60.00');
    expect(screen.getByText('OK Mart · 4 Dec')).toBeTruthy();
    fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-days')).toHaveTextContent('2 of 31 days');
    fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-persona')).toHaveTextContent('The Provider');

    fireEvent.press(screen.getByRole('button', { name: 'Share my month' }));
    expect(share.mock.calls[0][0].message).toMatch(/^My December 2026 on myBudget 🛒\n/);
    fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(onClose).toHaveBeenCalled();
  });

  it('masks amounts when they are hidden', () => {
    useUserStore.setState({ hideAmounts: true });
    renderWithProviders(<WrappedStory month="2026-12" onClose={jest.fn()} />);
    fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-spent')).toHaveTextContent('••••');
  });
});

describe('WrappedBanner', () => {
  it('invites you in the first week, once', () => {
    const { unmount } = renderWithProviders(<WrappedBanner now={new Date(2027, 0, 3)} />);
    fireEvent.press(screen.getByTestId('wrapped-banner'));
    expect(getPref(WRAPPED_SEEN_PREF)).toBe('2026-12');
    expect(screen.getByText(/December,/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Close wrapped' }));
    expect(screen.queryByTestId('wrapped-banner')).toBeNull();
    unmount();
    renderWithProviders(<WrappedBanner now={new Date(2027, 0, 4)} />);
    expect(screen.queryByTestId('wrapped-banner')).toBeNull();
  });

  it('can be dismissed, and stays away later in the month or with no data', () => {
    renderWithProviders(<WrappedBanner now={new Date(2027, 0, 3)} />);
    fireEvent.press(screen.getByRole('button', { name: 'Dismiss wrapped' }));
    expect(screen.queryByTestId('wrapped-banner')).toBeNull();
    screen.unmount();
    renderWithProviders(<WrappedBanner now={new Date(2027, 0, 9)} />);
    expect(screen.queryByTestId('wrapped-banner')).toBeNull();
    screen.unmount();
    renderWithProviders(<WrappedBanner now={new Date(2026, 11, 2)} />);
    expect(screen.queryByTestId('wrapped-banner')).toBeNull();
  });
});

describe('Insights entry', () => {
  it('opens the wrapped for the month on screen', () => {
    renderWithProviders(<InsightsScreen now={new Date(2026, 11, 20)} />);
    expect(screen.getByTestId('open-wrapped')).toHaveTextContent('✨Your December so far, wrapped');
    fireEvent.press(screen.getByTestId('open-wrapped'));
    expect(screen.getByText(/December,/)).toBeTruthy();
  });
});
