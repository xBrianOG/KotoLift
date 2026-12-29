// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Card } from '../src/types';
const mocks = vi.hoisted(() => ({ getAllCards: vi.fn(), getFrontBack: vi.fn() }));
vi.mock('../src/services/cards', () => ({ getAllCards: mocks.getAllCards, isCardAuthError: () => false }));
vi.mock('../src/services/studyLibrary',()=>({loadStudyLibrary:async()=>({cards:await mocks.getAllCards()})}));
vi.mock('../src/services/learningDirection', () => ({ getFrontBack: mocks.getFrontBack }));
vi.mock('../src/services/auth', () => ({ clearAuth: vi.fn() }));
vi.mock('../src/components/AudioControls', () => ({ AudioControls: () => <button>Audio</button> }));
import { DrillScreen } from '../src/components/DrillScreen';
const card: Card = {id:'1', sourceText:'猫', sourceLang:'ja', translations:{ja:'猫', en:'cat'}, tags:[], createdAt:0};
let root: Root;
async function render(cards?: Card[]) { await act(async () => root.render(<DrillScreen cards={cards}/>)); }
async function click(text: string) { const button = [...document.querySelectorAll('button')].find(b => b.textContent?.includes(text)); expect(button).toBeTruthy(); await act(async () => button!.click()); }
describe('Practice screen', () => {
  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = '<div id="root"></div>';
    root = createRoot(document.querySelector('#root')!);
    vi.resetAllMocks();
    mocks.getFrontBack.mockReturnValue({front:'猫',back:'cat',frontLang:'ja',backLang:'en'});
  });
  afterEach(() => act(() => root.unmount()));
  it('distinguishes loading from an empty collection', async () => {
    let resolve!: (cards: Card[]) => void;
    mocks.getAllCards.mockReturnValue(new Promise<Card[]>(r => resolve = r));
    await render();
    expect(document.body.textContent).toContain('Loading your cards');
    expect(document.body.textContent).not.toContain('No cards');
    await act(async () => resolve([]));
    expect(document.body.textContent).toContain('No cards to practice');
  });
  it('recovers from a failed load', async () => {
    mocks.getAllCards.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([card]);
    await render();
    expect(document.body.textContent).toContain('Unable to load practice cards');
    await click('Try again');
    expect(document.body.textContent).toContain('猫');
  });
  it('does not fetch all cards when an explicit deck is empty', async () => {
    await render([]);
    expect(mocks.getAllCards).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('No cards to practice');
  });
  it('keeps the same prompt on reveal and does not mutate the source deck', async () => {
    const source = Object.freeze([card, {...card,id:'2'}]) as unknown as Card[];
    await render(source);
    const before = document.querySelector('.drill-front')?.textContent;
    await click('Tap to reveal');
    expect(document.querySelector('.drill-front')?.textContent).toBe(before);
    expect(mocks.getFrontBack).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.drill-answer')?.textContent).toBe('cat');
    await click('Audio');
    expect(document.querySelector('.drill-answer')).not.toBeNull();
    await click('Got it');
    expect(document.querySelector('.progress')?.textContent).toContain('2 / 2');
    expect(document.querySelector('.drill-answer')).toBeNull();
  });
  it('does not repeat the question among answer translations', async () => {
    mocks.getFrontBack.mockReturnValue({front:'猫',back:'cat\n\n猫\n\ngato',frontLang:'ja',backLang:'en'});
    await render([card]);
    await click('Tap to reveal');
    expect(document.querySelector('.drill-answer')?.textContent).toBe('cat\n\ngato');
  });

});
