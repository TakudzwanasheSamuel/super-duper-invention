import { registerDevice } from '@/lib/admin-data';
import { handle, readJson } from '@/lib/http';

/** The app registers its push token here so it receives messages for everyone. */
export async function POST(req: Request) {
  return handle(async () => {
    await registerDevice(await readJson(req));
    return new Response(null, { status: 204 });
  });
}
