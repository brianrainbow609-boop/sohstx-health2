import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { test } from 'node:test';

const installed = process.env.TLOVES_PLAYWRIGHT;
const { chromium } = await import(installed ? pathToFileURL(resolve(installed)).href : 'playwright');
const root = fileURLToPath(new URL('../..', import.meta.url));
const mime = { html: 'text/html', mjs: 'text/javascript', js: 'text/javascript', css: 'text/css',
  webmanifest: 'application/manifest+json', png: 'image/png' };
const server = createServer(async (req, res) => {
  let path = new URL(req.url, 'http://localhost').pathname;
  if (/\/(city|install)\.html$/.test(path)) {
    res.writeHead(308, { Location: path.slice(0, -5) }).end();
    return;
  }
  if (/\/(city|install)$/.test(path)) path += '.html';
  const file = resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
  try {
    if (!file.startsWith(resolve(root) + sep)) throw new Error('Outside fixture');
    const content = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[file.split('.').pop()] || 'application/octet-stream' });
    res.end(content);
  } catch {
    res.writeHead(404).end();
  }
});

test('touch city play, reload, legacy save, and offline navigation', { timeout: 60000 }, async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.TLOVES_BROWSER || undefined });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = 'http://127.0.0.1:' + server.address().port + '/games/tloves-city-builder/';
    const legacyKey = 'sohstx.tloves.city.v1';
    await page.goto(url);
    await page.getByRole('heading', { name: 'TLoves City Builder 2.0' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/games/tloves-city-builder/city');
    await page.goto(url + '?mode=survival');
    await page.getByRole('button', { name: /Gather/ }).click();
    await page.getByRole('button', { name: /End day/ }).click();
    const legacy = await page.evaluate(key => localStorage.getItem(key), legacyKey);
    assert.equal(JSON.parse(legacy).day, 2);
    await page.getByRole('link', { name: 'City Builder 2.0' }).click();
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    const canvas = page.locator('#map');
    for (const [name, x, y] of [
      ['Power plant', -2, -1], ['Water tower', 2, -1], ['Residential', -1, -1],
      ['Residential', -2, 1], ['Residential', 1, 1], ['Commercial', 1, -1], ['Industrial', 2, 1],
    ]) {
      await page.getByRole('button', { name: new RegExp('^' + name) }).tap();
      await canvas.scrollIntoViewIfNeeded();
      const rect = await canvas.boundingBox();
      await canvas.tap({ position: { x: rect.width / 2 + x * 26, y: rect.height / 2 + y * 26 } });
      assert.equal(await page.locator('#status').textContent(), name + ' placed.');
    }
    await page.getByRole('button', { name: 'Advance month' }).tap();
    await page.getByRole('button', { name: 'Advance month' }).tap();
    assert.match(await page.locator('#stats').innerText(), /Population\s+24/);
    assert.equal(await page.getByRole('button', { name: /Clinic/ }).isEnabled(), true);
    await page.locator('#view').selectOption('traffic');
    assert.match(await page.locator('#legend').innerText(), /congested/);
    await page.getByRole('button', { name: 'Inspect' }).tap();
    await canvas.focus();
    await page.keyboard.press('ArrowRight');
    const selected = await page.locator('#plot').textContent();
    assert.match(selected, /^68, 66/);
    await page.getByRole('button', { name: 'Overview' }).tap();
    await page.getByRole('button', { name: 'City Hall', exact: true }).tap();
    assert.match(await page.locator('#plot').innerText(), /City Hall/);
    await context.setOffline(true);
    await page.goto(url + 'city');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#stats').textContent.includes('Population24'));
    assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), legacy);
    await page.getByRole('link', { name: 'Classic Survival' }).tap();
    assert.match(await page.locator('#clock').innerText(), /Day 2/);
    await page.getByRole('button', { name: /End day/ }).tap();
    assert.match(await page.locator('#clock').innerText(), /Day 3/);
    const beforeRaid = await page.evaluate(key => localStorage.getItem(key), legacyKey);
    await page.getByRole('button', { name: /End day/ }).tap();
    assert.match(await page.locator('#clock').innerText(), /Under siege/);
    assert.notEqual(await page.evaluate(key => localStorage.getItem(key), legacyKey), beforeRaid);
    await page.getByRole('link', { name: 'City Builder 2.0' }).tap();
    await page.waitForFunction(() => document.querySelector('#stats').textContent.includes('Population24'));
    await page.goto(url + 'install');
    await page.getByRole('heading', { name: 'Install the game' }).waitFor();
    await page.getByRole('link', { name: 'Play TLoves City Builder' }).tap();
    await page.getByRole('heading', { name: 'TLoves City Builder 2.0' }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
  }
});
