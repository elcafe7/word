import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createPlayer } from '../../src/app/player.js';
import { DEFAULT_SETTINGS } from '../../src/app/store.js';
import { createFakeClock, flush } from '../fake-clock.js';

const index = JSON.parse(readFileSync('tests/fixtures/index.mini.json', 'utf8'));
const json = {
  'kjv/John/3': JSON.parse(readFileSync('tests/fixtures/kjv-John-3.json', 'utf8')),
  'kjv/John/4': JSON.parse(readFileSync('tests/fixtures/kjv-John-4.json', 'utf8')),
  'kjv/Jude/1': JSON.parse(readFileSync('tests/fixtures/kjv-Jude-1.json', 'utf8')),
  'kjv/Rev/22': JSON.parse(readFileSync('tests/fixtures/kjv-Rev-22.json', 'utf8')),
};

function setup() {
  const clock = createFakeClock();
  const player = createPlayer({
    index, base: '/word/', now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer,
    fetchFn: async (url) => {
      const k = url.replace(/^\/word\/data\//, '').replace(/\.json\?v=.*$/, '');
      return json[k] ? { ok: true, status: 200, json: async () => structuredClone(json[k]) } : { ok: false, status: 404, json: async () => ({}) };
    },
    settings: { ...DEFAULT_SETTINGS, wpm: 900 },
  });
  /** advance the fake clock until pred() holds, letting promises settle between timers */
  async function until(pred, limit = 600000) {
    const stop = clock.now() + limit;
    while (!pred() && clock.now() < stop) {
      await flush(20);
      if (pred()) break;
      clock.advance(1);
    }
    await flush(20);
    return pred();
  }
  return { player, clock, until };
}

describe('chapter progress and count', () => {
  it('reports the book chapter count and percent through the chapter', async () => {
    const s = setup();
    await s.player.open({ edition: 'kjv', abbr: 'John', chapter: 3, verse: 1, word: 0 });
    expect(s.player.getState()).toMatchObject({ chapter: 3, chapters: 21, pct: expect.any(Number), boundary: null });
    const len = s.player.getState().tokensLen;
    s.player.seekToken(len - 1);
    expect(s.player.getState().pct).toBe(100);
    s.player.seekToken(Math.floor(len / 2));
    const mid = s.player.getState().pct;
    expect(mid).toBeGreaterThan(40);
    expect(mid).toBeLessThan(60);
  });

  it('counts a one-chapter book as one', async () => {
    const s = setup();
    await s.player.open({ edition: 'kjv', abbr: 'Jude', chapter: 1, verse: 1, word: 0 });
    expect(s.player.getState()).toMatchObject({ chapter: 1, chapters: 1 });
  });
});

describe('stop at the end of the chapter', () => {
  it('offers the toggle only near the end while playing, and not at the end of the Bible', async () => {
    const s = setup();
    await s.player.open({ edition: 'kjv', abbr: 'John', chapter: 3, verse: 1, word: 0 });
    s.player.play();
    expect(s.player.getState().boundary).toBeNull();
    await s.until(() => s.player.getState().boundary === 'stop-at-end');
    const st = s.player.getState();
    expect(st.chapter).toBe(3);
    expect(st.tokensLen - st.index).toBeLessThanOrEqual(60);
    s.player.pause();

    const e = setup();
    await e.player.open({ edition: 'kjv', abbr: 'Rev', chapter: 22, verse: 1, word: 0 });
    e.player.play();
    await e.until(() => e.player.getState().ended);
    expect(e.player.getState().boundary).toBeNull();
  });

  it('without the toggle, playback rolls into the next chapter and keeps playing', async () => {
    const s = setup();
    await s.player.open({ edition: 'kjv', abbr: 'John', chapter: 3, verse: 1, word: 0 });
    s.player.play();
    await s.until(() => s.player.getState().chapter === 4);
    expect(s.player.getState()).toMatchObject({ chapter: 4, playing: true, boundary: null });
  });

  it('armed: stops at the last word, holds, and Play continues into the next chapter', async () => {
    const s = setup();
    await s.player.open({ edition: 'kjv', abbr: 'John', chapter: 3, verse: 1, word: 0 });
    s.player.play();
    await s.until(() => s.player.getState().boundary === 'stop-at-end');
    s.player.setStopAtEnd(true);
    expect(s.player.getState()).toMatchObject({ stopAtEnd: true, boundary: 'stop-at-end' });
    await s.until(() => s.player.getState().boundary === 'held');
    let st = s.player.getState();
    expect(st).toMatchObject({ chapter: 3, playing: false, stopAtEnd: false, boundary: 'held', pct: 100 });
    // nothing rolls over by itself
    s.clock.advance(60000);
    await flush(20);
    expect(s.player.getState()).toMatchObject({ chapter: 3, playing: false, boundary: 'held' });
    // Play moves on and keeps playing; the one-shot is spent
    s.player.play();
    await s.until(() => s.player.getState().chapter === 4);
    st = s.player.getState();
    expect(st).toMatchObject({ chapter: 4, playing: true, stopAtEnd: false, boundary: null });
    expect(st.index).toBeLessThan(5);
  });

  it('toggling off again keeps it rolling', async () => {
    const s = setup();
    await s.player.open({ edition: 'kjv', abbr: 'John', chapter: 3, verse: 1, word: 0 });
    s.player.play();
    await s.until(() => s.player.getState().boundary === 'stop-at-end');
    s.player.setStopAtEnd(true);
    s.player.setStopAtEnd(false);
    await s.until(() => s.player.getState().chapter === 4);
    expect(s.player.getState()).toMatchObject({ playing: true });
  });

  it('is cleared when the reader moves to another chapter, and ignored at the end of the Bible', async () => {
    const s = setup();
    await s.player.open({ edition: 'kjv', abbr: 'John', chapter: 3, verse: 1, word: 0 });
    s.player.setStopAtEnd(true);
    expect(s.player.getState().stopAtEnd).toBe(true);
    await s.player.open({ edition: 'kjv', abbr: 'John', chapter: 4, verse: 1, word: 0 });
    expect(s.player.getState().stopAtEnd).toBe(false);
    const e = setup();
    await e.player.open({ edition: 'kjv', abbr: 'Rev', chapter: 22, verse: 1, word: 0 });
    e.player.setStopAtEnd(true);
    expect(e.player.getState().stopAtEnd).toBe(false);
  });

  it('a held stop is cleared by seeking, so Play replays from there', async () => {
    const s = setup();
    await s.player.open({ edition: 'kjv', abbr: 'John', chapter: 3, verse: 1, word: 0 });
    s.player.play();
    await s.until(() => s.player.getState().boundary === 'stop-at-end');
    s.player.setStopAtEnd(true);
    await s.until(() => s.player.getState().boundary === 'held');
    s.player.seekToken(0);
    expect(s.player.getState()).toMatchObject({ boundary: null, chapter: 3, index: 0 });
    s.player.play();
    expect(s.player.getState().playing).toBe(true);
    expect(s.player.getState().chapter).toBe(3);
  });
});
