import { compareVersions, fetchReleases, formatBytes, latestWithApk, parseRelease, versionFromTag } from '../github';

const raw = (over: Record<string, unknown> = {}) => ({
  tag_name: 'v1.2.0',
  name: 'Spring',
  body: ' Fixes \n',
  published_at: '2026-12-01T10:00:00Z',
  html_url: 'https://github.com/o/r/releases/tag/v1.2.0',
  draft: false,
  prerelease: false,
  assets: [
    { name: 'notes.txt', browser_download_url: 'u0', size: 10, download_count: 1 },
    { name: 'myBudget-1.2.0.APK', browser_download_url: 'u1', size: 2048, download_count: 7 },
  ],
  ...over,
});

describe('versions', () => {
  it('strips the v prefix', () => {
    expect(versionFromTag(' v2.0.1 ')).toBe('2.0.1');
    expect(versionFromTag('V3')).toBe('3');
  });

  it('compares numerically, not as text', () => {
    expect(compareVersions('1.10.0', '1.9.9')).toBe(1);
    expect(compareVersions('v1.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0.0', '1.0.1')).toBe(-1);
  });
});

describe('parseRelease', () => {
  it('picks the APK asset and totals downloads', () => {
    const r = parseRelease(raw())!;
    expect(r.version).toBe('1.2.0');
    expect(r.notes).toBe('Fixes');
    expect(r.apk).toEqual({ name: 'myBudget-1.2.0.APK', url: 'u1', size: 2048, downloads: 7 });
    expect(r.downloads).toBe(8);
  });

  it('skips drafts and unpublished releases', () => {
    expect(parseRelease(raw({ draft: true }))).toBeNull();
    expect(parseRelease(raw({ published_at: null }))).toBeNull();
  });

  it('falls back to the tag for a missing name and allows no APK', () => {
    const r = parseRelease(raw({ name: '  ', assets: [] }))!;
    expect(r.name).toBe('v1.2.0');
    expect(r.apk).toBeNull();
  });
});

describe('fetchReleases', () => {
  it('returns releases newest version first', async () => {
    const fake = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [raw({ tag_name: 'v1.9.0' }), raw({ tag_name: 'v1.10.0' }), raw({ draft: true })],
    });
    const list = await fetchReleases('o/r', fake as unknown as typeof fetch);
    expect(list.map(r => r.version)).toEqual(['1.10.0', '1.9.0']);
    expect(fake.mock.calls[0][0]).toBe('https://api.github.com/repos/o/r/releases?per_page=30');
  });

  it('returns nothing when GitHub fails or is unreachable', async () => {
    expect(await fetchReleases('o/r', vi.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch)).toEqual([]);
    expect(await fetchReleases('o/r', vi.fn().mockRejectedValue(new Error('down')) as unknown as typeof fetch)).toEqual([]);
  });
});

it('latestWithApk skips pre-releases and releases without an APK', () => {
  const a = parseRelease(raw({ tag_name: 'v3.0.0', prerelease: true }))!;
  const b = parseRelease(raw({ tag_name: 'v2.0.0', assets: [] }))!;
  const c = parseRelease(raw({ tag_name: 'v1.0.0' }))!;
  expect(latestWithApk([a, b, c])?.version).toBe('1.0.0');
  expect(latestWithApk([a, b])).toBeNull();
});

it('formatBytes', () => {
  expect(formatBytes(500)).toBe('500 B');
  expect(formatBytes(2048)).toBe('2 KB');
  expect(formatBytes(30 * 1024 * 1024 + 300000)).toBe('30.3 MB');
});
