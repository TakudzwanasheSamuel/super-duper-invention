import { guard } from '@/lib/admin-guard';
import { handle, json } from '@/lib/http';

export async function GET(req: Request) {
  return handle(async () => {
    const me = await guard(req);
    return json({ email: me.email });
  });
}
