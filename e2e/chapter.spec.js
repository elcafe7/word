// Chapter progress, paused-word context and the stop-at-end-of-chapter notice (adapted from the AP speed reader).
import { expect, test } from '@playwright/test';
import { at, expectPosition, openPassage, seed, settings, tid } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await seed(page, { 'word-settings': settings({ wpm: 900 }) });
});

test('progress names the chapter and the count, and grows while playing', async ({ page }) => {
  await openPassage(page, at('/word/kjv/John-3-1'), 'John 3:1 · KJV');
  await expect(tid(page, 'progress-text')).toHaveText(/^John, chapter 3 of 21 · \d+% of this chapter$/);
  const w0 = await tid(page, 'progress-fill').evaluate((n) => parseFloat(n.style.width));
  await tid(page, 'btn-play').click();
  await expect.poll(() => tid(page, 'progress-fill').evaluate((n) => parseFloat(n.style.width)), { timeout: 8000 }).toBeGreaterThan(w0 + 5);
  await tid(page, 'btn-play').click();
  await openPassage(page, at('/word/kjv/Jude-1-5'), 'Jude 1:5 · KJV');
  await expect(tid(page, 'progress-text')).toHaveText(/^Jude, single chapter · \d+% of this chapter$/);
});

test('pausing shows the sentence around the word; playing hides it without moving the word', async ({ page }) => {
  await openPassage(page, at('/word/kjv/John-3-16'), 'John 3:16 · KJV');
  const ctx = tid(page, 'context');
  await expect(ctx).toBeVisible();
  await expect(ctx).toContainText('For God so loved the world');
  await expect(tid(page, 'ctx-current')).toHaveText('For');
  const y0 = (await tid(page, 'word').boundingBox()).y;
  await tid(page, 'btn-play').click();
  await expect(ctx).toBeHidden();
  expect((await tid(page, 'word').boundingBox()).y).toBe(y0);
  await page.waitForTimeout(700);
  await tid(page, 'btn-play').click();
  await expect(ctx).toBeVisible();
  const cur = await tid(page, 'ctx-current').textContent();
  const shown = await tid(page, 'word').textContent();
  expect(shown.replace(/\s+/g, ' ')).toContain(cur.replace(/[^\w]/g, '').slice(0, 2));
  expect((await tid(page, 'word').boundingBox()).y).toBe(y0);
});

test('near the end of a chapter the notice appears; Stop at end holds there, Play carries on', async ({ page }) => {
  await openPassage(page, at('/word/kjv/John-3-33'), 'John 3:33 · KJV');
  const btn = tid(page, 'boundary-btn');
  await expect(btn).toBeHidden();
  await tid(page, 'btn-play').click();
  await expect(btn).toBeVisible({ timeout: 10000 });
  await expect(btn).toHaveText('Stop at end of this chapter');
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  const note = tid(page, 'boundary-note');
  await expect(note).toHaveText('Stopped at the end of John 3. Press Play to continue.', { timeout: 20000 });
  await expect(tid(page, 'btn-play')).toHaveAttribute('data-state', 'paused');
  await expectPosition(page, 'John 3:36 · KJV');
  await expect(tid(page, 'progress-text')).toContainText('100% of this chapter');
  await expect(tid(page, 'context')).toBeVisible();
  await expect(tid(page, 'sr-status')).toHaveText('Stopped at the end of John 3.');
  await page.waitForTimeout(2500); // it really stays put
  await expectPosition(page, 'John 3:36 · KJV');
  await tid(page, 'btn-play').click();
  await expectPosition(page, 'John 4:1 · KJV', { timeout: 10000 });
  await expect(tid(page, 'btn-play')).toHaveAttribute('data-state', 'playing');
  await expect(note).toBeHidden();
  await expect(tid(page, 'progress-text')).toContainText('chapter 4 of 21');
});

test('without Stop at end, reading rolls on into the next chapter', async ({ page }) => {
  await openPassage(page, at('/word/kjv/John-3-35'), 'John 3:35 · KJV');
  await tid(page, 'btn-play').click();
  await expectPosition(page, 'John 4:1 · KJV', { timeout: 15000 });
  await expect(tid(page, 'btn-play')).toHaveAttribute('data-state', 'playing');
});

test('minimalist mode hides progress, context and the notice', async ({ page }) => {
  await openPassage(page, at('/word/kjv/John-3-33'), 'John 3:33 · KJV');
  await tid(page, 'btn-minimal').click();
  await expect(tid(page, 'progress')).toBeHidden();
  await expect(tid(page, 'context')).toBeHidden();
  await tid(page, 'btn-play').click();
  await page.waitForTimeout(1500);
  await expect(tid(page, 'boundary-btn')).toBeHidden();
});

test('the notice keeps one fixed transparency on hover and focus', async ({ page }) => {
  await openPassage(page, at('/word/kjv/John-3-33'), 'John 3:33 · KJV');
  await tid(page, 'btn-play').click();
  const btn = tid(page, 'boundary-btn');
  await expect(btn).toBeVisible({ timeout: 10000 });
  const op = () => btn.evaluate((n) => getComputedStyle(n).opacity);
  const rest = await op();
  await btn.hover();
  expect(await op()).toBe(rest);
  await btn.focus();
  expect(await op()).toBe(rest);
});
