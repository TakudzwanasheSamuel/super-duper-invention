import { guard } from '@/lib/admin-guard';
import { getConfig, saveConfig } from '@/lib/admin-data';
import { ConfigInput, validateConfig } from '@/lib/config';
import { handle, json, readJson } from '@/lib/http';

export async function GET(req: Request) {
  return handle(async () => {
    await guard(req);
    return json(await getConfig());
  });
}

export async function PUT(req: Request) {
  return handle(async () => {
    await guard(req);
    const result = validateConfig(await readJson<ConfigInput>(req), Date.now(), await getConfig());
    if (!result.ok) return json({ error: result.errors.join('. ') }, 400);
    await saveConfig(result.config);
    return json(result.config);
  });
}
