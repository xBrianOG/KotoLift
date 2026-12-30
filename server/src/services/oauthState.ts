import { SignJWT, jwtVerify } from 'jose';
import { getJwtSigningSecret } from './sessionAuth.js';
const issuer = 'sumitomo-benkyou';
const audience = 'google-oauth-callback';
// Only this immutable, owner-protected Immersion deployment may receive a
// preview session. Never allow arbitrary vercel.app hosts or URL parameters.
export const IMMERSION_PREVIEW_ORIGIN = 'https://koto-lift-ahdex177f-xbrianogs-projects.vercel.app';
export const allowedPreviewOrigin = (value: unknown): string | undefined =>
  value === IMMERSION_PREVIEW_ORIGIN ? IMMERSION_PREVIEW_ORIGIN : undefined;
interface GoogleFlow { nonce: string; previewOrigin?: string }
export const validGoogleNonce = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
/** State tokens are purpose/audience-bound, expire quickly, and have NO session subject. */
export async function makeGoogleState(nonce: string, previewOrigin?: string): Promise<string> {
  if (!validGoogleNonce(nonce)) throw new Error('Invalid sign-in nonce');
  if (previewOrigin !== undefined && !allowedPreviewOrigin(previewOrigin)) throw new Error('Invalid preview origin');
  return new SignJWT({ nonce, purpose: audience, ...(previewOrigin ? { previewOrigin } : {}) }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setIssuer(issuer).setAudience(audience).setIssuedAt().setExpirationTime('10m').sign(getJwtSigningSecret());
}
export async function verifyGoogleFlow(state: unknown): Promise<GoogleFlow | null> {
  if (typeof state !== 'string' || state.length > 2000) return null;
  try {
    const { payload } = await jwtVerify(state, getJwtSigningSecret(), { algorithms: ['HS256'], issuer, audience, requiredClaims: ['iat','exp'], maxTokenAge: '10m' });
    if (payload.purpose !== audience || payload.sub || !validGoogleNonce(payload.nonce)) return null;
    const previewOrigin = allowedPreviewOrigin(payload.previewOrigin);
    if (payload.previewOrigin !== undefined && !previewOrigin) return null;
    return { nonce: payload.nonce, ...(previewOrigin ? { previewOrigin } : {}) };
  } catch { return null; }
}

export async function verifyGoogleState(state: unknown): Promise<string | null> {
  return (await verifyGoogleFlow(state))?.nonce ?? null;
}
