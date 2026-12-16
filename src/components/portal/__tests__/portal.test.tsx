import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, renderWithProviders, screen } from '../../../../test/render';
import { initDB } from '@/api/db';
import { usePortalStore } from '@/store/usePortalStore';
import { PortalNotices } from '../PortalNotices';
import { RequiredUpdate } from '../RequiredUpdate';

beforeEach(() => {
  initDB();
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

it('shows nothing without notices', () => {
  usePortalStore.setState({ update: { kind: 'none' }, announcement: null });
  renderWithProviders(<PortalNotices />);
  expect(screen.queryByTestId('portal-announcement')).toBeNull();
  expect(screen.queryByTestId('portal-update')).toBeNull();
});

it('shows an announcement and a new version, both dismissable', () => {
  usePortalStore.setState({
    announcement: { id: 'a', text: 'Backups paused tonight', level: 'warning' },
    update: { kind: 'available', version: '1.2.0', apkUrl: 'https://dl/a.apk', notes: 'Faster' },
  });
  renderWithProviders(<PortalNotices />);
  expect(screen.getByText('Backups paused tonight')).toBeTruthy();
  expect(screen.getByText('Version 1.2.0 is out')).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Download' }));
  expect(Linking.openURL).toHaveBeenCalledWith('https://dl/a.apk');
  act(() => fireEvent.press(screen.getByLabelText('Dismiss notice')));
  expect(screen.queryByTestId('portal-announcement')).toBeNull();
  act(() => fireEvent.press(screen.getByLabelText('Not now')));
  expect(screen.queryByTestId('portal-update')).toBeNull();
});

it('blocks the app for a required update', () => {
  usePortalStore.setState({ update: { kind: 'required', version: '2.0.0', apkUrl: null, minVersion: '2.0.0' } });
  renderWithProviders(<RequiredUpdate />);
  expect(screen.getByText(/Install version 2.0.0/)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'Download update' }));
  expect(Linking.openURL).toHaveBeenCalledWith('https://mybudget-ten-omega.vercel.app');
});

it('renders nothing when no update is required', () => {
  usePortalStore.setState({ update: { kind: 'available', version: '2.0.0', apkUrl: 'https://x', notes: null } });
  renderWithProviders(<RequiredUpdate />);
  expect(screen.queryByTestId('required-update')).toBeNull();
});
