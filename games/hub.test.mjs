import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

test('genre and view links preserve the other active filter', async () => {
  const nav = () => ({ links: [], append(...links) { this.links.push(...links); } });
  const genreNav = nav();
  const viewNav = nav();
  const elements = {
    '#game-genres': genreNav, '#game-views': viewNav, '#planned': { hidden: true },
    '#cards': { replaceChildren() {}, append() {} }, '#count': {},
    'a[href="#install"]': { addEventListener() {} }
  };
  const code = readFileSync(new URL('./hub.js', import.meta.url), 'utf8');
  const context = {
    URL, URLSearchParams,
    location: new URL('https://example.test/games/?genre=sports&view=recent'),
    localStorage: { getItem: () => null },
    window: { addEventListener() {} },
    document: {
      querySelector: selector => elements[selector],
      createElement: () => ({
        set href(value) { this.url = new URL(value, 'https://example.test').href; },
        get href() { return this.url; },
        setAttribute(key, value) { this[key] = value; },
        append(...children) { this.children = children; }
      })
    },
    fetch: async url => ({ ok: url === '/games/catalog.json',
      json: async () => [{ category: 'sports' }, { category: 'strategy' }] })
  };
  await runInNewContext(code.replace('renderLibrary().catch', 'const rendering = renderLibrary().catch') + '\nrendering;', context);
  const link = (group, label) => group.links.flatMap(item => item.children ?? [item]).find(item => item.textContent === label);
  const query = (group, label) => new URL(link(group, label).href).search;
  assert.equal(link(genreNav, 'Sports')['aria-current'], 'page');
  assert.equal(query(genreNav, 'Strategy'), '?genre=strategy&view=recent');
  assert.equal(query(genreNav, 'All genres'), '?view=recent');
  assert.equal(link(genreNav, 'Adventure'), undefined);
  assert.equal(query(viewNav, 'Favorites'), '?genre=sports&view=favorites');
  assert.equal(query(viewNav, 'All games'), '?genre=sports');
  assert.equal(link(viewNav, 'Recently opened')['aria-current'], 'page');
});

function element(tag) {
  const children = [];
  const selectors = new Map();
  return {
    tag, children, attributes: {}, listeners: {},
    append(...items) { children.push(...items); },
    replaceChildren(...items) { children.splice(0, children.length, ...items); },
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name]; },
    addEventListener(name, listener) { this.listeners[name] = listener; },
    querySelector(selector) {
      if (!selectors.has(selector)) selectors.set(selector, element(selector));
      return selectors.get(selector);
    },
    remove() { this.removed = true; },
  };
}

const catalog = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'));
const hub = readFileSync(new URL('./hub.js', import.meta.url), 'utf8');

async function render(url, games = catalog) {
  const cards = element('cards'), genres = element('genres'), views = element('views'), writes = [];
  const elements = { '#cards': cards, '#count': {}, '#game-genres': genres, '#game-views': views };
  const context = {
    URL, URLSearchParams, location: new URL(url, 'https://example.test'),
    localStorage: { getItem: () => '{"favorites":["games/tempest-delver"],"recent":[]}', setItem: (...args) => writes.push(args) },
    window: { addEventListener() {} },
    document: {
      querySelector: selector => elements[selector],
      createElement: tag => tag === 'template' ? { content: { firstElementChild: element('article') } } : element(tag),
    },
    fetch: async url => ({ ok: url === '/games/catalog.json', json: async () => games }),
  };
  await runInNewContext(hub.replace('renderLibrary().catch', 'const rendering = renderLibrary().catch') + '\nrendering;', context);
  assert.equal(cards.textContent, undefined, 'Hub script must render without falling back to the error message');
  const collect = node => node.tag === 'article' ? [node] : node.children.flatMap(collect);
  const rendered = collect(cards);
  return { genres, rendered, writes };
}

const urls = nodes => nodes.map(card => [card.querySelector('.primary').href,
  card.querySelector('.secondary').removed ? null : card.querySelector('.secondary').href]);
const expectedUrls = entries => entries.map(game => ['/' + game.dir + '/',
  game.installable === false ? null : game.installUrl || '/' + game.dir + '/install.html']);

test('All genres preserves catalog membership and every genre keeps original order and URLs', async () => {
  const all = await render('/games/');
  assert.equal(all.genres.children[0].textContent, 'All genres');
  assert.equal(all.genres.children[0].attributes['aria-current'], 'page');
  assert.deepEqual(urls(all.rendered).sort(), expectedUrls(catalog).sort());
  assert.equal(all.writes.length, 0);
  const declared = new Set(catalog.map(game => game.category));
  assert.deepEqual(new Set(all.genres.children.slice(1).map(link =>
    new URL(link.href, 'https://example.test').searchParams.get('genre'))), declared);
  for (const link of all.genres.children.slice(1)) {
    const category = new URL(link.href, 'https://example.test').searchParams.get('genre');
    const filtered = await render(link.href);
    assert.deepEqual(urls(filtered.rendered), expectedUrls(catalog.filter(game => game.category === category)));
    assert.equal(filtered.writes.length, 0);
  }
  const invalid = await render('/games/?genre=made-up');
  assert.deepEqual(urls(invalid.rendered).sort(), expectedUrls(catalog).sort());
  const uncategorized = { ...catalog[0], dir: 'games/mystery-test', category: undefined };
  const other = await render('/games/', [...catalog, uncategorized]);
  assert(urls(other.rendered).some(([launch]) => launch === '/games/mystery-test/'));
  assert.equal(other.genres.children.length, all.genres.children.length);
  all.rendered[0].querySelector('.primary').listeners.click();
  assert.equal(all.writes[0][0], 'sohstx-game-library-v1');
  assert.deepEqual(JSON.parse(all.writes[0][1]), { favorites: ['games/tempest-delver'],
    recent: [all.rendered[0].querySelector('.primary').href.slice(1, -1)] });
});

test('the catalog renders while optional planned titles are still loading', async () => {
  const count = {};
  const cards = { replaceChildren() {}, append() {} };
  const nav = { append() {}, add() {}, addEventListener() {} };
  const elements = {
    '#cards': cards, '#count': count, '#game-genres': nav, '#game-views': nav,
    'a[href="#install"]': { addEventListener() {} }
  };
  let finishPlanned;
  const pending = new Promise(resolve => { finishPlanned = resolve; });
  const code = readFileSync(new URL('./hub.js', import.meta.url), 'utf8');
  const rendering = runInNewContext(code.replace('renderLibrary().catch', 'const rendering = renderLibrary().catch') + '\nrendering;', {
    URLSearchParams, Option: function () {}, location: { search: '' }, localStorage: { getItem: () => null },
    window: { addEventListener() {} },
    document: {
      querySelector: selector => elements[selector],
      createElement: () => ({ setAttribute() {}, append() {} })
    },
    fetch: url => url.endsWith('/planned.json') ? pending : Promise.resolve({ ok: true, json: async () => [] })
  });
  try {
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(count.textContent, '0 games');
  } finally {
    finishPlanned({ ok: false });
    await rendering;
  }
});
