import { getConfig } from '@/lib/admin-data';
import { fetchReleases, latestWithApk } from '@/lib/github';
import { handle, json } from '@/lib/http';
import { SITE } from '@/lib/site';

/** What the app checks on launch: newest version, where to get it, and any announcement. */
export async function GET() {
  return handle(async () => {
    const [releases, config] = await Promise.all([fetchReleases(SITE.releasesRepo), getConfig().catch(() => null)]);
    const latest = latestWithApk(releases);
    return json(
      {
        version: latest?.version ?? null,
        apkUrl: latest?.apk?.url ?? null,
        size: latest?.apk?.size ?? null,
        notes: latest?.notes ?? null,
        publishedAt: latest?.publishedAt ?? null,
        minVersion: config?.minVersion ?? null,
        announcement: config?.announcement ?? null,
      },
      200,
      { 'cache-control': 'public, s-maxage=300, stale-while-revalidate=600' },
    );
  });
}
