import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const { chromium } = createRequire(import.meta.url)('playwright');
const origin = process.env.GAME_TEST_ORIGIN || 'http://127.0.0.1:4173';
const path = '/games/hockey/';
const options = process.env.GAME_TEST_CHROME ? { channel: process.env.GAME_TEST_CHROME } : {};
const key = 'sohstx-game-sohstx-hockey';

test('desktop launches from Sports, loads both sprites, plays, pauses and saves a result', { timeout: 55000 }, async () => {
  const browser = await chromium.launch(options);
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    page.on('response', response => {
      if (response.status() >= 400) failures.push(response.url());
    });
    await page.clock.install();
    await page.goto(origin + '/games/?genre=sports');
    const card = page.locator('article').filter({ hasText: 'SohStx Hockey' });
    await card.locator('img').scrollIntoViewIfNeeded();
    await page.waitForFunction(() => [...document.images].some(image => image.src.endsWith('/sohstx-hockey.webp') && image.naturalWidth === 800));
    await Promise.all([
      card.getByRole('link', { name: 'Play SohStx Hockey' }).click(),
      ...['bev', 'london'].map(name => page.waitForResponse(response =>
        response.url().endsWith('/sprites/' + name + '.png') && response.ok()))
    ]);
    await page.waitForFunction(() => {
      const context = document.getElementById('rink').getContext('2d');
      const bev = context.getImageData(337, 215, 32, 30).data;
      const london = context.getImageData(471, 215, 32, 30).data;
      return bev.some((r, i) => i % 4 === 0 && r < 32 && bev[i + 1] > 90 && bev[i + 2] > 115)
        && london.some((r, i) => i % 4 === 0 && r > 150 && london[i + 1] < 85 && london[i + 2] < 120);
    });
    const skaters = () => page.locator('#rink').evaluate(canvas => {
      const context = canvas.getContext('2d');
      return [337, 471].map(x => context.getImageData(x, 215, 32, 30).data
        .reduce((hash, byte) => Math.imul(hash ^ byte, 16777619), 2166136261));
    });
    const samples = [new Set(), new Set()];
    for (let frame = 0; frame < 8; frame++) {
      const [bev, london] = await skaters();
      samples[0].add(bev);
      samples[1].add(london);
      if (samples.every(set => set.size > 1)) break;
      await page.clock.runFor(125);
    }
    assert.ok(samples[0].size > 1, 'Bev animates on the rink');
    assert.ok(samples[1].size > 1, 'London animates on the rink');
    assert.ok(await page.locator('#rink').evaluate(element => element.getBoundingClientRect().bottom <= innerHeight));
    await page.locator('#side').selectOption('1');
    await page.locator('#duration').selectOption('20');
    await page.getByRole('button', { name: 'Play match' }).click();
    await page.keyboard.down('ArrowLeft');
    await page.clock.runFor(1250);
    await page.keyboard.up('ArrowLeft');
    assert.ok(await page.locator('#rink').evaluate(canvas => {
      const paint = canvas.getContext('2d');
      const pixels = paint.getImageData(420, 215, 43, 30).data;
      return pixels.some((r, i) => i % 4 === 0 && r > 150 && pixels[i + 1] < 85 && pixels[i + 2] < 120);
    }), 'London skates left from the faceoff spot');
    await page.keyboard.press('Escape');
    await page.getByRole('heading', { name: 'Paused' }).waitFor();
    const pausedClock = await page.locator('#clock').textContent();
    await page.clock.runFor(2000);
    assert.equal(await page.locator('#clock').textContent(), pausedClock);
    await page.getByRole('button', { name: 'Restart' }).click();
    assert.equal(await page.locator('#clock').textContent(), '0:20');
    await page.clock.runFor(170000);
    await page.getByRole('heading', { name: /wins!/ }).waitFor({ timeout: 5000 });
    const result = await page.evaluate(saveKey => JSON.parse(localStorage.getItem(saveKey)).data, key);
    assert.equal(result.wins + result.losses, 1);
    await page.reload();
    assert.equal(await page.locator('#side').inputValue(), '1');
    assert.equal(await page.locator('#record').textContent(), result.wins + ' wins · ' + result.losses + ' losses');
    await page.getByRole('link', { name: 'Game Hub' }).click();
    assert.equal(new URL(page.url()).pathname, '/games/');
    assert.deepEqual(failures, []);
  } finally {
    await browser.close();
  }
});

test('mobile touch moves a skater and offline reload preserves settings and other game caches', { timeout: 50000 }, async () => {
  const browser = await chromium.launch(options);
  try {
    const context = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    await page.clock.install();
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/games/');
    await page.evaluate(async () => {
      await caches.open('sohstx-hockey-v1');
      await caches.open('sohstx-unrelated-game-v1');
    });
    await page.goto(origin + path);
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    const consent = page.getByRole('dialog', { name: 'Optional analytics choices' });
    if ((await consent.count()) === 0) {
      await page.evaluate(() => {
        const script = document.createElement('script');
        script.src = '/sohstx-analytics.js';
        script.dataset.posthogToken = 'browser-test-token';
        script.dataset.posthogHost = 'https://analytics.invalid';
        document.head.append(script);
      });
    }
    await consent.getByRole('button', { name: 'Accept analytics' }).waitFor();
    await consent.getByRole('button', { name: 'Decline' }).waitFor();
    const cacheKeys = await page.evaluate(() => caches.keys());
    assert.ok(cacheKeys.includes('sohstx-unrelated-game-v1'));
    assert.ok(!cacheKeys.includes('sohstx-hockey-v1'));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const selector of ['#side', '#difficulty', '#duration', '#setup button', '#pause']) {
      assert.ok((await page.locator(selector).boundingBox()).height >= 40, selector + ' tap target');
    }
    await page.locator('#difficulty').selectOption('ace');
    await page.locator('#side').selectOption('1');
    await page.getByRole('button', { name: 'Play match' }).tap();
    const cdp = await context.newCDPSession(page);
    const joystick = page.getByRole('img', { name: 'Skate joystick' });
    await joystick.scrollIntoViewIfNeeded();
    await joystick.tap({ trial: true, timeout: 4000 });
    const direction = await joystick.boundingBox();
    const point = { x: Math.round(direction.x + direction.width * 0.13), y: Math.round(direction.y + direction.height / 2) };
    const center = { ...point, x: Math.round(direction.x + direction.width / 2), id: 0 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [center] });
    await joystick.locator('xpath=self::*[@data-held]').waitFor();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...point, id: 0 }] });
    try {
      await page.clock.runFor(1250);
      assert.ok(await page.locator('#rink').evaluate(canvas => {
        const pixels = canvas.getContext('2d').getImageData(420, 215, 43, 30).data;
        return pixels.some((r, i) => i % 4 === 0 && r > 150 && pixels[i + 1] < 85 && pixels[i + 2] < 120);
      }), 'London skates left with the joystick');
      const shot = await page.getByRole('button', { name: 'Shoot / Check' }).boundingBox();
      const action = { x: Math.round(shot.x + shot.width / 2), y: Math.round(shot.y + shot.height / 2) };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, id: 0 }, { ...action, id: 1 }] });
      assert.equal(await joystick.getAttribute('data-held'), '');
      assert.equal(await page.getByRole('button', { name: 'Shoot / Check' }).getAttribute('data-held'), '');
    } finally {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    assert.equal(await joystick.getAttribute('data-held'), null);
    await consent.getByRole('button', { name: 'Decline' }).click();
    assert.equal(await consent.count(), 0);
    await page.getByRole('button', { name: 'Pause' }).tap();
    await page.getByRole('button', { name: 'Main menu' }).tap();
    await page.getByRole('link', { name: 'Install' }).tap();
    await page.getByRole('heading', { name: 'Install SohStx Hockey' }).waitFor();
    const manifest = await page.evaluate(async () => (await fetch('./manifest.webmanifest')).json());
    assert.equal(manifest.display, 'standalone');
    assert.deepEqual(manifest.icons.map(icon => icon.sizes), ['192x192', '512x512']);
    const savedDifficulty = () => page.evaluate(key => JSON.parse(localStorage.getItem(key))?.data.difficulty, key);
    assert.equal(await savedDifficulty(), 'ace', 'Ace is persisted before going offline');
    await context.setOffline(true);
    await page.reload();
    await page.getByRole('link', { name: 'Play SohStx Hockey' }).tap();
    await page.getByRole('button', { name: 'Play match' }).waitFor();
    // The menu HTML is visible before the offline game module applies the saved profile.
    await page.waitForFunction(() => document.querySelector('#difficulty')?.value === 'ace', null, { timeout: 8000 });
    assert.equal(await page.locator('#difficulty').inputValue(), 'ace');
    assert.equal(await savedDifficulty(), 'ace', 'Offline startup did not overwrite Ace');
    await page.getByRole('button', { name: 'Play match' }).tap();
    await page.clock.runFor(1250);
    await page.getByText('Loose puck', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
