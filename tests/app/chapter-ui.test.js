// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createChapterUi, progressText } from '../../src/app/ui/chapter.js';

const html = `
  <p data-testid="context" id="context" data-show="false"></p>
  <button id="boundary-btn" data-testid="boundary-btn" hidden aria-pressed="false"></button>
  <p id="boundary-note" data-testid="boundary-note" hidden></p>
  <p id="sr-status" data-testid="sr-status"></p>
  <p id="progress-text" data-testid="progress-text"></p>
  <div><i id="progress-fill" data-testid="progress-fill"></i></div>`;

const tokens = 'In the beginning was the Word. And the Word was with God.'.split(' ');
const passage = { tokens, paraStarts: [0] };
const state = (o = {}) => ({
  edition: 'kjv', abbr: 'John', book: { name: 'John' }, chapter: 1, verse: 1, chapters: 21, pct: 20,
  index: 4, frameEnd: 5, tokensLen: tokens.length, playing: false, busy: false, loading: false,
  boundary: null, stopAtEnd: false, ...o,
});

describe('progressText', () => {
  it('names the chapter, the count and the percent', () => {
    expect(progressText(state({ chapter: 3, pct: 42 }))).toBe('John, chapter 3 of 21 · 42% of this chapter');
  });
  it('says single chapter for a one-chapter book', () => {
    expect(progressText(state({ book: { name: 'Jude' }, chapters: 1, chapter: 1 }))).toBe('Jude, single chapter · 20% of this chapter');
  });
});

describe('createChapterUi', () => {
  beforeEach(() => {
    document.body.innerHTML = html;
  });

  it('shows the sentence with the paused word marked, and hides it while playing', () => {
    const ui = createChapterUi({ onToggleStop: () => {} });
    ui.render(state(), passage);
    const ctx = document.getElementById('context');
    expect(ctx.dataset.show).toBe('true');
    expect(ctx.textContent).toBe('In the beginning was the Word.');
    expect(ctx.querySelector('strong').textContent).toBe('the');
    ui.render(state({ playing: true }), passage);
    expect(ctx.dataset.show).toBe('false');
    expect(ctx.getAttribute('aria-hidden')).toBe('true');
  });

  it('updates the progress text and bar', () => {
    const ui = createChapterUi({ onToggleStop: () => {} });
    ui.render(state({ chapter: 3, pct: 64 }), passage);
    expect(document.getElementById('progress-text').textContent).toBe('John, chapter 3 of 21 · 64% of this chapter');
    expect(document.getElementById('progress-fill').style.width).toBe('64%');
  });

  it('shows the toggle, reflects armed state, and calls back with the new value', () => {
    const onToggleStop = vi.fn();
    const ui = createChapterUi({ onToggleStop });
    const btn = document.getElementById('boundary-btn');
    ui.render(state({ playing: true, boundary: 'stop-at-end' }), passage);
    expect(btn.hidden).toBe(false);
    expect(btn.getAttribute('aria-pressed')).toBe('false');
    btn.click();
    expect(onToggleStop).toHaveBeenLastCalledWith(true);
    ui.render(state({ playing: true, boundary: 'stop-at-end', stopAtEnd: true }), passage);
    expect(btn.getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('sr-status').textContent).toBe('Will stop at the end of John 1.');
    btn.click();
    expect(onToggleStop).toHaveBeenLastCalledWith(false);
  });

  it('after the stop, shows a note instead of the toggle and announces it', () => {
    const ui = createChapterUi({ onToggleStop: () => {} });
    ui.render(state({ playing: true, boundary: 'stop-at-end', stopAtEnd: true }), passage);
    ui.render(state({ boundary: 'held', pct: 100 }), passage);
    expect(document.getElementById('boundary-btn').hidden).toBe(true);
    const note = document.getElementById('boundary-note');
    expect(note.hidden).toBe(false);
    expect(note.textContent).toBe('Stopped at the end of John 1. Press Play to continue.');
    expect(document.getElementById('sr-status').textContent).toBe('Stopped at the end of John 1.');
  });

  it('hides the toggle when no notice applies', () => {
    const ui = createChapterUi({ onToggleStop: () => {} });
    ui.render(state({ playing: true }), passage);
    expect(document.getElementById('boundary-btn').hidden).toBe(true);
    expect(document.getElementById('boundary-note').hidden).toBe(true);
  });
});
