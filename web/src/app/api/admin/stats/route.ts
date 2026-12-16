import { guard } from '@/lib/admin-guard';
import { deviceCount, listUsers, pushHistory } from '@/lib/admin-data';
import { fetchReleases } from '@/lib/github';
import { handle, json } from '@/lib/http';
import { SITE } from '@/lib/site';
import { summarize } from '@/lib/stats';

export async function GET(req: Request) {
  return handle(async () => {
    await guard(req);
    const [users, devices, releases, pushes] = await Promise.all([
      listUsers(),
      deviceCount(),
      fetchReleases(SITE.releasesRepo),
      pushHistory(1),
    ]);
    return json({
      ...summarize(users, devices),
      downloads: releases.reduce((s, r) => s + r.downloads, 0),
      latestVersion: releases[0]?.version ?? null,
      lastPushAt: pushes[0]?.sentAt ?? null,
    });
  });
}
