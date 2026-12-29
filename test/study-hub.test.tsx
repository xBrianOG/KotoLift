// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { StudyScreen } from '../src/components/StudyScreen';
import { InterfaceLanguageProvider } from '../src/services/interfaceLanguage';

let root: Root, container: HTMLDivElement;
beforeEach(() => {
  localStorage.clear();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => { act(() => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
describe('unified Study hub', () => {
  it('only offers the existing review and free practice paths and makes no requests', async () => {
    const onReview = vi.fn(), onPractice = vi.fn();
    await act(async () => root.render(<StudyScreen onReview={onReview} onPractice={onPractice}/>));
    const buttons = [...container.querySelectorAll('button')];
    expect(buttons.map(b => b.getAttribute('aria-label'))).toEqual(['Review due cards', 'Free practice']);
    expect(container.textContent).toContain('Your answers update the spaced-repetition schedule.');
    expect(container.textContent).toContain('without changing your review schedule.');
    await act(async () => buttons[0].click());
    expect(onReview).toHaveBeenCalledOnce(); expect(onPractice).not.toHaveBeenCalled();
    await act(async () => buttons[1].click());
    expect(onPractice).toHaveBeenCalledOnce(); expect(fetch).not.toHaveBeenCalled();
  });
  it('localizes both accessible choices without changing study language or pretending to have a due count', async () => {
    localStorage.setItem('sumitomo.interface-language.v1:fixture-owner', 'ja');
    await act(async () => root.render(<InterfaceLanguageProvider ownerId="fixture-owner"><StudyScreen onReview={vi.fn()} onPractice={vi.fn()}/></InterfaceLanguageProvider>));
    expect(container.querySelector('h1')?.textContent).toBe('学習');
    expect([...container.querySelectorAll('button')].map(b => b.getAttribute('aria-label'))).toEqual(['復習する','自由練習']);
    expect(container.textContent).not.toMatch(/[0-9]+枚/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
