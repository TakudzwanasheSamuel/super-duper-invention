import { guard } from '@/lib/admin-guard';
import { listUsers } from '@/lib/admin-data';
import { handle, json } from '@/lib/http';

export async function GET(req: Request) {
  return handle(async () => {
    await guard(req);
    return json({ users: await listUsers() });
  });
}
