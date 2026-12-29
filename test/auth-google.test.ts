// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getStoredUser, signInWithGoogle, verifyGoogleAuthToken } from '../src/services/auth';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installMemoryStorage(): void {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
    clear: () => values.clear(),
  };
  Object.defineProperty(window, 'localStorage', { value: storage, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
}

describe('Google auth verification', () => {
  beforeEach(() => {
    installMemoryStorage();
    localStorage.clear();
    window.history.replaceState({}, document.title, '/');
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('returns the authenticated token subject from the verification endpoint', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({
      token: 'session-token',
      user: { id: 'real-google-user-id', email: 'user@example.com', name: 'User' },
    }));

    const result = await verifyGoogleAuthToken('session-token');

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/auth/google/verify?token=session-token'), expect.objectContaining({signal: expect.anything()}));
    expect(result?.user.id).toBe('real-google-user-id');
  });

  it('stores the verified user id for redirect fallback instead of generating a google timestamp id', async () => {
    window.history.replaceState({}, document.title, '/?auth_token=session-token&auth_name=Fallback&auth_email=fallback@example.com');
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({
      token: 'session-token',
      user: { id: 'real-google-user-id', email: 'user@example.com', name: 'User' },
    }));

    const result = await signInWithGoogle();

    expect(result?.user.id).toBe('real-google-user-id');
    expect(getStoredUser()?.id).toBe('real-google-user-id');
    expect(getStoredUser()?.id).not.toMatch(/^google-\d+$/);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/auth/google/verify?token=session-token'), expect.objectContaining({signal: expect.anything()}));
  });

  it('clears a cancelled Google callback without making a verification request', async () => {
    window.history.replaceState({}, document.title, '/?auth_error=access_denied&other=keep#top');
    await expect(signInWithGoogle()).rejects.toThrow('Google sign in was cancelled');
    expect(fetch).not.toHaveBeenCalled();
    expect(window.location.search).toBe('?other=keep');
    expect(window.location.hash).toBe('#top');
  });

  it('rejects a response pointing to anything other than the secure Google login origin', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({authUrl:'https://example.com/not-google'}));
    await expect(signInWithGoogle()).rejects.toThrow('invalid Google address');
  });

  it('times out a stalled verification rather than leaving the spinner running indefinitely', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(fetch).mockImplementationOnce((_url, options) => new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      }));
      const assertion = expect(verifyGoogleAuthToken('session-token')).rejects.toThrow('taking too long');
      await vi.advanceTimersByTimeAsync(75_000);
      await assertion;
    } finally { vi.useRealTimers(); }
  });

});
