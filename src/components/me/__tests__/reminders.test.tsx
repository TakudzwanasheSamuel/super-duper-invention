import React from 'react';
import { act, fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { initDB } from '@/api/db';
import { readDaily } from '@/features/notifications/daily';
import { RemindersCard } from '../RemindersCard';

const N = jest.requireMock('expo-notifications');

beforeEach(() => {
  jest.useFakeTimers();
  initDB();
});
afterEach(() => jest.useRealTimers());

describe('RemindersCard', () => {
  it('turns on the daily check-in and changes its time', async () => {
    renderWithProviders(<RemindersCard />);
    await act(async () => fireEvent(screen.getByTestId('daily-toggle'), 'valueChange', true));
    expect(readDaily()).toEqual({ enabled: true, hour: 19, minute: 30 });
    expect(N.__scheduled.has('daily-log')).toBe(true);
    expect(screen.getByText('Daily check-in set for 19:30')).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByRole('button', { name: '21:00' })));
    expect(readDaily().hour).toBe(21);
  });

  it('switches itself back off when notifications are blocked', async () => {
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, status: 'denied' });
    N.requestPermissionsAsync.mockResolvedValueOnce({ granted: false, status: 'denied' });
    renderWithProviders(<RemindersCard />);
    await act(async () => fireEvent(screen.getByTestId('daily-toggle'), 'valueChange', true));
    expect(readDaily().enabled).toBe(false);
    expect(screen.getByText('Allow notifications for myBudget in your phone settings')).toBeTruthy();
  });
});

describe('digest reminders', () => {
  const { isOn, WEEKLY_PREF, BUDGET_PREF } = jest.requireActual('@/features/notifications/digest');
  const { useBudgetStore } = jest.requireActual('@/store/useBudgetStore');

  it('turns the weekly summary on and off', async () => {
    renderWithProviders(<RemindersCard />);
    await act(async () => fireEvent(screen.getByTestId('weekly-toggle'), 'valueChange', true));
    expect(isOn(WEEKLY_PREF)).toBe(true);
    expect(screen.getByText('Weekly summary on for Sundays at 18:00')).toBeTruthy();
    await act(async () => jest.runOnlyPendingTimers());
    expect(N.__scheduled.has('digest-weekly')).toBe(true);
    await act(async () => fireEvent(screen.getByTestId('weekly-toggle'), 'valueChange', false));
    expect(isOn(WEEKLY_PREF)).toBe(false);
  });

  it('stays off when notifications are blocked', async () => {
    N.getPermissionsAsync.mockResolvedValueOnce({ granted: false, status: 'denied' });
    N.requestPermissionsAsync.mockResolvedValueOnce({ granted: false, status: 'denied' });
    renderWithProviders(<RemindersCard />);
    await act(async () => fireEvent(screen.getByTestId('weekly-toggle'), 'valueChange', true));
    expect(isOn(WEEKLY_PREF)).toBe(false);
  });

  it('needs a monthly budget for the budget check-in', async () => {
    useBudgetStore.setState({ monthly: null });
    const { unmount } = renderWithProviders(<RemindersCard />);
    expect(screen.getByText('Set a monthly budget in Plan to use this.')).toBeTruthy();
    expect(screen.getByTestId('budget-toggle').props.disabled).toBe(true);
    unmount();
    useBudgetStore.setState({ monthly: { cents: 50000, currency: 'USD' } });
    renderWithProviders(<RemindersCard />);
    await act(async () => fireEvent(screen.getByTestId('budget-toggle'), 'valueChange', true));
    expect(isOn(BUDGET_PREF)).toBe(true);
  });
});
