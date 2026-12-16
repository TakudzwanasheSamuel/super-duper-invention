import { HttpError } from './http';
import { SITE } from './site';

export type TokenVerifier = (token: string) => Promise<{ email?: string; email_verified?: boolean; uid: string }>;

/**
 * Only the owner's verified Google/Firebase account gets through. Checked on
 * the server for every admin request; the admin page hiding itself is just UX.
 */
export async function requireAdmin(req: Request, verify: TokenVerifier) {
  const header = req.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) throw new HttpError(401, 'Sign in first');
  let decoded;
  try {
    decoded = await verify(token);
  } catch {
    throw new HttpError(401, 'Your session has expired. Sign in again');
  }
  if (!decoded.email || decoded.email.toLowerCase() !== SITE.adminEmail || decoded.email_verified !== true) {
    throw new HttpError(403, 'This account is not allowed here');
  }
  return decoded;
}
