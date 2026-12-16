import { guard } from '@/lib/admin-guard';
import { setUserState } from '@/lib/admin-data';
import { handle, HttpError, json, readJson } from '@/lib/http';

const ACTIONS = ['disable', 'enable', 'delete'] as const;

export async function POST(req: Request, ctx: { params: Promise<{ uid: string }> }) {
  return handle(async () => {
    await guard(req);
    const { uid } = await ctx.params;
    const { action } = await readJson<{ action?: string }>(req);
    if (!ACTIONS.includes(action as (typeof ACTIONS)[number])) throw new HttpError(400, 'Unknown action');
    await setUserState(uid, action as (typeof ACTIONS)[number]);
    return json({ ok: true });
  });
}
