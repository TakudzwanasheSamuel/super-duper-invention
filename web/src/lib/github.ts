/** Reads APK releases from the public GitHub releases repo. */

export type Release = {
  tag: string;
  version: string;
  name: string;
  notes: string;
  publishedAt: string;
  htmlUrl: string;
  prerelease: boolean;
  apk: { name: string; url: string; size: number; downloads: number } | null;
  downloads: number;
};

type RawAsset = { name: string; browser_download_url: string; size: number; download_count: number; content_type?: string };
type RawRelease = {
  tag_name: string;
  name: string | null;
  body: string | null;
  published_at: string | null;
  html_url: string;
  draft: boolean;
  prerelease: boolean;
  assets: RawAsset[];
};

export const versionFromTag = (tag: string) => tag.trim().replace(/^v/i, '');

/** -1, 0 or 1, comparing dotted versions numerically ("1.10.0" > "1.9.2"). */
export function compareVersions(a: string, b: string): number {
  const pa = versionFromTag(a).split(/[.-]/).map(n => parseInt(n, 10) || 0);
  const pb = versionFromTag(b).split(/[.-]/).map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

export function parseRelease(r: RawRelease): Release | null {
  if (r.draft || !r.published_at) return null;
  const apks = r.assets.filter(a => a.name.toLowerCase().endsWith('.apk'));
  const a = apks[0];
  return {
    tag: r.tag_name,
    version: versionFromTag(r.tag_name),
    name: r.name?.trim() || r.tag_name,
    notes: (r.body ?? '').trim(),
    publishedAt: r.published_at,
    htmlUrl: r.html_url,
    prerelease: r.prerelease,
    apk: a ? { name: a.name, url: a.browser_download_url, size: a.size, downloads: a.download_count } : null,
    downloads: r.assets.reduce((s, x) => s + x.download_count, 0),
  };
}

/** Published releases, newest version first. Empty if GitHub can't be reached. */
export async function fetchReleases(repo: string, fetchImpl: typeof fetch = fetch): Promise<Release[]> {
  try {
    const res = await fetchImpl(`https://api.github.com/repos/${repo}/releases?per_page=30`, {
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      next: { revalidate: 300 },
    } as RequestInit);
    if (!res.ok) return [];
    const raw = (await res.json()) as RawRelease[];
    return raw
      .map(parseRelease)
      .filter((r): r is Release => !!r)
      .sort((x, y) => compareVersions(y.version, x.version));
  } catch {
    return [];
  }
}

/** Newest stable release that has an APK attached. */
export function latestWithApk(releases: Release[]): Release | null {
  return releases.find(r => !r.prerelease && r.apk) ?? null;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
