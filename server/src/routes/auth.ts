import { Router } from 'express';
import { z } from 'zod';
import { allowedPreviewOrigin, makeGoogleState, validGoogleNonce, verifyGoogleFlow } from '../services/oauthState.js';
import { getJwtSigningSecret } from '../services/sessionAuth.js';
import { verifyAppleToken, createSessionToken, createGenericSessionToken, verifySessionToken, registerEmailUser, verifyEmailUser, createEmailSessionToken, findOrCreateGoogleUser } from '../services/auth.js';

const router = Router();
router.use((_req,res,next) => { res.setHeader('Cache-Control', 'no-store'); res.setHeader('Referrer-Policy', 'no-referrer'); next(); });

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const GOOGLE_REDIRECT_URI = process.env.GOOGLE_REDIRECT_URI || 'https://kotolift.onrender.com/api/auth/google/callback';
const APP_URL = process.env.APP_URL || 'https://sumi.sumidev.com';

const appleAuthSchema = z.object({
  identityToken: z.string().min(1),
  authorizationCode: z.string().optional(),
  user: z.object({
    id: z.string().optional(),
    email: z.string().optional(),
    fullName: z.string().optional()
  }).optional()
});

router.post('/apple', async (req, res) => {
  try {
    const body = appleAuthSchema.parse(req.body);
    const { identityToken } = body;

    const appleUser = await verifyAppleToken(identityToken);

    const sessionToken = await createSessionToken(appleUser);

    res.json({
      token: sessionToken,
      user: {
        id: appleUser.id,
        email: appleUser.email,
        name: appleUser.name
      }
    });
  } catch (err: any) {
    console.error('Apple auth error:', err);
    
    if (err.name === 'ZodError') {
      return res.status(400).json({
        error: 'Validation Error',
        details: err.issues
      });
    }

    const statusCode = err.message?.includes('verification') ? 401 : 500;
    res.status(statusCode).json({
      error: err.message || 'Authentication failed'
    });
  }
});

// Google OAuth - Initiate auth
router.post('/google', async (req, res) => {
  try {
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      return res.status(500).json({ error: 'Google OAuth not configured. Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET environment variables.' });
    }

    const nonce = req.body?.nonce;
    if (!validGoogleNonce(nonce)) return res.status(400).json({ error: 'Refresh the app and start Google sign in again.' });
    const state = await makeGoogleState(nonce, allowedPreviewOrigin(req.get('Origin')));
    
    // Build Google OAuth URL
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', GOOGLE_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', GOOGLE_REDIRECT_URI);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('access_type', 'offline');
    authUrl.searchParams.set('prompt', 'consent');

    // Return the auth URL to the frontend
    res.json({
      authUrl: authUrl.toString(),
      stateBound: true
    });
  } catch (err: any) {
    console.error('Google authorization initiation failed');
    res.status(503).json({ error: 'Google authentication service unavailable' });
  }
});

// Google OAuth - Handle callback. A server-signed state must match a pending
// browser nonce on the app's return; session tokens are fragments, never URL queries.
function googleRedirect(values: Record<string,string>, previewOrigin?: string): string {
  const url = new URL(allowedPreviewOrigin(previewOrigin) || APP_URL);
  url.search = '';
  url.hash = new URLSearchParams(values).toString();
  return url.toString();
}

router.get('/google/callback', async (req, res) => {
  let nonce: string | null = null;
  let previewOrigin: string | undefined;
  try {
    const { code, state, error } = req.query;
    const flow = await verifyGoogleFlow(state);
    if (!flow) return res.redirect(googleRedirect({ auth_error: 'invalid_state' }));
    nonce = flow.nonce;
    previewOrigin = flow.previewOrigin;
    if (error || typeof code !== 'string' || !code) return res.redirect(googleRedirect({ auth_error: error === 'access_denied' ? 'access_denied' : 'auth_failed', auth_state: nonce }, previewOrigin));
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, client_secret: GOOGLE_CLIENT_SECRET, code, grant_type: 'authorization_code', redirect_uri: GOOGLE_REDIRECT_URI })
    });
    if (!tokenResponse.ok) throw new Error('Google code exchange failed');
    const tokens = await tokenResponse.json();
    if (typeof tokens.access_token !== 'string') throw new Error('Invalid provider response');
    const response = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', { headers: { Authorization: `Bearer ${tokens.access_token}` } });
    if (!response.ok) throw new Error('Google user lookup failed');
    const provider = await response.json();
    if (typeof provider.id !== 'string' || !provider.id || typeof provider.email !== 'string' || !provider.email || provider.verified_email !== true) throw new Error('Unverified Google identity');
    const user = await findOrCreateGoogleUser({ googleId: provider.id, email: provider.email, name: typeof provider.name === 'string' ? provider.name : undefined, picture: typeof provider.picture === 'string' ? provider.picture : undefined });
    const sessionToken = await createGenericSessionToken({ id: user.id, email: user.email, name: user.name });
    return res.redirect(googleRedirect({ auth_token: sessionToken, auth_state: nonce }, previewOrigin));
  } catch (error) {
    console.error('Google callback failed');
    const code = error instanceof Error && error.message === 'google_link_required' ? 'link_required' : 'auth_failed';
    return res.redirect(googleRedirect({ auth_error: code, ...(nonce ? { auth_state: nonce } : {}) }, previewOrigin));
  }
});

// Verify an existing bearer without putting credentials in request URLs or echoing the token.
router.get('/google/verify', async (req, res) => {
  const match = req.headers.authorization?.match(/^Bearer ([^\s]+)$/i);
  if (!match) return res.status(401).json({ error: 'Please sign in again' });
  const payload = await verifySessionToken(match[1]);
  if (!payload) return res.status(401).json({ error: 'Please sign in again' });
  res.json({ user: { id: payload.sub, email: payload.email, name: payload.name } });
});

router.get('/me', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const token = authHeader.slice(7);
  const payload = await verifySessionToken(token);

  if (!payload) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  res.json({
    user: {
      id: payload.sub,
      email: payload.email,
      name: payload.name
    }
  });
});

const emailRegisterSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().optional(),
  rememberMe: z.boolean().optional()
});

router.post('/register', async (req, res) => {
  try {
    getJwtSigningSecret();
    const body = emailRegisterSchema.parse(req.body);
    const { email, password, name, rememberMe } = body;

    const user = await registerEmailUser(email, password, name);

    const sessionToken = await createEmailSessionToken(user, rememberMe);

    res.json({
      token: sessionToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name
      }
    });
  } catch (err: any) {
    console.error('Email register error:', err);

    if (err.name === 'ZodError') {
      return res.status(400).json({
        error: 'Validation Error',
        details: err.issues
      });
    }

    const isRegistered = err.message?.includes('registered');
    const statusCode = isRegistered ? 400 : 500;
    res.status(statusCode).json({
      error: err.message || 'Registration failed'
    });
  }
});

const emailLoginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
  rememberMe: z.boolean().optional()
});

router.post('/login', async (req, res) => {
  try {
    const body = emailLoginSchema.parse(req.body);
    const { email, password, rememberMe } = body;

    const user = await verifyEmailUser(email, password);

    const sessionToken = await createEmailSessionToken(user, rememberMe);

    res.json({
      token: sessionToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name
      }
    });
  } catch (err: any) {
    console.error('Email login error:', err);

    if (err.name === 'ZodError') {
      return res.status(400).json({
        error: 'Validation Error',
        details: err.issues
      });
    }

    const isInvalid = err.message?.includes('Invalid');
    const statusCode = isInvalid ? 401 : 500;
    res.status(statusCode).json({
      error: err.message || 'Login failed'
    });
  }
});

export default router;
