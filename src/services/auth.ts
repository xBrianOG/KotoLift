import { Capacitor } from '@capacitor/core';
import { clearGuestChatDraft } from './chatCardImport';

const TOKEN_KEY = 'auth.token';
const USER_KEY = 'auth.user';

const DEV_AUTH = import.meta.env.VITE_DEV_AUTH === 'true';
const API_BASE = import.meta.env.VITE_API_BASE || 'https://kotolift.onrender.com';

if (DEV_AUTH) {
  console.warn('⚠️ Running in DEV AUTH mode – Authentication bypassed for testing');
}

export interface User {
  id: string;
  email?: string;
  name?: string;
  isDev?: boolean;
}

export interface AuthResult {
  token: string;
  user: User;
}

export function isDevMode(): boolean {
  return DEV_AUTH;
}

export function getStoredToken(): string | null {
  if (DEV_AUTH) {
    return 'bypass-dev-token';
  }
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): User | null {
  const userJson = localStorage.getItem(USER_KEY);
  if (userJson) {
    try {
      return JSON.parse(userJson);
    } catch {
      return null;
    }
  }
  return null;
}

export async function updateUserName(name: string): Promise<void> {
  const user = getStoredUser();
  if (user) {
    const updatedUser = { ...user, name };
    localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
  }
}

export function isLoggedIn(): boolean {
  if (DEV_AUTH) {
    return true;
  }
  return !!getStoredToken();
}

export function storeAuth(result: AuthResult): void {
  localStorage.setItem(TOKEN_KEY, result.token);
  localStorage.setItem(USER_KEY, JSON.stringify(result.user));
}

async function fetchForSignIn(url: string, options: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 75_000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted) throw new Error('The sign-in service is taking too long. Please try again.');
    throw error;
  } finally { window.clearTimeout(timer); }
}

const GOOGLE_FLOW_KEY = 'auth.google.pending.v2';
const GOOGLE_AUTH_FIELDS = ['auth_token','auth_error','auth_name','auth_email','auth_state'];
interface PendingGoogleFlow { nonce: string; bound: boolean; expiresAt: number; }
function callbackParams() {
  const query = new URLSearchParams(window.location.search);
  const fragment = new URLSearchParams(window.location.hash.slice(1));
  const fromFragment = fragment.has('auth_token') || fragment.has('auth_error');
  return { params: fromFragment ? fragment : query, fromFragment };
}
export function hasGoogleAuthCallback(): boolean {
  const { params } = callbackParams();
  return params.has('auth_token') || params.has('auth_error');
}
function clearGoogleCallback(): void {
  const url = new URL(window.location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (fragment.has('auth_token') || fragment.has('auth_error')) {
    GOOGLE_AUTH_FIELDS.forEach(key => fragment.delete(key));
    url.hash = fragment.toString();
  }
  GOOGLE_AUTH_FIELDS.forEach(key => url.searchParams.delete(key));
  window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
}
function readPendingGoogleFlow(): PendingGoogleFlow | null {
  try {
    const raw = sessionStorage.getItem(GOOGLE_FLOW_KEY);
    if (!raw) return null;
    const pending = JSON.parse(raw);
    return typeof pending.bound === 'boolean' && /^[a-f0-9]{64}$/.test(pending.nonce) && typeof pending.expiresAt === 'number' && pending.expiresAt > Date.now() ? pending : null;
  } catch { return null; }
}
function clearPendingGoogleFlow() { try { sessionStorage.removeItem(GOOGLE_FLOW_KEY); } catch { /* unavailable */ } }
function makeBrowserNonce(): string {
  const bytes = new Uint8Array(32); window.crypto.getRandomValues(bytes);
  return Array.from(bytes, value => value.toString(16).padStart(2,'0')).join('');
}

let warmupStarted = false;
export function warmSignInService(): void {
  if (DEV_AUTH || warmupStarted || hasGoogleAuthCallback()) return;
  warmupStarted = true;
  // Wake the existing API while the person decides how to sign in.
  void fetchForSignIn(`${API_BASE}/api/health`, { cache: 'no-store' }).catch(() => undefined);
}

export async function verifyGoogleAuthToken(token: string, legacy = false): Promise<AuthResult> {
  // Compatibility only with the older Render server during the coordinated rollout.
  // The legacy server already has a bearer-aware /me endpoint; never send a token in a verification query.
  const url = `${API_BASE}${legacy ? '/api/auth/me' : '/api/auth/google/verify'}`;
  const response = await fetchForSignIn(url, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
  if (!response.ok) throw new Error('Google sign-in verification failed. Please try again.');
  const data = await response.json();
  if (typeof data.user?.id !== 'string' || !data.user.id) throw new Error('Google sign-in verification did not return an account');
  return { token, user: data.user };
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  clearPendingGoogleFlow();
  clearGuestChatDraft();
  try { sessionStorage.removeItem('sumitomo.chatgpt-consent.v1'); } catch { /* unavailable */ }
}

export async function signInWithApple(): Promise<AuthResult> {
  if (DEV_AUTH) {
    return devLogin();
  }

  const { SignInWithApple } = await import('@capacitor-community/apple-sign-in');
  
  const result = await SignInWithApple.authorize({
    clientId: 'com.kotolift.app',
    redirectURI: 'https://kotolift.app/callback',
    scopes: 'email name'
  });

  const responseData = result.response;

  if (!responseData.identityToken) {
    throw new Error('No identity token received from Apple');
  }

  const response = await fetch(`${API_BASE}/api/auth/apple`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      identityToken: responseData.identityToken,
      authorizationCode: responseData.authorizationCode,
      user: responseData.user ? {
        id: responseData.user,
        email: responseData.email,
        fullName: `${responseData.givenName || ''} ${responseData.familyName || ''}`.trim()
      } : undefined
    })
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Authentication failed' }));
    throw new Error(error.error || 'Authentication failed');
  }

  const authResult: AuthResult = await response.json();
  storeAuth(authResult);
  return authResult;
}

export async function signInWithEmail(email: string, password: string, rememberMe?: boolean): Promise<AuthResult> {
  if (DEV_AUTH) {
    return devLogin();
  }

  const response = await fetch(`${API_BASE}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ email, password, rememberMe })
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Login failed' }));
    throw new Error(error.error || 'Login failed');
  }

  const authResult: AuthResult = await response.json();
  storeAuth(authResult);
  return authResult;
}

export async function registerWithEmail(email: string, password: string, name?: string, rememberMe?: boolean): Promise<AuthResult> {
  if (DEV_AUTH) {
    return devLogin();
  }

  const response = await fetch(`${API_BASE}/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ email, password, name, rememberMe })
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Registration failed' }));
    throw new Error(error.error || 'Registration failed');
  }

  const authResult: AuthResult = await response.json();
  storeAuth(authResult);
  return authResult;
}

export async function signInWithGoogle(): Promise<AuthResult | null> {
  if (DEV_AUTH) return devLogin();
  const { params, fromFragment } = callbackParams();
  const redirectToken = params.get('auth_token');
  const redirectError = params.get('auth_error');
  if (redirectError || redirectToken) {
    const pending = readPendingGoogleFlow();
    const state = params.get('auth_state');
    // Remove credentials before verification and consume this one-time browser flow.
    clearGoogleCallback(); clearPendingGoogleFlow();
    if (redirectError) {
      if (redirectError === 'access_denied' && (!pending?.bound || state === pending.nonce)) throw new Error('Google sign in was cancelled. You can try again.');
      if (redirectError === 'link_required' && pending?.bound && state === pending.nonce) throw new Error('This email already has an account. Sign in with email until Google linking is verified.');
      throw new Error('Google sign in could not be completed. Please try again.');
    }
    if (!redirectToken || !pending || (pending.bound && (!fromFragment || state !== pending.nonce)) || (!pending.bound && (fromFragment || state !== null))) {
      throw new Error('Google sign-in expired or did not match this tab. Please try again.');
    }
    const result = await verifyGoogleAuthToken(redirectToken, !pending.bound);
    storeAuth(result);
    return result;
  }

  // Native Google requires its own platform callback/deep link. Never accept a
  // cross-window token from an unrelated web origin. Installed web PWAs use the web flow.
  if (Capacitor.isNativePlatform()) throw new Error('Use the web app, Apple or email to sign in on this device.');
  clearPendingGoogleFlow();
  const nonce = makeBrowserNonce();
  const response = await fetchForSignIn(`${API_BASE}/api/auth/google`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nonce }),
  });
  if (!response.ok) throw new Error('Failed to start Google sign in. Please try again.');
  const { authUrl, stateBound } = await response.json();
  const destination = new URL(authUrl);
  if (destination.protocol !== 'https:' || destination.hostname !== 'accounts.google.com') throw new Error('The sign-in service returned an invalid Google address. Please try again.');
  // The legacy backend doesn't bind state yet; require an initiated, expiring tab
  // even during that brief rollout. Once both are deployed, only state-bound flows work.
  try { sessionStorage.setItem(GOOGLE_FLOW_KEY, JSON.stringify({ nonce, bound: stateBound === true, expiresAt: Date.now() + 10 * 60_000 })); }
  catch { throw new Error('This browser cannot start a private sign-in session. Please try again.'); }
  window.location.assign(destination.href);
  return null;
}

export async function devLogin(): Promise<AuthResult> {
  const devToken = 'dev-token-' + Date.now();
  const devUser: User = {
    id: 'dev-user',
    name: 'Dev User',
    isDev: true
  };
  
  storeAuth({ token: devToken, user: devUser });
  return { token: devToken, user: devUser };
}

export function getAuthHeaders(): HeadersInit {
  const token = getStoredToken();
  if (token) {
    return {
      'Authorization': `Bearer ${token}`
    };
  }
  return {};
}

export async function signOut(): Promise<void> {
  clearAuth();
}
