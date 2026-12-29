// @vitest-environment jsdom
import React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { Card, ReviewState } from '../src/types';

const reviewMocks = vi.hoisted(() => { const load = vi.fn(); return {
  getDueReviewStates: load,
  getMixedReviewStates: vi.fn(),
  getPracticeReviewStates: vi.fn(),
  getMixedPracticeReviewStates: vi.fn(),
  rateReview: vi.fn(),
}; });

vi.mock('../src/services/review', () => reviewMocks);
vi.mock('../src/services/settings', () => ({getLearningSettings:()=>({quizSize:10})}));
vi.mock('../src/services/studySync',()=>({currentStudyOwner:()=> 'test-user'}));
vi.mock('../src/services/cards', () => ({
  isCardAuthError: (error: unknown) => Boolean(error && typeof error === 'object' && (error as { status?: number }).status === 401),
}));
vi.mock('../src/services/auth', () => ({
  clearAuth: vi.fn(),
}));
vi.mock('../src/components/AudioControls', () => ({
  AudioControls: () => <button>Audio</button>,
}));

import { ReviewScreen } from '../src/components/ReviewScreen';

function makeReviewCard(): ReviewState & { card: Card } {
  return {
    id: 'rs-1',
    cardId: 'card-1',
    promptLang: 'ja',
    answerLang: 'en',
    nextReviewAt: Date.now() - 1000,
    intervalDays: 0,
    updatedAt: Date.now() - 1000,
    card: {
      id: 'card-1',
      sourceText: '猫',
      sourceLang: 'ja',
      translations: { ja: '猫', en: 'cat' },
      tags: [],
      createdAt: Date.now(),
    },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function renderReview(onNavigateHome?: () => void, backLabel?: string): Promise<Root> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(<ReviewScreen onNavigateHome={onNavigateHome} backLabel={backLabel} />);
  });
  return root;
}

async function waitFor(assertion: () => void): Promise<void> {
  const started = Date.now();
  let lastError: unknown;
  while (Date.now() - started < 1000) {
    try {
      assertion();
      return;
    } catch (error) {
      lastError = error;
      await act(async () => {
        await new Promise(resolve => setTimeout(resolve, 10));
      });
    }
  }
  throw lastError;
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

describe('ReviewScreen loading behavior', () => {
  let root: Root | undefined;

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    installMemoryStorage();
    document.body.innerHTML = '';
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (root) {
      act(() => root?.unmount());
      root = undefined;
    }
    document.body.innerHTML = '';
  });

  it('shows loading while review cards are still loading', async () => {
    const load = deferred<Array<ReviewState & { card: Card }>>();
    reviewMocks.getDueReviewStates.mockReturnValueOnce(load.promise);

    root = await renderReview();

    expect(document.body.textContent).toContain('Loading your cards...');
    expect(document.body.textContent).not.toContain('All caught up!');

    await act(async () => load.resolve([]));
  });

  it('shows caught-up empty state only after a successful empty response', async () => {
    reviewMocks.getDueReviewStates.mockResolvedValueOnce([]);

    root = await renderReview();

    await waitFor(() => expect(document.body.textContent).toContain('All caught up!'));
    expect(document.body.textContent).not.toContain('Unable to load review cards');
  });

  it('shows a failure with retry and recovers on retry', async () => {
    reviewMocks.getDueReviewStates
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce([makeReviewCard()]);

    root = await renderReview();

    await waitFor(() => expect(document.body.textContent).toContain('Unable to load review cards'));
    const retry = Array.from(document.querySelectorAll('button')).find(button => button.textContent === 'Retry');
    expect(retry).toBeTruthy();

    await act(async () => {
      retry?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    await waitFor(() => expect(document.body.textContent).toContain('猫'));
    expect(reviewMocks.getDueReviewStates).toHaveBeenCalledTimes(2);
  });

  it('asks the user to sign in again on an expired session without offering retry', async () => {
    reviewMocks.getDueReviewStates.mockRejectedValueOnce(Object.assign(new Error('Please sign in again'), { status: 401 }));

    root = await renderReview();

    await waitFor(() => expect(document.body.textContent).toContain('Your session expired. Please sign in again.'));
    expect(Array.from(document.querySelectorAll('button')).some(button => button.textContent === 'Retry')).toBe(false);
    expect(Array.from(document.querySelectorAll('button')).some(button => button.textContent === 'Sign in again')).toBe(true);
    expect(reviewMocks.getDueReviewStates).toHaveBeenCalledTimes(1);
  });

  it('lets the user leave while cards are loading or unavailable', async () => {
    const load = deferred<Array<ReviewState & { card: Card }>>();
    const exit = vi.fn();
    reviewMocks.getDueReviewStates.mockReturnValueOnce(load.promise);
    root = await renderReview(exit);
    const back = () => [...document.querySelectorAll('button')].find(button => button.textContent === 'Back to home');
    expect(back()).toBeTruthy();
    await act(async () => back()?.click());
    expect(exit).toHaveBeenCalledTimes(1);
    await act(async () => load.reject(new Error('offline')));
    expect(back()).toBeTruthy();
    await act(async () => back()?.click());
    expect(exit).toHaveBeenCalledTimes(2);
  });

  it('returns to Study from loading, error, and completion when launched from the Study hub', async () => {
    const load = deferred<Array<ReviewState & { card: Card }>>();
    const exit = vi.fn();
    reviewMocks.getDueReviewStates.mockReturnValueOnce(load.promise).mockResolvedValueOnce([makeReviewCard()]);
    root = await renderReview(exit, 'Back to Study');
    const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent === text);
    expect(button('Back to Study')).toBeTruthy();
    await act(async () => button('Back to Study')?.click());
    await act(async () => load.reject(new Error('offline')));
    expect(button('Back to Study')).toBeTruthy();
    await act(async () => button('Retry')?.click());
    reviewMocks.rateReview.mockResolvedValue(undefined);
    await act(async () => button('Tap to reveal')?.click());
    await act(async () => button('Good')?.click());
    expect(document.body.textContent).toContain('Session Complete');
    await act(async () => button('Back to Study')?.click());
    expect(exit).toHaveBeenCalledTimes(2);
  });

  it('keeps revealed answers open when playing audio and ignores duplicate rating taps', async () => {
    const save = deferred<void>();
    reviewMocks.getDueReviewStates.mockResolvedValueOnce([makeReviewCard(), {...makeReviewCard(), id:'rs-2'}]);
    reviewMocks.rateReview.mockReturnValueOnce(save.promise);
    root = await renderReview();
    const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent === text);
    await act(async () => button('Tap to reveal')?.click());
    expect(button('Good')).toBeTruthy();
    await act(async () => button('Audio')?.click());
    expect(button('Good')).toBeTruthy();
    const good = button('Good')!;
    await act(async () => { good.click(); good.click(); });
    expect(reviewMocks.rateReview).toHaveBeenCalledTimes(1);
    await act(async () => save.resolve());
    expect(document.body.textContent).toContain('2 / 2');
  });

  it('keeps an answer visible with a retryable error if saving fails', async () => {
    reviewMocks.getDueReviewStates.mockResolvedValueOnce([makeReviewCard()]);
    reviewMocks.rateReview.mockRejectedValueOnce(new Error('storage unavailable'));
    root = await renderReview();
    const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent === text);
    await act(async () => button('Tap to reveal')?.click());
    await act(async () => button('Good')?.click());
    expect(document.body.textContent).toContain('Unable to save your answer');
    expect(button('Good')?.disabled).toBe(false);
    expect(button('Hide answer')).toBeTruthy();
  });


  it('repeats missed cards within the session and honors quiz size', async () => {
    reviewMocks.getDueReviewStates.mockResolvedValueOnce([makeReviewCard()]);
    reviewMocks.rateReview.mockResolvedValue(undefined);
    root = await renderReview();
    expect(reviewMocks.getDueReviewStates).toHaveBeenCalledWith('ja','en',10);
    const button = (text:string) => [...document.querySelectorAll('button')].find(b=>b.textContent===text);
    await act(async()=>button('Tap to reveal')?.click()); await act(async()=>button('Again')?.click());
    expect(document.body.textContent).toContain('2 / 2'); expect(button('Tap to reveal')).toBeTruthy();
    await act(async()=>button('Tap to reveal')?.click()); await act(async()=>button('Good')?.click());
    expect(document.body.textContent).toContain('Session Complete'); expect(reviewMocks.rateReview).toHaveBeenCalledTimes(2);
  });

  it('casual practice never writes spaced repetition ratings', async () => {
    reviewMocks.getDueReviewStates.mockResolvedValueOnce([]);
    reviewMocks.getPracticeReviewStates.mockResolvedValueOnce([makeReviewCard()]);
    root=await renderReview();const button=(text:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent===text);
    await act(async()=>button('Practice Mode')?.click());await act(async()=>button('Tap to reveal')?.click());await act(async()=>button('Good')?.click());
    expect(reviewMocks.rateReview).not.toHaveBeenCalled();expect(document.body.textContent).toContain('Session Complete');
  });

});
