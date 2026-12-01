import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';

const { chromium } = createRequire(import.meta.url)(process.env.SOH_LAR_PLAYWRIGHT || 'playwright');
const base = process.env.GAME_QA_BASE_URL || 'http://127.0.0.1:4173';
const saveKey = 'sohstx-game-sohlar-alpha';
let browser;

before(async () => {
  browser = await chromium.launch({ executablePath: process.env.SOH_LAR_CHROMIUM || undefined });
});
after(async () => browser?.close());

async function open(options, exercise) {
  const context = await browser.newContext(options);
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await exercise(page, context);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

test('desktop launches from the Hub, flies, interrupts warp, and restores a raider fight', async () => {
  await open({ viewport: { width: 1365, height: 900 } }, async page => {
    assert.ok((await page.goto(base + '/games/?genre=simulation#library')).ok());
    await page.getByRole('link', { name: 'Play SohLar Alpha 0.1' }).click();
    assert.match(page.url(), /\/games\/sohlar\/$/);
    await page.getByRole('button', { name: 'Buy ore' }).click();
    await page.keyboard.press('KeyE');
    await page.keyboard.down('KeyD');
    await page.waitForFunction(() => /Speed [2-9][0-9]/.test(document.querySelector('#telemetry').textContent));
    await page.keyboard.up('KeyD');
    await page.locator('#course').selectOption('port-3');
    await page.getByRole('button', { name: 'Autopilot', exact: true }).click();
    await page.locator('#rate').click();
    await page.locator('#rate').click();
    await page.waitForFunction(() => document.querySelector('#contact').textContent.includes('Raider contact'));
    assert.equal(await page.locator('#rate').textContent(), 'Time ×1');
    assert.equal(await page.locator('#rate').isDisabled(), true);
    await page.reload();
    assert.match(await page.locator('#telemetry').textContent(), /Ore 1\/8.*Raider/);
    await page.locator('canvas').click();
    await page.keyboard.down('Shift');
    await page.keyboard.down('Space');
    await page.waitForFunction(() => document.querySelector('#contact').textContent.includes('Raider defeated'));
    await page.keyboard.up('Space');
    await page.keyboard.up('Shift');
    assert.match(await page.locator('#telemetry').textContent(), /133 cr/);
  });
});

test('mobile joystick and brake coexist, release cleanly, and retain station progress after rotation', async () => {
  await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, async (page, context) => {
    assert.ok((await page.goto(base + '/games/sohlar/')).ok());
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    assert.ok(await fits());
    await page.getByRole('button', { name: 'Launch' }).tap();
    const stick = page.locator('[data-stick]');
    const brake = page.getByRole('button', { name: 'Brake' });
    await stick.scrollIntoViewIfNeeded();
    const origin = await stick.boundingBox();
    const button = await brake.boundingBox();
    const thrust = { x: origin.x + origin.width * .85, y: origin.y + origin.height * .5, id: 1 };
    const stop = { x: button.x + button.width * .5, y: button.y + button.height * .5, id: 2 };
    const cdp = await context.newCDPSession(page);
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [thrust]);
    await page.waitForFunction(() => /Speed [1-9][0-9]/.test(document.querySelector('#telemetry').textContent));
    await touch('touchStart', [thrust, stop]);
    assert.equal(await brake.getAttribute('data-held'), '');
    await page.waitForFunction(() => /Speed [0-3] ·/.test(document.querySelector('#telemetry').textContent));
    await touch('touchCancel', []);
    assert.equal(await stick.getAttribute('data-held'), null);
    assert.equal(await brake.getAttribute('data-held'), null);
    await page.getByRole('button', { name: 'Dock', exact: true }).tap();
    await page.getByRole('button', { name: 'Buy ore' }).tap();
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).data.cargo, saveKey), 1);
    await page.setViewportSize({ width: 844, height: 390 });
    await page.reload();
    assert.ok(await fits());
    assert.match(await page.locator('#telemetry').textContent(), /Ore 1\/8/);
    assert.equal(await stick.isVisible(), true);
  });
});
