import { useState, useEffect, useRef, useCallback } from 'react';
import { signInWithEmail, registerWithEmail, isDevMode, devLogin, signInWithGoogle, hasGoogleAuthCallback, warmSignInService } from '../services/auth';
import { ArrowRight, Loader2 } from 'lucide-react';
import { translateInterfaceError, useInterfaceLanguage } from '../services/interfaceLanguage';
import { LegalLinks } from './LegalLinks';
import { ChatCardNotice } from './ChatCardDraftDialog';
import type { ChatImportNotice } from '../services/useChatCardImport';

interface LoginScreenProps {
  onLogin: () => void;
  pendingChatDraft?: boolean;
  onDismissChatDraft?: ()=>void;
  chatNotice?: ChatImportNotice|null;
  onCloseChatNotice?: ()=>void;
  pendingChatgptConnection?: boolean;
  onDismissChatgptConnection?: ()=>void;
}

export function LoginScreen({ onLogin, pendingChatDraft, onDismissChatDraft, chatNotice, onCloseChatNotice, pendingChatgptConnection, onDismissChatgptConnection }: LoginScreenProps) {
  const { language, setLanguage, t } = useInterfaceLanguage();
  const [loading, setLoading] = useState(false);
  const [googlePhase, setGooglePhase] = useState<"connecting" | "finishing" | "redirecting" | null>(null);
  const [slow, setSlow] = useState(false);
  const callbackStarted = useRef(false);
  const busy = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [showEmailForm, setShowEmailForm] = useState<'login' | 'register' | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [rememberMe, setRememberMe] = useState(false);

  const handleGoogleSignIn = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setSlow(false);
    setError(null);
    setGooglePhase(hasGoogleAuthCallback() ? 'finishing' : 'connecting');
    let redirecting = false;
    try {
      const result = await signInWithGoogle();
      if (result) onLogin();
      else { redirecting = true; setGooglePhase('redirecting'); }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign in failed';
      setError(message);
    } finally {
      if (!redirecting) { busy.current = false; setLoading(false); setGooglePhase(null); }
    }
  }, [onLogin]);

  useEffect(() => {
    if (isDevMode()) {
      devLogin().then(onLogin).catch(console.error);
      return;
    }
    if (hasGoogleAuthCallback() && !callbackStarted.current) {
      callbackStarted.current = true;
      void handleGoogleSignIn();
    } else if (!callbackStarted.current) warmSignInService();
  }, [onLogin, handleGoogleSignIn]);

  useEffect(() => {
    if (!googlePhase) return;
    const timer = window.setTimeout(() => setSlow(true), 3000);
    return () => window.clearTimeout(timer);
  }, [googlePhase]);

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) { busy.current = false; setLoading(false); setGooglePhase(null); setSlow(false); }
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (showEmailForm === 'register') {
        await registerWithEmail(email, password, name || undefined, rememberMe);
      } else {
        await signInWithEmail(email, password, rememberMe);
      }
      onLogin();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication failed';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div 
      className="screen animate-fade-in" 
      style={{ 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center',
        minHeight: '100vh',
        padding: 'var(--space-xl)',
        paddingTop: 'calc(env(safe-area-inset-top) + var(--space-xl))',
        paddingBottom: 'calc(env(safe-area-inset-bottom) + var(--space-xl))'
      }}
    >
      <div style={{ width: '100%', maxWidth: 400 }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-2xl)' }}>
          <img src="/assets/sumitomo-logo-v2.webp" alt="" aria-hidden="true" width={76} height={68} style={{display:'block',objectFit:'contain',margin:'0 auto var(--space-sm)'}} />
          <h1 style={{ 
            fontSize: 'var(--font-3xl)', 
            fontWeight: 700, 
            marginBottom: 'var(--space-sm)',
            letterSpacing: -0.5,
            color: 'var(--text)'
          }}>
            住友勉強
          </h1>
          <p style={{ 
            color: 'var(--text-secondary)', 
            fontSize: 'var(--font-base)' 
          }}>
            {t('Learn with multilingual flashcards')}
          </p>
          <div style={{ marginTop: 'var(--space-md)' }}>
            <button type="button" className="btn btn-subtle" aria-label={t(language === 'en' ? 'Switch to Japanese' : 'Switch to English')} onClick={() => setLanguage(language === 'en' ? 'ja' : 'en')} lang={language === 'en' ? 'ja' : 'en'}>
              {language === 'en' ? '日本語' : 'English'}
            </button>
          </div>
        </div>

        {pendingChatgptConnection&&<div className="chat-import-notice" role="status"><p>{t("Sign in to choose which Sumitomo Benkyō account to connect to ChatGPT.")}</p><button className="btn btn-subtle" onClick={onDismissChatgptConnection}>{t("Cancel")}</button></div>}
        {pendingChatDraft&&<div className="chat-import-notice" role="status">
          <p>{t('A ChatGPT card draft is ready. Sign in to review it; nothing has been saved.')}</p>
          <button type="button" className="btn btn-subtle" onClick={onDismissChatDraft}>{t('Discard draft')}</button>
        </div>}
        {chatNotice&&onCloseChatNotice&&<ChatCardNotice notice={chatNotice} onClose={onCloseChatNotice}/>}
        {/* Login Card */}
        <div 
          className="card"
          style={{ 
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            padding: 'var(--space-xl)'
          }}
        >
          {!showEmailForm ? (
            <>
              {/* Google Sign In */}
              <button
                onClick={handleGoogleSignIn}
                aria-busy={loading}
                disabled={loading}
                className="btn btn-secondary btn-full"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 'var(--space-sm)',
                  padding: '14px 24px',
                  fontSize: 'var(--font-base)',
                  fontWeight: 500,
                  marginBottom: 'var(--space-lg)'
                }}
              >
                {loading ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                )}
                {t(googlePhase === "finishing" ? "Signing you in…" : googlePhase === "redirecting" ? "Opening Google…" : googlePhase ? "Connecting to Google…" : "Continue with Google")}
              </button>

              {googlePhase && slow && <p className="login-progress" role="status">{t('The sign-in service may be waking up. Please wait a moment.')}</p>}

              {/* Divider */}
              <div style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: 'var(--space-md)',
                marginBottom: 'var(--space-lg)'
              }}>
                <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
                <span style={{ fontSize: 'var(--font-sm)', color: 'var(--text-tertiary)' }}>{t('or')}</span>
                <div style={{ flex: 1, height: 1, background: 'var(--border)' }} />
              </div>

              {/* Email/Password Link */}
              <button
                onClick={() => setShowEmailForm('login')}
                disabled={loading}
                className="btn btn-primary btn-full"
                style={{
                  padding: '14px 24px',
                  fontSize: 'var(--font-base)',
                  fontWeight: 500
                }}
              >
                {t('Continue with Email')}
              </button>
            </>
          ) : (
            <form onSubmit={handleEmailSubmit}>
              <h2 style={{ 
                fontSize: 'var(--font-xl)', 
                fontWeight: 600, 
                marginBottom: 'var(--space-lg)',
                textAlign: 'center',
                color: 'var(--text)'
              }}>
                {t(showEmailForm === 'register' ? 'Create Account' : 'Welcome Back')}
              </h2>

              {showEmailForm === 'register' && (
                <div className="mb-md">
                  <input
                    type="text"
                    placeholder={t('Name (optional)')} aria-label={t('Name (optional)')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="input"
                  />
                </div>
              )}

              <div className="mb-md">
                <input
                  type="email"
                  placeholder={t('Email')} aria-label={t('Email')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="input"
                />
              </div>

              <div className="mb-lg">
                <input
                  type="password"
                  placeholder={t('Password')} aria-label={t('Password')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                  className="input"
                />
              </div>

              <label 
                className="flex-center gap-sm mb-lg cursor-pointer" 
                style={{ justifyContent: 'flex-start', marginBottom: 'var(--space-lg)' }}
              >
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="checkbox"
                />
                <span style={{ fontSize: 'var(--font-sm)', color: 'var(--text-secondary)' }}>
                  {t('Remember me')}
                </span>
              </label>

              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary btn-full"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 'var(--space-sm)'
                }}
              >
                {loading ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <>
                    {t(showEmailForm === 'register' ? 'Create Account' : 'Sign In')}
                    <ArrowRight size={18} />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => { setShowEmailForm(null); setError(null); }}
                className="btn btn-subtle btn-full mt-md"
              >
                {t('Back')}
              </button>

              {showEmailForm === 'login' && (
                <p style={{ marginTop: 'var(--space-md)', textAlign: 'center', fontSize: 'var(--font-sm)', color: 'var(--text-secondary)' }}>
                  {t("Don't have an account?")}{' '}
                  <button
                    type="button"
                    onClick={() => { setShowEmailForm('register'); setError(null); }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--primary)',
                      cursor: 'pointer',
                      fontSize: 'var(--font-sm)',
                      textDecoration: 'underline',
                      padding: 0
                    }}
                  >
                    {t('Sign up')}
                  </button>
                </p>
              )}
            </form>
          )}

          {error && (
            <div 
              className="mt-md" role="alert"
              style={{ 
                padding: 'var(--space-sm) var(--space-md)',
                background: 'var(--danger-light)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--danger)',
                fontSize: 'var(--font-sm)',
                textAlign: 'center'
              }}
            >
              {translateInterfaceError(language, error, 'Authentication failed')}
            </div>
          )}
        </div>

        {/* Back to options (when in email form) */}
        {showEmailForm && (
          <button
            onClick={() => { setShowEmailForm(null); setError(null); }}
            style={{
              display: 'block',
              width: '100%',
              marginTop: 'var(--space-lg)',
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              fontSize: 'var(--font-sm)',
              cursor: 'pointer',
              textAlign: 'center'
            }}
          >
            {t('← Back to other options')}
          </button>
        )}
        <LegalLinks />
      </div>
    </div>
  );
}
