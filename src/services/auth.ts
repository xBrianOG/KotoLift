import { Capacitor } from '@capacitor/core';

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

export function hasGoogleAuthCallback(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.has('auth_token') || params.has('auth_error');
}

function clearGoogleCallback(): void {
  const url = new URL(window.location.href);
  ['auth_token', 'auth_error', 'auth_name', 'auth_email'].forEach(key => url.searchParams.delete(key));
  window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
}

let warmupStarted = false;
export function warmSignInService(): void {
  if (DEV_AUTH || warmupStarted || hasGoogleAuthCallback()) return;
  warmupStarted = true;
  // Wake the existing API while the person decides how to sign in.
  void fetchForSignIn(`${API_BASE}/api/health`, { cache: 'no-store' }).catch(() => undefined);
}

export async function verifyGoogleAuthToken(token: string): Promise<AuthResult> {
  const response = await fetchForSignIn(`${API_BASE}/api/auth/google/verify?token=${encodeURIComponent(token)}`);

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Google sign in verification failed' }));
    throw new Error(error.error || 'Google sign in verification failed');
  }

  const authResult: AuthResult = await response.json();
  if (!authResult.user?.id) {
    throw new Error('Google sign in verification did not return a user id');
  }
  return authResult;
}

export function clearAuth(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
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
  if (DEV_AUTH) {
    return devLogin();
  }

  try {
    const urlParams = new URLSearchParams(window.location.search);
    const redirectToken = urlParams.get('auth_token');
    const redirectError = urlParams.get('auth_error');

    if (redirectError) {
      clearGoogleCallback();
      throw new Error(redirectError === "access_denied" ? "Google sign in was cancelled. You can try again." : "Google sign in could not be completed. Please try again.");
    }

    if (redirectToken) {
      const authResult = await verifyGoogleAuthToken(redirectToken);
      clearGoogleCallback();
      storeAuth(authResult);
      return authResult;
    }

    // Get OAuth URL from backend
    const response = await fetchForSignIn(`${API_BASE}/api/auth/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Google sign in failed' }));
      throw new Error(error.error || 'Failed to start Google sign in');
    }

    const { authUrl } = await response.json();
    const destination = new URL(authUrl);
    if (destination.protocol !== 'https:' || destination.hostname !== 'accounts.google.com') {
      throw new Error('The sign-in service returned an invalid Google address. Please try again.');
    }

    // Safari can block a popup opened after an awaited network request. The web
    // callback already supports returning to this same tab, so avoid popups there.
    if (!Capacitor.isNativePlatform()) {
      window.location.assign(destination.href);
      return null;
    }


    // Return a promise that resolves when the user completes auth
    // The frontend should open authUrl in a browser and handle the redirect
    // For now, we'll use a simple approach - open in same window (for web)
    // and check for token in URL after redirect
    
    return new Promise((resolve, reject) => {
      // Open Google OAuth in a popup or redirect
      const width = 500;
      const height = 600;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;
      
      const authWindow = window.open(
        authUrl, 
        'Google Sign In',
        `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`
      );

      if (!authWindow) {
        reject(new Error('Popup blocked. Please allow popups for this site.'));
        return;
      }

      // Listen for messages from the popup
      const checkAuth = setInterval(async () => {
        try {
          if (authWindow.closed) {
            clearInterval(checkAuth);
            // Try to check if there's a token in localStorage (set by the callback)
            const token = localStorage.getItem('google_auth_token');
            const userStr = localStorage.getItem('google_auth_user');
            
            if (token && userStr) {
              localStorage.removeItem('google_auth_token');
              localStorage.removeItem('google_auth_user');
              JSON.parse(userStr);
              verifyGoogleAuthToken(token)
                .then(authResult => {
                  storeAuth(authResult);
                  resolve(authResult);
                })
                .catch(reject);
            } else {
              reject(new Error('Sign in was cancelled'));
            }
          }
        } catch (e) {
          // Cross-origin access - ignore
        }
      }, 500);

      // Also check for token in current URL (fallback for redirect flow)
      const urlParams = new URLSearchParams(window.location.search);
      const token = urlParams.get('auth_token');
      const error = urlParams.get('auth_error');

      if (error) {
        clearInterval(checkAuth);
        authWindow.close();
        reject(new Error(decodeURIComponent(error)));
      }

      if (token) {
        clearInterval(checkAuth);
        authWindow.close();

        verifyGoogleAuthToken(token)
          .then(authResult => {
            window.history.replaceState({}, document.title, window.location.pathname);
            storeAuth(authResult);
            resolve(authResult);
          })
          .catch(reject);
      }
    });
  } catch (err: any) {
    console.error('Google sign in error:', err);
    throw err;
  }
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
