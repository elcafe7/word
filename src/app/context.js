// The sentence around the current word, for the paused view (adapted from the Apocalypse Press speed reader).
// A sentence never crosses a verse: paraStarts are the verse starts, so the context is the sentence's part
// inside the current verse, capped at CAP words around the shown word(s).

export const CONTEXT_CAP = 25;
const SENTENCE_END = /[.!?]["'’”)\]]*$/u;

/** Index of the last start ≤ i in an ascending list (0 if none). */
function startIndex(starts, i) {
  let k = 0;
  for (let j = 0; j < starts.length; j += 1) {
    if (starts[j] > i) break;
    k = j;
  }
  return k;
}

/**
 * @param {string[]} tokens
 * @param {number[]} paraStarts ascending verse starts
 * @param {number} index first shown token
 * @param {number} [end] one past the last shown token (frame size > 1)
 * @returns {{words: string[], from: number, to: number}} words plus the [from, to) range of the shown frame inside them
 */
export function sentenceAround(tokens, paraStarts, index, end = index + 1) {
  if (!tokens.length) return { words: [], from: 0, to: 0 };
  const last = Math.min(Math.max(end, index + 1), tokens.length) - 1;
  const k = startIndex(paraStarts, index);
  const vs = paraStarts[k] ?? 0;
  const ve = k + 1 < paraStarts.length ? paraStarts[k + 1] : tokens.length;
  let a = index;
  while (a > vs && !SENTENCE_END.test(tokens[a - 1])) a -= 1;
  let b = last;
  while (b < ve - 1 && !SENTENCE_END.test(tokens[b])) b += 1;
  b += 1;
  if (b - a > CONTEXT_CAP) {
    a = Math.max(a, Math.min(index - 12, b - CONTEXT_CAP));
    b = Math.min(b, a + CONTEXT_CAP);
  }
  return { words: tokens.slice(a, b), from: index - a, to: Math.min(last + 1, b) - a };
}
