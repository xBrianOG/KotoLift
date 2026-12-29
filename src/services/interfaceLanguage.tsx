import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { japaneseMessages } from './japaneseMessages';

// A display preference only. Keep it separate from study languages, review directions,
// sync payloads and server data. Each signed-in account on this device gets its own choice.
export type InterfaceLanguage = 'en' | 'ja';
type Interpolation = Record<string, string | number>;
const key = (ownerId: string) => `sumitomo.interface-language.v1:${ownerId}`;
const guestKey = 'sumitomo.guest-interface-language.v1';
export function readInterfaceLanguage(ownerId?: string): InterfaceLanguage {
  try {
    // An explicit choice on the sign-in screen is device-local and survives an OAuth redirect.
    // It never replaces an existing account's preference or copies preferences between accounts.
    const accountChoice = ownerId ? localStorage.getItem(key(ownerId)) : null;
    if (accountChoice === 'en' || accountChoice === 'ja') return accountChoice;
    return localStorage.getItem(guestKey) === 'ja' ? 'ja' : 'en';
  }
  catch { return 'en'; }
}
export function persistInterfaceLanguage(ownerId: string | undefined, language: InterfaceLanguage) {
  try { localStorage.setItem(ownerId ? key(ownerId) : guestKey, language); } catch { /* still usable for this visit */ }
}
export function translate(language: InterfaceLanguage, message: string, values?: Interpolation): string {
  const localized = language === 'ja' && Object.prototype.hasOwnProperty.call(japaneseMessages, message) ? japaneseMessages[message] : message;
  return localized.replace(/\{(\w+)\}/g, (original, name: string) => values && Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : original);
}
export function translateInterfaceError(language: InterfaceLanguage, message: string, fallback: string): string {
  if (language === 'en') return message;
  return Object.prototype.hasOwnProperty.call(japaneseMessages, message) ? translate(language, message) : translate(language, fallback);
}
type InterfaceContextValue = {
  language: InterfaceLanguage;
  setLanguage: (language: InterfaceLanguage) => void;
  t: (message: string, values?: Interpolation) => string;
};
const InterfaceContext = createContext<InterfaceContextValue>({ language: 'en', setLanguage: () => {}, t: (message, values) => translate('en', message, values) });
export const useInterfaceLanguage = () => useContext(InterfaceContext);
export function InterfaceLanguageProvider({ ownerId, children }: { ownerId?: string; children: ReactNode }) {
  // The key changes when the account changes, so an account's language cannot flash into another account.
  return <ScopedInterfaceLanguageProvider key={ownerId ?? 'guest'} ownerId={ownerId}>{children}</ScopedInterfaceLanguageProvider>;
}
function ScopedInterfaceLanguageProvider({ ownerId, children }: { ownerId?: string; children: ReactNode }) {
  const [language, updateLanguage] = useState<InterfaceLanguage>(() => readInterfaceLanguage(ownerId));
  // Snapshot the initial device default for a newly used account; changing the
  // guest sign-in language later must not change an account's interface.
  useEffect(() => { if (ownerId) persistInterfaceLanguage(ownerId, language); }, [ownerId, language]);
  const setLanguage = useCallback((next: InterfaceLanguage) => { persistInterfaceLanguage(ownerId, next); updateLanguage(next); }, [ownerId]);
  useEffect(() => { const original = document.documentElement.lang; document.documentElement.lang = language; return () => { document.documentElement.lang = original; }; }, [language]);
  const t = useCallback((message: string, values?: Interpolation) => translate(language, message, values), [language]);
  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <InterfaceContext.Provider value={value}>{children}</InterfaceContext.Provider>;
}
