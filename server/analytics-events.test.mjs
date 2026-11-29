import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../sohstx-analytics.js', import.meta.url), 'utf8');
function simulate(path, { referrer = 'https://example.test/games/', consent = 'accepted', start = false } = {}) {
  const location = new URL(path, 'https://example.test');
  const emitted = [];
  let click;
  let options;
  const posthog = {
    __SV: 1,
    init(_, configured) { options = configured; configured.loaded(this); },
    capture(event, properties) {
      const clean = options.before_send({ event, properties: { ...properties, secret_fixture: 'omit', '$referrer': 'omit' } });
      if (clean) emitted.push(clean);
    }
  };
  class Element {
    closest(pattern) { return pattern.includes('button#start') ? { id: 'start-game' } : null; }
  }
  const document = {
    currentScript: { dataset: { posthogToken: 'synthetic', posthogHost: 'https://example.test' } },
    referrer, readyState: 'complete',
    getElementById: () => null,
    createElement: () => ({style: {}, addEventListener() {}}),
    body: { append() {} },
    addEventListener(event, handler) { if (event === 'click') click = handler; }
  };
  vm.runInNewContext(source, { window: {posthog, addEventListener() {}}, document, location, URL, Element, localStorage: {getItem: () => consent} });
  if (start) click({target:new Element()});
  return emitted;
}

test('hub game opens use the released game slugs', () => {
  for (const [path, slug] of [['/games/hectors-pool-hall/', 'hectors-pool-hall'], ['/Robert/', 'robert']]) {
    const events = simulate(path);
    assert.equal(events.find(e => e.event === 'sohstx_game_open')?.properties.game_slug, slug);
  }
});
test('both install URL forms produce exactly one install event and no game open', () => {
  for (const ending of ['install', 'install.html', 'install/']) {
    const events = simulate('/games/hectors-pool-hall/' + ending);
    assert.equal(events.filter(e => e.event === 'sohstx_game_install_open').length, 1);
    const props = events.find(e => e.event === 'sohstx_game_install_open').properties;
    assert.equal(props.game_slug, 'hectors-pool-hall');
    assert.equal(props.entry_source, 'game_hub');
    assert.equal(events.filter(e => e.event === 'sohstx_game_open').length, 0);
  }
});
test('game starts use the catalog slug and a sanitized payload after consent', () => {
  const events = simulate('/games/hectors-pool-hall/?fixture=exclude#exclude', {start: true});
  const event = events.find(e => e.event === 'sohstx_game_started');
  assert.equal(event.properties.game_slug, 'hectors-pool-hall');
  assert.equal(event.properties.$current_url, 'https://example.test/games/hectors-pool-hall/');
  assert.equal(event.properties.$geoip_disable, true);
  assert.equal(Object.hasOwn(event.properties, '$referrer'), false);
  assert.equal(Object.hasOwn(event.properties, 'secret_fixture'), false);
  assert.equal(simulate('/games/hectors-pool-hall/', {consent: 'declined', start: true}).length, 0);
});
test('unknown and offsite routes do not emit game navigation or start actions', () => {
  assert.deepEqual(simulate('/games/unknown/', {start: true}).map(e=>e.event), ['$pageview']);
  assert.deepEqual(simulate('/games/hectors-pool-hall/', {referrer:'https://other.test/games/'}).map(e=>e.event), ['$pageview']);
});
