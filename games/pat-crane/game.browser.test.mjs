import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwright = process.env.GAME_QA_PLAYWRIGHT;
const { chromium } = await import(playwright ? pathToFileURL(resolve(playwright)).href : 'playwright');
const base = process.env.GAME_QA_BASE_URL || 'http://127.0.0.1:4173';
const game = base + '/games/pat-crane/';
const title = "Pat's Crane Game";

for (const mobile of [false, true]) {
  test((mobile ? '390×844 touchscreen' : '1366×900 keyboard') + ' delivers cargo and plays offline', { timeout: 45000 }, async () => {
    const browser = await chromium.launch({
      executablePath: process.env.GAME_QA_CHROMIUM || undefined,
      args: process.env.GAME_QA_ISOLATED_HOST === '1' ? ['--no-sandbox'] : []
    });
    try {
      const viewport = mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 };
      const context = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [];
      const external = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('request', request => { if (!request.url().startsWith(base + '/')) external.push(request.url()); });
      await page.goto(base + '/games/');
      const card = page.getByRole('link', { name: 'Play ' + title }).first();
      await card.waitFor();
      assert.equal(await card.getAttribute('href'), '/games/pat-crane/');
      await page.evaluate(async () => {
        await caches.open('sohstx-pat-crane-v1');
        await caches.open('other-game-v1');
      });
      await card.click();
      await page.waitForURL(game);
      assert.equal(await page.title(), title);
      const portraitPixels = await page.locator('#pat-portrait').evaluate(canvas => {
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let visible = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 0) visible++;
        return visible;
      });
      assert.ok(portraitPixels > 500, 'Pat portrait canvas must render visible sprite pixels');
      assert.equal(await page.getByRole('heading', { level: 1 }).textContent(), title);
      const manifest = await page.evaluate(() => fetch('manifest.webmanifest').then(response => response.json()));
      assert.equal(manifest.name, title);
      assert.equal(manifest.short_name, title);
      assert.deepEqual([manifest.id, manifest.start_url, manifest.scope], ['./', './', './']);
      await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith('/pat-crane/sw.js'));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const cacheKeys = await page.evaluate(() => caches.keys());
      assert.ok(cacheKeys.includes('sohstx-pat-crane-v3'));
      assert.ok(cacheKeys.includes('other-game-v1'));
      assert.ok(!cacheKeys.includes('sohstx-pat-crane-v1'));
      assert.match(await page.locator('footer').textContent(), /Fictional.*Never use/);
      assert.equal(await page.locator('#rig option:disabled').count(), 2);

      const cdp = mobile ? await context.newCDPSession(page) : null;
      const wait = ms => page.clock.runFor(ms);
      async function holdKey(key, duration) {
        await page.keyboard.down(key);
        await wait(duration);
        await page.keyboard.up(key);
      }
      async function holdTouch(selector, duration, offset = [0, 0]) {
        const locator = page.locator(selector);
        const { x, y, width, height } = await locator.boundingBox();
        const start = { x: x + width / 2, y: y + height / 2 };
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
        if (offset.some(Boolean)) {
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove', touchPoints: [{ x: start.x + offset[0], y: start.y + offset[1] }]
          });
        }
        await wait(duration);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      const tap = locator => mobile ? locator.tap() : locator.click();
      await page.clock.install();
      await tap(page.getByRole('button', { name: 'Start lift' }));
      await page.clock.pauseAt(new Date(Date.now() + 1000));
      const latch = page.locator('#latch');
      const latchAction = () => mobile ? holdTouch('#latch', 32) : page.keyboard.press('Space');
      const hoist = (up, duration) => mobile ? holdTouch('[data-action="' + (up ? 'up' : 'down') + '"]', duration) : holdKey(up ? 'q' : 'e', duration);
      await latchAction();
      assert.match(await page.locator('#message').textContent(), /lower to 2/i);
      await hoist(false, 770);
      await wait(150);
      await latchAction();
      assert.equal(await latch.textContent(), 'Release',
        await page.locator('#message').textContent() + ' Height ' + await page.locator('#height').textContent());
      await hoist(true, 1060);
      await wait(480);
      assert.ok(Number(await page.locator('#height').textContent()) > 24);
      if (mobile) {
        const stick = page.locator('[data-stick]');
        const dimensions = await stick.boundingBox();
        assert.ok(dimensions.y >= 0 && dimensions.y + dimensions.height <= viewport.height);
        await holdTouch('[data-stick]', 3000, [45, 0]);
        await holdTouch('[data-stick]', 78, [0, -45]);
      } else {
        await holdKey('ArrowRight', 3000);
        await holdKey('ArrowUp', 78);
      }
      await wait(3450);
      assert.match(await page.locator('#telemetry').textContent(), /Pad Δ [0-5]\./);
      await hoist(false, 1380);
      await wait(290);
      await latchAction();
      assert.match(await page.locator('#result-title').textContent(), /Cargo delivered/);
      const result = await page.locator('#result-score').textContent();
      assert.match(result, /^[0-9]+\/100 · Precision/);
      await page.clock.resume();
      await tap(page.locator('#next'));
      assert.match(await page.locator('#job option:checked').textContent(), /Foundry/);
      assert.match(await page.locator('#rig option:checked').textContent(), /Heavy carrier/);

      if (process.env.GAME_QA_SCREENSHOT_DIR) {
        await tap(page.getByRole('button', { name: 'Start lift' }));
        await page.screenshot({ path: resolve(process.env.GAME_QA_SCREENSHOT_DIR, mobile ? 'pat-mobile.png' : 'pat-desktop.png'), fullPage: true });
      }
      await context.setOffline(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.locator('#job option:checked').waitFor({ state: 'attached' });
      assert.match(await page.locator('#job option:checked').textContent(), /Foundry/);
      await tap(page.getByRole('button', { name: 'Start lift' }));
      assert.equal(await page.locator('#controls').isVisible(), true);
      const offline = await page.evaluate(async () => {
        const ok = async (path, options) => {
          try { return (await fetch(path, options)).ok; } catch { return false; }
        };
        return {
          manifest: await ok('manifest.webmanifest?offline=1'),
          model: await ok('model.mjs'),
          foreign: await ok('/games/catalog.json'),
          uncached: await ok('sprite.json'),
          post: await ok('model.mjs', { method: 'POST' })
        };
      });
      assert.deepEqual(offline, { manifest: true, model: true, foreign: false, uncached: false, post: false });

      async function calculate(id, inputs, expected) {
        const section = page.locator('#' + id);
        for (const [name, value] of Object.entries(inputs)) {
          const field = section.locator('[name="' + name + '"]');
          if (name === 'pair') await field.selectOption(value);
          else await field.fill(value);
        }
        const submit = section.getByRole('button', { name: 'Calculate' });
        if (mobile) await tap(submit);
        else { await submit.focus(); await page.keyboard.press('Enter'); }
        assert.match(await section.getByRole('status').textContent(), expected);
      }

      // First visit to the calculator is offline, after only the game was loaded online.
      await page.evaluate(() => window.scrollTo(0, 0));
      await tap(page.getByRole('link', { name: 'Rigging calculator' }));
      await page.getByRole('heading', { name: 'Rigging Calculator' }).waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await calculate('units', { value: '10', pair: 'ft m' }, /^3.048 m$/);
      await calculate('volume', { volume: '2', density: '7850' }, /^Mass 15700 kg · Weight 153964 N$/);
      await calculate('sling', { weight: '10000', angle: '30' }, /^Tension per leg 10000 N$/);
      await calculate('sling', { angle: '0' }, /outside its valid range/);
      await calculate('cg', { rows: '2,-2,1,4\n6,2,5,0' }, /^X 1 m · Y 4 m · Z 1 m$/);
      await calculate('cg', { rows: '2,,1,4' }, /4 comma-separated finite numbers/);
      await calculate('cg', { rows: '<img src=x onerror=alert(1)>' }, /4 comma-separated finite numbers/);
      assert.equal(await page.locator('#cg img').count(), 0);
      await calculate('beam', { span: '10', rows: '1000,2\n2000,7' }, /^Left 1400 N · Right 1600 N$/);
      await calculate('reach', { length: '10', angle: '90', height: '2', offset: '1' }, /^Radius 1 m · Tip height 12 m$/);
      await calculate('pressure', { force: '25000', area: '.5' }, /^Average pressure 50000 Pa$/);
      await page.locator('#pressure [name="area"]').fill('');
      assert.equal(await page.locator('#pressure output').textContent(), '');
      await page.goto(game + 'calculator?source=offline');
      await page.getByRole('heading', { name: 'Rigging Calculator' }).waitFor();

      await page.goto(game + 'install.html');
      assert.equal(await page.title(), 'Install ' + title);
      await page.goto(game + 'install?source=offline');
      assert.equal(await page.title(), 'Install ' + title);
      assert.deepEqual(await page.locator('img').evaluate(async icon => {
        await icon.decode();
        return [icon.naturalWidth, icon.naturalHeight];
      }), [192, 192]);
      if (!mobile) {
        await page.evaluate(() => {
          localStorage.removeItem('sohstx-game-pat-crane');
          const legacyKey = 'sohstx-game-' + String.fromCharCode(110, 105, 99, 107, 103) + '-crane';
          localStorage.setItem(legacyKey, JSON.stringify({
            name: 'Pat Crane Operator', version: 1, data: { best: [90, 83], muted: true }
          }));
        });
        await page.goto(game);
        await page.locator('#job option:checked').waitFor({ state: 'attached' });
        assert.match(await page.locator('#job option:checked').textContent(), /North dock/);
        assert.match(await page.locator('#rig option:checked').textContent(), /Long boom/);
        await page.getByText('Workshop', { exact: false }).first().click();
        await page.getByLabel('Fit swing damper').check();
        await page.reload();
        assert.equal(await page.locator('#damper').isChecked(), true);
        assert.equal(await page.evaluate(() =>
          JSON.parse(localStorage.getItem('sohstx-game-pat-crane')).version), 2);
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(external, []);
      console.log((mobile ? 'Mobile' : 'Desktop') + ' ' + browser.version() + ' · ' + result);
    } finally {
      await browser.close();
    }
  });
}
