import { useState, useEffect } from "react";
import type { FormEvent } from "react";
import type { ExplainResponse, TatoebaExample } from "../types";
import { normalizeExplainResponse } from "../utils/explainAdapter";
import { Accordion } from "./Accordion";
import {getAuthHeaders} from "../services/auth";
import { translateInterfaceError, useInterfaceLanguage } from "../services/interfaceLanguage";

const API_BASE = import.meta.env.VITE_API_BASE || "https://kotolift.onrender.com";
const API_URL = `${API_BASE}/api/explain`;
const REGENERATE_URL = `${API_BASE}/api/regenerate-examples`;

const log = (...args: unknown[]) => {
  if (import.meta.env.DEV) {
    console.log(...args);
  }
};
const logError = (...args: unknown[]) => {
  if (import.meta.env.DEV) {
    console.error(...args);
  }
};

const LANG_LABELS: Record<string, string> = {
  ja: 'Japanese',
  en: 'English',
  es: 'Spanish'
};

export function ExplainScreen({ initialSentence }: { initialSentence?: string } = {}) {
  const { language, t } = useInterfaceLanguage();
  const [sentence, setSentence] = useState<string>(initialSentence ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExplainResponse | null>(null);
  const [cardAdded, setCardAdded] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);

  const [cardJa, setCardJa] = useState("");
  const [cardEn, setCardEn] = useState("");
  const [cardEs, setCardEs] = useState("");
  const [cardTags, setCardTags] = useState("");

  const [includeJa, setIncludeJa] = useState(true);
  const [includeEn, setIncludeEn] = useState(true);
  const [includeEs, setIncludeEs] = useState(true);

  const [addedExamples, setAddedExamples] = useState<Set<number>>(new Set());
  const [addingExampleIdx, setAddingExampleIdx] = useState<number | null>(null);
  const [exampleError, setExampleError] = useState<string | null>(null);
  const [regenerating, setRegenerating] = useState(false);

  useEffect(() => {
    if (initialSentence) setSentence(initialSentence);
    try {
      const raw = localStorage.getItem('explain.initial');
      if (!initialSentence && raw) {
        const payload = JSON.parse(raw);
        if (payload?.sentence) setSentence(payload.sentence);
      }
    } catch {
      // ignore
    }
    localStorage.removeItem('explain.initial');
  }, [initialSentence]);

  useEffect(() => {
    if (result?.translations) {
      setCardJa(result.translations.ja || "");
      setCardEn(result.translations.en || "");
      setCardEs(result.translations.es || "");
      setCardTags(result.suggested_flashcard?.tags?.join(", ") || "");
    }
  }, [result]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sentence.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);
    setCardAdded(false);
    setCardError(null);
    setAddedExamples(new Set());
    setAddingExampleIdx(null);
    setExampleError(null);

    log("[ExplainScreen] Starting explain request");
    log("[ExplainScreen] Sentence:", sentence.trim());

    try {
      const requestBody = { sentence: sentence.trim() };
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        let errorDetails = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorData = await response.json();
          if (errorData.error) errorDetails = errorData.error;
        } catch {
          // ignore
        }
        throw new Error(errorDetails);
      }

      const data = await response.json();
      setResult(normalizeExplainResponse(data));
    } catch (err) {
      logError("[ExplainScreen] Error:", err);
      const errorMessage = err instanceof Error ? err.message : "Failed to get explanation";
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleAddAsCard = async () => {
    if (savingCard || cardAdded) return;
    setCardError(null);
    if (selectedCount < 2) {
      setCardError("Please select at least 2 languages for the card");
      return;
    }

    const tags = cardTags.split(",").map(t => t.trim()).filter(Boolean);

    let front = cardJa.trim();
    let sourceLang = 'ja';
    let jaText = "";
    let enText = "";
    let esText = "";

    if (result?.detected_language === 'ja' || (includeJa && !includeEn && !includeEs)) {
      front = cardJa.trim();
      sourceLang = 'ja';
      jaText = includeJa ? cardJa.trim() : "";
      enText = includeEn ? cardEn.trim() : "";
      esText = includeEs ? cardEs.trim() : "";
    } else if (result?.detected_language === 'en' || (includeEn && !includeJa)) {
      front = cardEn.trim();
      sourceLang = 'en';
      jaText = includeJa ? cardJa.trim() : "";
      enText = includeEn ? cardEn.trim() : "";
      esText = includeEs ? cardEs.trim() : "";
    } else if (result?.detected_language === 'es' || includeEs) {
      front = cardEs.trim();
      sourceLang = 'es';
      jaText = includeJa ? cardJa.trim() : "";
      enText = includeEn ? cardEn.trim() : "";
      esText = includeEs ? cardEs.trim() : "";
    }

    if (!front) {
      setCardError("Please fill in at least the front language");
      return;
    }

    setSavingCard(true);
    try {
      const { createCard } = await import("../services/cards");
      const { ensureReviewStates } = await import("../services/review");
      const card = await createCard(front, enText, esText, tags, undefined, sourceLang, undefined, undefined, undefined, jaText);
      await ensureReviewStates(card);
      setCardAdded(true);
    } catch (err) {
      setCardError(err instanceof Error ? err.message : 'Failed to add card');
    } finally { setSavingCard(false); }
  };

  const handleAddExampleAsCard = async (example: TatoebaExample, idx: number) => {
    if (!result) return;
    if (addingExampleIdx !== null || addedExamples.has(idx)) return;

    setExampleError(null);
    setAddingExampleIdx(idx);
    try {
      const { createCard } = await import('../services/cards');
      const { ensureReviewStates } = await import('../services/review');

      const sourceLang = result.detected_language;
      const sourceText =
        sourceLang === 'ja' ? example.ja :
        sourceLang === 'en' ? example.en :
                              example.es;
      if (!sourceText) {
        setExampleError('Example has no source-language text');
        return;
      }

      const baseTags = result.suggested_flashcard?.tags ?? [];
      const tags = [...baseTags, 'from-explain'];

      const card = await createCard(
        sourceText,
        example.en,
        example.es,
        tags,
        undefined,
        sourceLang,
        undefined, undefined, undefined,
        example.ja,
      );
      await ensureReviewStates(card);
      setAddedExamples((prev) => {
        const next = new Set(prev);
        next.add(idx);
        return next;
      });
    } catch (e) {
      setExampleError(e instanceof Error ? e.message : 'Failed to add card');
    } finally {
      setAddingExampleIdx(null);
    }
  };

  const handleRegenerateExamples = async () => {
    if (!result || regenerating) return;
    setRegenerating(true);
    setExampleError(null);
    try {
      const response = await fetch(REGENERATE_URL, {
        method: 'POST',
        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sentence: sentence.trim(),
          detected_language: result.detected_language,
          translations: result.translations,
          current_examples: result.examples ?? [],
        }),
      });
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.error || `HTTP ${response.status}`);
      }
      const data = await response.json();
      const next = Array.isArray(data.examples) ? data.examples : [];
      if (next.length === 0) throw new Error('No examples returned');
      setResult({ ...result, examples: next });
      setAddedExamples(new Set());
    } catch (e) {
      setExampleError(e instanceof Error ? e.message : 'Failed to regenerate');
    } finally {
      setRegenerating(false);
    }
  };

  const selectedCount = [includeJa, includeEn, includeEs].filter(Boolean).length;

  return (
    <div className="screen animate-fade-in" style={{ paddingBottom: 'calc(80px + env(safe-area-inset-bottom))' }}>
      <form onSubmit={handleSubmit}>
        <div className="card mb-lg">
          <textarea
            value={sentence}
            onChange={(e) => setSentence(e.target.value)}
            placeholder={t('Enter a sentence in Japanese, English, or Spanish...')} aria-label={t('Enter a sentence in Japanese, English, or Spanish...')}
            rows={4}
            className="mb-lg"
            maxLength={500}
          />

          <button
            type="submit"
            className="btn btn-primary btn-full" aria-busy={loading}
            disabled={loading || !sentence.trim()}
          >
            {t(loading ? "Explaining..." : "Explain")}
          </button>
        </div>
      </form>

      {error && (
        <div className="card mb-lg" style={{ background: "var(--danger)", color: 'white', borderColor: 'var(--danger-hover)' }}>
          <p className="font-semibold">{translateInterfaceError(language, error, 'Failed to get explanation')}</p>
          <p className="text-sm mt-sm" style={{ opacity: 0.9 }}>
            {t("Make sure you're online and the API is configured.")}
          </p>
        </div>
      )}

      {result && (
        <div className="animate-slide-down delay-200">
          {result.detected_language && (
            <div className="card mb-lg" style={{ background: 'var(--accent-light)', borderColor: 'var(--accent)' }}>
              <p className="text-sm text-accent">
                {t('Detected language: {language}', { language: t(LANG_LABELS[result.detected_language] || result.detected_language.toUpperCase()) })}
              </p>
            </div>
          )}

          <Accordion title={t('Translations')}>
            <p className="mb-sm"><span className="lang-badge border-none mr-sm">JA</span> {result.translations?.ja}</p>
            <p className="mb-sm"><span className="lang-badge border-none mr-sm">EN</span> {result.translations?.en}</p>
            <p><span className="lang-badge border-none mr-sm">ES</span> {result.translations?.es}</p>
          </Accordion>

          {result.naturalness && (
            <Accordion title={t('Naturalness')}>
              <p className="font-semibold mb-xs text-primary">{t('Score: {score}/5', { score: result.naturalness.score_1_to_5 })}</p>
              <p className="text-secondary">{result.naturalness.comment}</p>
            </Accordion>
          )}

          <Accordion title={t('Grammar Points')}>
            {result.grammar_points?.length > 0 && (
              <div className="flex-col gap-lg">
                {result.grammar_points.map((point, i) => (
                  <div key={i}>
                    <p className="font-semibold text-primary mb-xs">{point.title}</p>
                    <p className="text-secondary mb-xs">{point.explanation}</p>
                    <p className="text-accent italic text-sm">"{point.example}"</p>
                  </div>
                ))}
              </div>
            )}
          </Accordion>

          <Accordion title={t('Vocabulary')}>
            {result.vocabulary?.length > 0 && (
              <div className="flex-col gap-md">
                {result.vocabulary.map((vocab, i) => (
                  <div key={i}>
                    <span className="font-semibold text-primary">{vocab.term}</span>
                    <span className="text-secondary"> - {vocab.meaning}</span>
                    {vocab.notes && <p className="text-sm mt-xs text-tertiary">{vocab.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </Accordion>

          <Accordion title={t('Alternatives')}>
            <div className="flex-col gap-lg">
              {result.alternatives?.map((alt, i) => (
                <div key={i}>
                  <span className="lang-badge text-xs mb-sm">{['neutral', 'casual', 'formal'].includes(alt.tone) ? t(alt.tone) : alt.tone}</span>
                  <p className="mb-xs"><span className="lang-badge text-xs mr-sm border-none bg-surface">JA</span> {alt.ja}</p>
                  <p className="mb-xs"><span className="lang-badge text-xs mr-sm border-none bg-surface">EN</span> {alt.en}</p>
                  <p><span className="lang-badge text-xs mr-sm border-none bg-surface">ES</span> {alt.es}</p>
                </div>
              ))}
            </div>
          </Accordion>

          <Accordion title={result.examples?.length ? t('Examples ({count})', { count: result.examples.length }) : t('Examples')}>
            {result.examples?.length && (
              <div className="flex-center" style={{ justifyContent: 'flex-end', marginBottom: 'var(--space-sm)' }}>
                <button
                  type="button"
                  onClick={handleRegenerateExamples}
                  disabled={regenerating}
                  className="btn btn-subtle"
                  style={{ padding: 'var(--space-xs) var(--space-sm)', fontSize: 'var(--font-sm)' }}
                  title={t('Generate a fresh set of example sentences')}
                >
                  {t(regenerating ? 'Regenerating…' : '↻ Regenerate')}
                </button>
              </div>
            )}
            {result.examples?.length ? (
              <div className="flex-col gap-lg">
                {result.examples.map((ex, i) => {
                  const isAdded = addedExamples.has(i);
                  const isAdding = addingExampleIdx === i;
                  return (
                    <div key={i} className="flex-col gap-xs" style={{ paddingBottom: 'var(--space-sm)', borderBottom: i < result.examples!.length - 1 ? '1px solid var(--border)' : 'none' }}>
                      <p className="mb-xs"><span className="lang-badge text-xs mr-sm border-none bg-surface">JA</span> {ex.ja || '—'}</p>
                      <p className="mb-xs"><span className="lang-badge text-xs mr-sm border-none bg-surface">EN</span> {ex.en || '—'}</p>
                      <p><span className="lang-badge text-xs mr-sm border-none bg-surface">ES</span> {ex.es || '—'}</p>
                      <div className="flex-center" style={{ justifyContent: 'flex-end', marginTop: 'var(--space-xs)' }}>
                        <button
                          type="button"
                          onClick={() => handleAddExampleAsCard(ex, i)}
                          disabled={isAdded || isAdding || addingExampleIdx !== null}
                          className={`btn ${isAdded ? 'btn-secondary' : 'btn-success'}`}
                          style={{ padding: 'var(--space-xs) var(--space-sm)', fontSize: 'var(--font-sm)' }}
                        >
                          {t(isAdded ? '✓ Added' : isAdding ? 'Adding…' : 'Add as Card')}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {exampleError && (
                  <p className="text-sm" style={{ color: 'var(--danger)' }}>{translateInterfaceError(language, exampleError, 'Unable to update examples. Please try again.')}</p>
                )}
              </div>
            ) : (
              <p className="text-secondary text-sm">{t('No examples found for this word.')}</p>
            )}
          </Accordion>

          <Accordion title={t('Mistakes')}>
            {result.mistakes?.length > 0 ? (
              <ul className="text-secondary pl-lg">
                {result.mistakes.map((mistake, i) => (
                  <li key={i} className="mb-xs">{mistake}</li>
                ))}
              </ul>
            ) : <p className="text-secondary text-sm">{t('No mistakes found!')}</p>}
          </Accordion>

          <div className="card mt-xl" style={{ border: "2px solid var(--accent)", background: 'var(--accent-light)' }}>
            <h3 className="font-bold text-lg mb-md text-accent-hover">{t('Create Flashcard')}</h3>
            <p className="text-sm text-secondary mb-md">{t('Select at least 2 languages for your card:')}</p>

            <div className="flex gap-md mb-md flex-wrap">
              <label className="flex-center gap-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeJa}
                  onChange={(e) => setIncludeJa(e.target.checked)}
                  className="checkbox"
                />
                <span className="lang-badge">JA</span>
              </label>
              <label className="flex-center gap-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeEn}
                  onChange={(e) => setIncludeEn(e.target.checked)}
                  className="checkbox"
                />
                <span className="lang-badge">EN</span>
              </label>
              <label className="flex-center gap-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeEs}
                  onChange={(e) => setIncludeEs(e.target.checked)}
                  className="checkbox"
                />
                <span className="lang-badge">ES</span>
              </label>
            </div>

            {selectedCount < 2 && (
              <p className="text-sm text-danger mb-md">{t('Please select at least 2 languages')}</p>
            )}

            {includeJa && (
              <div className="mb-sm">
                <label className="text-sm text-secondary block mb-xs">{t('Japanese')}</label>
                <input
                  type="text"
                  value={cardJa}
                  onChange={(e) => setCardJa(e.target.value)}
                  className="input"
                  placeholder={t('Japanese text')} aria-label={t('Japanese text')}
                />
              </div>
            )}
            {includeEn && (
              <div className="mb-sm">
                <label className="text-sm text-secondary block mb-xs">{t('English')}</label>
                <input
                  type="text"
                  value={cardEn}
                  onChange={(e) => setCardEn(e.target.value)}
                  className="input"
                  placeholder={t('English text')} aria-label={t('English text')}
                />
              </div>
            )}
            {includeEs && (
              <div className="mb-sm">
                <label className="text-sm text-secondary block mb-xs">{t('Spanish')}</label>
                <input
                  type="text"
                  value={cardEs}
                  onChange={(e) => setCardEs(e.target.value)}
                  className="input"
                  placeholder={t('Spanish text')} aria-label={t('Spanish text')}
                />
              </div>
            )}

            <div className="mb-md">
              <label className="text-sm text-secondary block mb-xs">{t('Tags (comma separated)')}</label>
              <input
                type="text"
                value={cardTags}
                onChange={(e) => setCardTags(e.target.value)}
                className="input"
                placeholder={t('grammar, vocabulary')} aria-label={t('Tags (comma separated)')}
              />
            </div>

            {cardError && <p role="alert" className="text-sm text-danger mb-md">{translateInterfaceError(language, cardError, 'Failed to add card')}</p>}
            <button
              className={`btn btn-full ${cardAdded ? 'btn-secondary' : 'btn-success'}`}
              onClick={handleAddAsCard}
              disabled={savingCard || cardAdded || selectedCount < 2}
            >
              {t(cardAdded ? '✓ Card Added' : savingCard ? 'Saving…' : 'Add Card')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}