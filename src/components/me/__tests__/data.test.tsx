import React from 'react';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { act, fireEvent, renderWithProviders, screen, waitFor } from '../../../../test/render';
import { initDB } from '@/api/db';
import { run } from '@/api/sql';
import { createBackup } from '@/features/backup/backup';
import { useTransactionStore } from '@/store/useTransactionStore';
import { useUserStore } from '@/store/useUserStore';
import { DataCard } from '../DataCard';

const fs = jest.requireMock('expo-file-system');

beforeEach(() => {
  jest.useFakeTimers();
  initDB();
  fs.__files.clear();
});
afterEach(() => jest.useRealTimers());

describe('DataCard', () => {
  it('backs up through the share sheet and records the date', async () => {
    run("INSERT INTO transactions (type, amount, currency, timestamp, note) VALUES ('expense', 100, 'USD', 1, 'x')");
    renderWithProviders(<DataCard />);
    expect(screen.getByTestId('backup-status')).toHaveTextContent('Never backed up');
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Back up now' })));

    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      expect.stringMatching(/myBudget-backup-\d{4}-\d{2}-\d{2}\.json$/),
      expect.objectContaining({ mimeType: 'application/json' }),
    );
    const saved = JSON.parse([...fs.__files.values()][0]);
    expect(saved.tables.transactions).toHaveLength(1);
    await waitFor(() => expect(screen.getByTestId('backup-status')).toHaveTextContent(/^Backed up/));
  });

  it('exports CSV', async () => {
    renderWithProviders(<DataCard />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Export CSV' })));
    expect(Sharing.shareAsync).toHaveBeenCalledWith(expect.stringMatching(/\.csv$/), expect.objectContaining({ mimeType: 'text/csv' }));
  });

  it('restores a picked backup after confirmation and reloads the app', async () => {
    run("INSERT INTO transactions (type, amount, currency, timestamp, note) VALUES ('expense', 777, 'USD', 1, 'from backup')");
    run("INSERT INTO users (userName, primaryCurrency) VALUES ('Taku', 'ZiG')");
    const backup = createBackup();
    run('DELETE FROM transactions');
    run('DELETE FROM users');
    fs.__files.set('file:///picked.json', JSON.stringify(backup));
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///picked.json' }] });

    renderWithProviders(<DataCard />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Restore' })));
    expect(screen.getByText(/1 transactions/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Replace my data' }));

    expect(useTransactionStore.getState().transactions[0]).toMatchObject({ note: 'from backup', amount: 777 });
    expect(useUserStore.getState()).toMatchObject({ userName: 'Taku', primaryCurrency: 'ZiG' });
    expect(screen.getByText('Backup restored')).toBeTruthy();
  });

  it('explains a bad file without changing anything', async () => {
    fs.__files.set('file:///bad.json', '{"hello": 1}');
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///bad.json' }] });
    renderWithProviders(<DataCard />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Restore' })));
    expect(screen.getByText("That file isn't a myBudget backup.")).toBeTruthy();
  });

  it('does nothing when the picker is cancelled', async () => {
    renderWithProviders(<DataCard />);
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Restore' })));
    expect(screen.queryByText('Restore this backup?')).toBeNull();
  });
});
