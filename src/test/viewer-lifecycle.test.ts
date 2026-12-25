import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { configureViewerLoading, failViewerLoading, hideViewerLoading, isViewerLoading, setViewerCancellation, showViewerLoading, viewerWasCancelled } from '@/lib/viewer-loading';
import { installEarlyTapQueue } from '@/lib/early-tap-queue';

afterEach(() => { hideViewerLoading(); document.body.replaceChildren(); vi.useRealTimers(); });

it('a real error stops spinning and is not overwritten by the slow-file notice', () => {
  vi.useFakeTimers(); showViewerLoading(); configureViewerLoading('https://example.com/original.pdf'); failViewerLoading();
  expect(document.querySelector('.logo-loader')).toBeNull();
  expect(document.querySelector('a')?.href).toBe('https://example.com/original.pdf');
  vi.advanceTimersByTime(20000);
  expect(document.body.textContent).toContain("Couldn't open this document.");
  expect(document.body.textContent).not.toContain('Taking longer');
});

it('cancels an engine that finishes starting after Back', () => {
  showViewerLoading(); window.dispatchEvent(new PopStateEvent('popstate'));
  const cancel = vi.fn(); setViewerCancellation(cancel);
  expect(viewerWasCancelled()).toBe(true); expect(cancel).toHaveBeenCalledOnce(); expect(isViewerLoading()).toBe(false);
});

it('Close works even with the early-tap interceptor installed', () => {
  installEarlyTapQueue(); showViewerLoading();
  document.querySelector<HTMLButtonElement>('.viewer-loading-overlay button')?.click();
  expect(isViewerLoading()).toBe(false);
});

it('adapts vendor PDF rejection to a real error and destroys cancelled PDF tasks', async () => {
  const destroy = vi.fn();
  let reject: (reason: Error) => void = () => undefined;
  const promise = new Promise((_resolve, fail) => { reject = fail; });
  const root = document.createElement('div');
  class Main {
    wrapper = [root];
    disposed = false;
    cancelDocument?: () => void;
    initPdf() { return (window as unknown as { pdfjsLib: { getDocument: () => { then: (callback: () => void) => Promise<unknown> } } }).pdfjsLib.getDocument().then(() => undefined); }
  }
  Object.assign(window, { FLIPBOOK: { Main }, pdfjsLib: { getDocument: () => ({ promise, destroy }) } });
  window.eval(readFileSync('public/reader-lifecycle.js', 'utf8'));
  const engine = new Main(); const loading = engine.initPdf(); reject(new Error('Missing PDF')); await loading;
  expect(root.getAttribute('data-reader-error')).toBe('true');
  engine.cancelDocument?.(); expect(destroy).toHaveBeenCalledOnce(); expect(engine.disposed).toBe(true);
});