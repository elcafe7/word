import { describe, expect, it } from 'vitest';
import { CONTEXT_CAP, sentenceAround } from '../../src/app/context.js';

const words = (s) => s.split(' ');

describe('sentenceAround', () => {
  it('returns nothing for an empty chapter', () => {
    expect(sentenceAround([], [], 0)).toEqual({ words: [], from: 0, to: 0 });
  });

  it('is the sentence containing the word, with the word marked', () => {
    const t = words('In the beginning. God made it. And it was good. Amen.');
    const r = sentenceAround(t, [0], t.indexOf('made'));
    expect(r.words.join(' ')).toBe('God made it.');
    expect(r.words[r.from]).toBe('made');
    expect(r.to - r.from).toBe(1);
  });

  it('never crosses a verse start', () => {
    // verse 1 = "He said, and" ; verse 2 = "it was so."  (one sentence across two verses)
    const t = words('He said, and it was so.');
    const r = sentenceAround(t, [0, 3], 4);
    expect(r.words.join(' ')).toBe('it was so.');
    const r1 = sentenceAround(t, [0, 3], 1);
    expect(r1.words.join(' ')).toBe('He said, and');
  });

  it('marks every word of a multi-word frame', () => {
    const t = words('Thou shalt not kill. Thou shalt not steal.');
    const r = sentenceAround(t, [0], 5, 7);
    expect(r.words.slice(r.from, r.to)).toEqual(['shalt', 'not']);
  });

  it('treats a closing quote after the period as a sentence end', () => {
    const t = words('He said "Go." Then he went.');
    const r = sentenceAround(t, [0], 5);
    expect(r.words.join(' ')).toBe('Then he went.');
  });

  it('caps a run-on verse at the cap, keeping the word inside', () => {
    const t = Array.from({ length: 120 }, (_, i) => `w${i}`);
    for (const at of [0, 3, 60, 119]) {
      const r = sentenceAround(t, [0], at);
      expect(r.words.length).toBeLessThanOrEqual(CONTEXT_CAP);
      expect(r.words[r.from]).toBe(`w${at}`);
    }
  });
});
