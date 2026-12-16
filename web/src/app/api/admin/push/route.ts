import { guard } from '@/lib/admin-guard';
import { PushInput, pushHistory, sendPush } from '@/lib/admin-data';
import { handle, json, readJson } from '@/lib/http';

export async function GET(req: Request) {
  return handle(async () => {
    await guard(req);
    return json({ pushes: await pushHistory() });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    await guard(req);
    return json(await sendPush(await readJson<PushInput>(req)));
  });
}
