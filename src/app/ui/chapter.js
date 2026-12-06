// Chapter progress, paused-word context and the "stop at end of chapter" notice (adapted from the
// Apocalypse Press speed reader). Reads player state only; all text goes through textContent.
import { sentenceAround } from '../context.js';
import { $, byId, clear, el } from './dom.js';

const PAUSE_SAY_DELAY = 250;

const bookName = (s) => (s.book ? s.book.name : s.abbr);

/** "John, chapter 3 of 21 · 42% of this chapter" */
export function progressText(s) {
  const where = s.chapters === 1 ? `${bookName(s)}, single chapter` : `${bookName(s)}, chapter ${s.chapter} of ${s.chapters}`;
  return `${where} · ${s.pct}% of this chapter`;
}

/** @param {{onToggleStop: (on: boolean) => void}} h */
export function createChapterUi(h) {
  const text = byId('progress-text');
  const fill = byId('progress-fill');
  const context = $('context');
  const btn = $('boundary-btn');
  const note = $('boundary-note');
  const live = $('sr-status');
  let lastText = '';
  let lastPct = -1;
  let lastCtx = '';
  let lastKind = null;
  let lastArmed = false;
  let lastPlaying = false;
  let pauseTimer = 0;
  let latest = null;

  btn.addEventListener('click', () => h.onToggleStop(!lastArmed));

  const say = (msg) => {
    live.textContent = msg;
  };

  function renderContext(s, passage) {
    const show = !s.playing && !s.busy && !s.loading;
    context.dataset.show = String(show);
    context.setAttribute('aria-hidden', String(!show));
    if (!show) return;
    const key = `${s.edition}/${s.abbr}/${s.chapter}/${s.index}/${s.frameEnd}`;
    if (key === lastCtx) return;
    lastCtx = key;
    const c = sentenceAround(passage.tokens, passage.paraStarts, s.index, s.frameEnd);
    clear(context);
    c.words.forEach((w, i) => {
      if (i) context.append(document.createTextNode(' '));
      if (i >= c.from && i < c.to) context.append(el('strong', { class: 'ctx-current', 'data-testid': 'ctx-current' }, w));
      else context.append(document.createTextNode(w));
    });
  }

  function renderBoundary(s) {
    const kind = s.boundary;
    const armed = s.stopAtEnd;
    btn.hidden = kind !== 'stop-at-end';
    btn.setAttribute('aria-pressed', String(armed));
    note.hidden = kind !== 'held';
    text.hidden = kind === 'held';
    const ref = `${bookName(s)} ${s.chapter}`;
    if (kind === 'held') note.textContent = `Stopped at the end of ${ref}. Press Play to continue.`;
    if (kind === 'held' && lastKind !== 'held') say(`Stopped at the end of ${ref}.`);
    else if (kind === 'stop-at-end' && armed !== lastArmed) say(armed ? `Will stop at the end of ${ref}.` : 'Will keep reading into the next chapter.');
    lastKind = kind;
    lastArmed = armed;
  }

  return {
    /** @param {object} s player state @param {{tokens: string[], paraStarts: number[]}} passage */
    render(s, passage) {
      if (!s.edition || !s.tokensLen || !passage) return;
      latest = s;
      const t = progressText(s);
      if (t !== lastText) {
        lastText = t;
        text.textContent = t;
      }
      if (s.pct !== lastPct) {
        lastPct = s.pct;
        fill.style.width = `${s.pct}%`;
      }
      renderContext(s, passage);
      renderBoundary(s);
      if (lastPlaying && !s.playing) {
        // Say "Paused" only if it is a real pause, not the instant before the next chapter loads.
        clearTimeout(pauseTimer);
        pauseTimer = setTimeout(() => {
          const c = latest;
          if (c && !c.playing && !c.busy && c.boundary !== 'held') say(`Paused at ${bookName(c)} ${c.chapter}:${c.verse}`);
        }, PAUSE_SAY_DELAY);
      }
      lastPlaying = s.playing;
    },
  };
}
