import { SignJWT, jwtVerify } from 'jose';
import { getJwtSigningSecret } from './sessionAuth.js';
const issuer = 'sumitomo-benkyou';
const audience = 'google-oauth-callback';
export const validGoogleNonce = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
/** State tokens are purpose/audience-bound, expire quickly, and have NO session subject. */
export async function makeGoogleState(nonce: string): Promise<string> {
  if (!validGoogleNonce(nonce)) throw new Error('Invalid sign-in nonce');
  return new SignJWT({ nonce, purpose: audience }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setIssuer(issuer).setAudience(audience).setIssuedAt().setExpirationTime('10m').sign(getJwtSigningSecret());
}
export async function verifyGoogleState(state: unknown): Promise<string | null> {
  if (typeof state !== 'string' || state.length > 2000) return null;
  try {
    const { payload } = await jwtVerify(state, getJwtSigningSecret(), { algorithms: ['HS256'], issuer, audience, requiredClaims: ['iat','exp'], maxTokenAge: '10m' });
    return payload.purpose === audience && !payload.sub && validGoogleNonce(payload.nonce) ? payload.nonce : null;
  } catch { return null; }
}
