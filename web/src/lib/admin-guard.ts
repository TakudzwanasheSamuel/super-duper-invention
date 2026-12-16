import 'server-only';
import { adminAuth } from './firebase-admin';
import { requireAdmin } from './require-admin';

/** Verify the caller is the owner (token checked against revocation too). */
export const guard = (req: Request) => requireAdmin(req, token => adminAuth().verifyIdToken(token, true));
