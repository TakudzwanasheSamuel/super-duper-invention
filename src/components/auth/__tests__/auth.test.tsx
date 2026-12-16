import React from 'react';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '../../../../test/render';
import { PIN_KEY } from '@/constants/auth';
import { useUserStore } from '@/store/useUserStore';
import PinSetupScreen from '@/app/(auth)/pin-setup';
import PinLockScreen from '../PinLockScreen';
import { PinPad } from '../PinPad';

const { mockRouter } = jest.requireMock('expo-router');
const type = async (pin: string) => {
  for (const d of pin) {
    await act(async () => {
      fireEvent.press(screen.getByTestId(`pin-${d}`));
    });
  }
};

beforeEach(async () => {
  await SecureStore.deleteItemAsync(PIN_KEY);
  useUserStore.setState({ isUnlocked: false, userName: 'Taku' });
});

describe('PinPad', () => {
  it('fills dots, deletes and completes at four digits', () => {
    const onChange = jest.fn();
    const onComplete = jest.fn();
    const { rerender } = renderWithProviders(<PinPad value="12" onChange={onChange} onComplete={onComplete} />);
    expect(screen.getByLabelText('2 of 4 digits entered')).toBeTruthy();
    fireEvent.press(screen.getByTestId('pin-Delete'));
    expect(onChange).toHaveBeenLastCalledWith('1');
    rerender(<PinPad value="123" onChange={onChange} onComplete={onComplete} />);
    fireEvent.press(screen.getByTestId('pin-4'));
    expect(onComplete).toHaveBeenCalledWith('1234');
  });

  it('ignores extra digits', () => {
    const onChange = jest.fn();
    renderWithProviders(<PinPad value="1234" onChange={onChange} onComplete={jest.fn()} />);
    fireEvent.press(screen.getByTestId('pin-5'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('PinSetupScreen', () => {
  it('requires confirmation and restarts on mismatch', async () => {
    renderWithProviders(<PinSetupScreen />);
    expect(screen.getByText('Create a PIN')).toBeTruthy();
    await type('1234');
    expect(screen.getByText('Confirm your PIN')).toBeTruthy();
    await type('9999');
    expect(screen.getByTestId('pin-error')).toHaveTextContent(/PINs didn't match/);
    expect(screen.getByText('Create a PIN')).toBeTruthy();
    expect(await SecureStore.getItemAsync(PIN_KEY)).toBeNull();

    await type('2580');
    await type('2580');
    expect(await SecureStore.getItemAsync(PIN_KEY)).toBe('2580');
    expect(useUserStore.getState().isUnlocked).toBe(true);
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)');
  });
});

describe('PinLockScreen', () => {
  beforeEach(async () => SecureStore.setItemAsync(PIN_KEY, '1234'));

  it('rejects a wrong PIN with a visible message, then unlocks', async () => {
    renderWithProviders(<PinLockScreen />);
    expect(screen.getByText('Welcome back, Taku')).toBeTruthy();
    await type('0000');
    await waitFor(() => expect(screen.getByTestId('pin-error')).toHaveTextContent('Wrong PIN'));
    await type('1234');
    await waitFor(() => expect(useUserStore.getState().isUnlocked).toBe(true));
  });

  it('offers biometrics when enrolled', async () => {
    (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValue(true);
    (LocalAuthentication.isEnrolledAsync as jest.Mock).mockResolvedValue(true);
    (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValueOnce({ success: false }).mockResolvedValueOnce({ success: true });
    renderWithProviders(<PinLockScreen />);
    await waitFor(() => expect(screen.getByTestId('pin-Use fingerprint or face')).toBeTruthy());
    await act(async () => fireEvent.press(screen.getByTestId('pin-Use fingerprint or face')));
    await waitFor(() => expect(useUserStore.getState().isUnlocked).toBe(true));
  });
});
