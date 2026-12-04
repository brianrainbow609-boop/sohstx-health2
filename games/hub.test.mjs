import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

test('genre and view links preserve the other active filter', async () => {
  const nav = () => ({ links: [], append(...links) { this.links.push(...links); } });
  let chooseGenre;
  const genreNav = { options: [], add(option) { this.options.push(option); }, addEventListener(type, listener) { chooseGenre = listener; } };
  const viewNav = nav();
  const elements = {
    '#game-genres': genreNav, '#game-views': viewNav, '#planned': { hidden: true },
    '#cards': { replaceChildren() {}, append() {} }, '#count': {},
    'a[href="#install"]': { addEventListener() {} }
  };
  const code = readFileSync(new URL('./hub.js', import.meta.url), 'utf8');
  const context = {
    URL, URLSearchParams, Option: function (label, value, defaultSelected, selected) { Object.assign(this, {label, value, selected}); },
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
    fetch: async url => ({ ok: url === '/games/catalog.json', json: async () => [] })
  };
  await runInNewContext(code.replace('renderLibrary().catch', 'const rendering = renderLibrary().catch') + '\nrendering;', context);
  const link = (group, label) => group.links.flatMap(item => item.children ?? [item]).find(item => item.textContent === label);
  const query = (group, label) => new URL(link(group, label).href).search;
  assert.equal(genreNav.options.find(option => option.label === 'Sports').selected, true);
  genreNav.value = 'strategy';
  chooseGenre();
  assert.equal(context.location.search, '?genre=strategy&view=recent');
  genreNav.value = '';
  chooseGenre();
  assert.equal(context.location.search, '?view=recent');
  assert.equal(query(viewNav, 'Favorites'), '?genre=sports&view=favorites');
  assert.equal(query(viewNav, 'All games'), '?genre=sports');
  assert.equal(link(viewNav, 'Recently opened')['aria-current'], 'page');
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
