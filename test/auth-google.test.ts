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
    sessionStorage.clear();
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

    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/auth/google/verify'), expect.objectContaining({headers: { Authorization: 'Bearer session-token' }, signal: expect.anything()}));
    expect(result?.user.id).toBe('real-google-user-id');
  });

  it('temporarily preserves an initiated legacy callback while the old backend remains live', async () => {
    sessionStorage.setItem('auth.google.pending.v2', JSON.stringify({nonce:'a'.repeat(64),bound:false,expiresAt:Date.now()+60_000}));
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
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining('/api/auth/me'), expect.objectContaining({headers:{Authorization:'Bearer session-token'},signal: expect.anything()}));
  });

  it('clears a cancelled Google callback without making a verification request', async () => {
    window.history.replaceState({}, document.title, '/?auth_error=access_denied&other=keep#top');
    await expect(signInWithGoogle()).rejects.toThrow('Google sign in was cancelled');
    expect(fetch).not.toHaveBeenCalled();
    expect(window.location.search).toBe('?other=keep');
    expect(window.location.hash).toBe('#top');
    expect(sessionStorage.getItem('auth.google.pending.v2')).toBeNull();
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


  it('consumes a correctly bound return in the original tab without credential query parameters', async () => {
    const nonce = 'b'.repeat(64);
    sessionStorage.setItem('auth.google.pending.v2', JSON.stringify({nonce,bound:true,expiresAt:Date.now()+60_000}));
    window.history.replaceState({}, '', `/?other=keep#auth_token=session-token&auth_state=${nonce}`);
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({user:{id:'fixture-account'}}));
    expect((await signInWithGoogle())?.user.id).toBe('fixture-account');
    expect(getStoredUser()?.id).toBe('fixture-account');
    expect(window.location.search).toBe('?other=keep');
    expect(window.location.hash).toBe('');
    expect(sessionStorage.getItem('auth.google.pending.v2')).toBeNull();
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/google\/verify$/), expect.objectContaining({headers:{Authorization:'Bearer session-token'}}));
  });

  it.each(['missing','expired','mismatch','query','legacy-unsolicited'])('rejects %s callback before verification', async (kind) => {
    const nonce = 'c'.repeat(64);
    if (kind !== 'missing' && kind !== 'legacy-unsolicited') sessionStorage.setItem('auth.google.pending.v2', JSON.stringify({nonce,bound:true,expiresAt:kind==='expired'?Date.now()-1:Date.now()+60_000}));
    if (kind==='query') window.history.replaceState({},'',`/?auth_token=session-token&auth_state=${nonce}`);
    else if (kind==='legacy-unsolicited') window.history.replaceState({},'', '/?auth_token=session-token');
    else window.history.replaceState({},'',`/#auth_token=session-token&auth_state=${kind==='mismatch'?'d'.repeat(64):nonce}`);
    await expect(signInWithGoogle()).rejects.toThrow('did not match');
    expect(fetch).not.toHaveBeenCalled();
    expect(getStoredUser()).toBeNull();
    expect(sessionStorage.getItem('auth.google.pending.v2')).toBeNull();
    expect(window.location.hash).toBe('');
  });

  it('cancels a bound sign-in and allows a new initiation with a fresh nonce', async () => {
    const nonce = 'e'.repeat(64);
    sessionStorage.setItem('auth.google.pending.v2', JSON.stringify({nonce,bound:true,expiresAt:Date.now()+60_000}));
    window.history.replaceState({},'',`/#auth_error=access_denied&auth_state=${nonce}`);
    await expect(signInWithGoogle()).rejects.toThrow('cancelled');
    expect(sessionStorage.getItem('auth.google.pending.v2')).toBeNull();
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({authUrl:'https://example.invalid/',stateBound:true}));
    await expect(signInWithGoogle()).rejects.toThrow('invalid Google address');
    const sent = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
    expect(sent.nonce).toMatch(/^[a-f0-9]{64}$/);
    expect(sent.nonce).not.toBe(nonce);
  });

});
