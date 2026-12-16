import { render, screen } from '@testing-library/react';
import { DownloadCard } from '../DownloadCard';

it('links the APK with its size and notes', () => {
  render(
    <DownloadCard
      repo="o/r"
      release={{
        tag: 'v1.0.0', version: '1.0.0', name: '1.0.0', notes: 'First one', publishedAt: '2026-12-01T00:00:00Z',
        htmlUrl: 'h', prerelease: false, apk: { name: 'a.apk', url: 'https://dl/a.apk', size: 31457280, downloads: 0 }, downloads: 0,
      }}
    />,
  );
  expect(screen.getByRole('link', { name: /Download APK/ })).toHaveAttribute('href', 'https://dl/a.apk');
  expect(screen.getByText(/30.0 MB/)).toBeInTheDocument();
  expect(screen.getByText('First one')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/o/r/releases');
});

it('says coming soon when nothing is published', () => {
  render(<DownloadCard repo="o/r" release={null} />);
  expect(screen.getByTestId('no-release')).toHaveTextContent('Coming soon');
});
