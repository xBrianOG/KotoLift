import { jwtVerify } from 'jose';
import type { Request, Response, NextFunction } from 'express';

export interface VerifiedSession { sub: string; email?: string; name?: string; }
const verified = new WeakMap<Request, VerifiedSession>();

/** No development default can ever sign or verify an account session. */
export function getJwtSigningSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret?.trim() || secret.trim() === 'kotolift-dev-secret-change-in-prod') {
    throw new Error('Session signing secret is not configured');
  }
  return new TextEncoder().encode(secret);
}

export async function verifyAuthenticatedSession(token: string): Promise<VerifiedSession | null> {
  const secret = getJwtSigningSecret();
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'], requiredClaims: ['sub', 'exp'] });
    if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.sub.length > 255 || typeof payload.exp !== 'number') return null;
    return { sub: payload.sub, email: typeof payload.email === 'string' ? payload.email : undefined, name: typeof payload.name === 'string' ? payload.name : undefined };
  } catch { return null; }
}

async function checkSession(req: Request, res: Response, next: NextFunction, required: boolean) {
  res.setHeader('Cache-Control', 'no-store');
  const auth = req.headers.authorization;
  if (!auth && !required) return next();
  const match = auth?.match(/^Bearer ([^\s]+)$/i);
  if (!match) { res.status(401).json({ error: 'Please sign in again' }); return; }
  let session: VerifiedSession | null;
  try { session = await verifyAuthenticatedSession(match[1]); }
  catch { res.status(503).json({ error: 'Authentication service is unavailable' }); return; }
  if (!session) { res.status(401).json({ error: 'Please sign in again' }); return; }
  // Compatibility with old clients only. The supplied ID is never the authority.
  const supplied = [req.query.user_id, req.body?.user_id];
  if (supplied.some(id => id !== undefined && id !== session.sub)) {
    res.status(403).json({ error: 'Account does not match your session' }); return;
  }
  verified.set(req, session);
  next();
}
export function requireSession(req: Request, res: Response, next: NextFunction) { return checkSession(req, res, next, true); }
export function optionalSession(req: Request, res: Response, next: NextFunction) { return checkSession(req, res, next, false); }
export function authenticatedUserId(req: Request): string {
  const session = verified.get(req);
  if (!session) throw new Error('Verified session required');
  return session.sub;
}
export function optionalAuthenticatedUserId(req: Request): string | undefined { return verified.get(req)?.sub; }
