import { guard } from '@/lib/admin-guard';
import { fetchReleases } from '@/lib/github';
import { handle, json } from '@/lib/http';
import { SITE } from '@/lib/site';

export async function GET(req: Request) {
  return handle(async () => {
    await guard(req);
    return json({ repo: SITE.releasesRepo, releases: await fetchReleases(SITE.releasesRepo) });
  });
}
