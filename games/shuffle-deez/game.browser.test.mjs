import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = process.env.GAME_TEST_ORIGIN || 'http://127.0.0.1:4173';
const gamePath = '/games/shuffle-deez/';
const saveKey = 'sohstx-game-shuffle-deez';
const go = (page, path = gamePath) => page.goto(origin + path);
const readSave = page => page.evaluate(key => JSON.parse(localStorage.getItem(key))?.data?.match, saveKey);
const statusIs = (page, text) => page.getByText(text, { exact: true }).and(page.locator('#status')).waitFor();
const setRange = (page, id, value) => page.locator('#' + id).evaluate((input, next) => {
  input.value = next;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}, value);

test('desktop opens from the hub and D plays a turn that survives reload', { timeout: 45000 }, async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await go(page, '/games/?genre=sports');
    const card = page.locator('article').filter({ hasText: 'Shuffle Deez' });
    const art = card.locator('img');
    await art.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.images].some(img => img.src.endsWith('/shuffle-deez.webp') && img.naturalWidth > 0));
    await card.getByRole('link', { name: 'Play Shuffle Deez' }).click();
    await statusIs(page, 'Your shot.');
    assert.ok(await page.locator('#board').evaluate(canvas => canvas.getBoundingClientRect().bottom <= innerHeight));
    await page.waitForFunction(() => document.querySelector('#sprite').getContext('2d')
      .getImageData(0, 0, 128, 128).data.some(Boolean));
    const shoot = page.getByRole('button', { name: 'Slide puck' });
    await page.getByRole('slider', { name: /^Power/ }).focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#power-value').textContent(), '83%');
    await shoot.focus();
    await page.keyboard.press('Enter');
    await statusIs(page, 'Your puck is sliding.');
    await statusIs(page, 'Your shot.');
    assert.deepEqual((await readSave(page)).taken, [1, 1]);
    await page.reload();
    await statusIs(page, 'Your shot.');
    assert.equal(await page.locator('#left-0').textContent(), '3 pucks');
    await page.getByRole('link', { name: 'Game Hub' }).click();
    assert.equal(new URL(page.url()).pathname, '/games/');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});

test('touch duel finishes an end, preserves it offline, and protects a pending match', { timeout: 45000 }, async () => {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.clock.install();
    await go(page, '/games/');
    await page.evaluate(async () => {
      await caches.open('sohstx-shuffle-deez-v0');
      await caches.open('sohstx-unrelated-game-v1');
    });
    await go(page);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const cacheKeys = await page.evaluate(() => caches.keys());
    assert.ok(cacheKeys.includes('sohstx-unrelated-game-v1'));
    assert.ok(!cacheKeys.includes('sohstx-shuffle-deez-v0'));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByText('Match settings', { exact: true }).tap();
    await page.locator('#mode').selectOption('local');
    await page.getByRole('button', { name: 'New match' }).tap();
    await statusIs(page, 'Player 1, your shot.');
    for (let i = 0; i < 8; i++) {
      await setRange(page, 'lane', String(20 + 20 * Math.floor(i / 2)));
      await setRange(page, 'power', i === 0 ? '82' : '0');
      await page.getByRole('button', { name: 'Slide puck' }).tap();
      await page.clock.runFor(2700);
    }
    await statusIs(page, 'Player 1 scores 2 points.');
    assert.deepEqual((await readSave(page)).totals, [2, 0]);
    await page.getByRole('button', { name: 'Next end' }).tap();
    await page.getByRole('button', { name: 'New match' }).tap();
    await page.getByRole('button', { name: 'Keep playing' }).tap();
    assert.equal((await readSave(page)).end, 2);
    await page.getByRole('link', { name: 'Install', exact: true }).tap();
    await page.getByRole('heading', { name: 'Install Shuffle Deez' }).waitFor();
    assert.equal(await page.title(), 'Install Shuffle Deez');
    const manifestPath = gamePath + 'manifest.webmanifest';
    const manifest = await page.evaluate(async path => (await fetch(path)).json(), manifestPath);
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.scope, './');
    assert.deepEqual(manifest.icons.map(icon => icon.sizes), ['192x192', '512x512']);
    await context.setOffline(true);
    await page.reload();
    assert.equal(await page.title(), 'Install Shuffle Deez');
    await page.getByRole('link', { name: 'Play Shuffle Deez' }).tap();
    await statusIs(page, 'Player 1, your shot.');
    assert.equal(await page.locator('#end').textContent(), '2');
    await page.getByRole('button', { name: 'Slide puck' }).tap();
    await page.clock.runFor(2700);
    await statusIs(page, 'Player 2, your shot.');
    assert.deepEqual((await readSave(page)).taken, [1, 0]);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
