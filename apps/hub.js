import { mountExtraTools } from './hub-extra.js';

mountExtraTools(document.querySelector('.utility-grid'));

const favoriteKey = 'sohstx-app-hub-favorites-v1';
const tools = Array.from(document.querySelectorAll('[data-tool]'));
const search = document.querySelector('#tool-search');
const category = document.querySelector('#tool-category');
const onlyFavorites = document.querySelector('#only-favorites');
const empty = document.querySelector('#tool-empty');
const unitLengths = { mi: 1609.344, km: 1000, m: 1, ft: 0.3048, in: 0.0254 };
const number = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 10 });
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const wordSegmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'word' }) : null;

function readFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(favoriteKey) ?? '[]');
    return new Set(Array.isArray(saved) ? saved : []);
  } catch {
    return new Set();
  }
}

const favorites = readFavorites();

function filterTools() {
  const query = search.value.trim().toLowerCase();
  for (const card of tools) {
    card.hidden = !card.dataset.search.includes(query)
      || (category.value !== '' && card.dataset.category !== category.value)
      || (onlyFavorites.checked && !favorites.has(card.dataset.tool));
  }
  empty.hidden = tools.some(card => !card.hidden);
}

function renderFavorite(card) {
  const button = card.querySelector('[data-favorite]');
  button.setAttribute('aria-pressed', String(favorites.has(card.dataset.tool)));
}

function showResult(card) {
  const field = name => card.querySelector('[data-input="' + name + '"]');
  const output = card.querySelector('output');
  const value = name => field(name).validity.valid ? field(name).valueAsNumber : NaN;
  let result;
  switch (card.dataset.tool) {
    case 'percentage': {
      const calculated = (value('percent') / 100) * value('base');
      result = Number.isFinite(calculated) ? number.format(calculated) : 'Enter a percent and a number.';
      break;
    }
    case 'converter': {
      const to = field('to').value;
      const factor = unitLengths[field('from').value] / unitLengths[to];
      const calculated = value('length') * factor;
      result = Number.isFinite(calculated) ? number.format(calculated) + ' ' + to : 'Enter a nonnegative length.';
      break;
    }
    case 'tip': {
      const bill = value('bill');
      const tip = bill * (value('tip') / 100);
      const total = bill + tip;
      const people = value('people');
      result = Number.isFinite(total) && Number.isSafeInteger(people) && people > 0
        ? currency.format(total / people) + ' per person · ' + currency.format(tip) + ' tip · ' + currency.format(total) + ' total'
        : 'Enter a bill, a tip percent, and a whole number of people.';
      break;
    }
    case 'words': {
      const text = field('text').value;
      const words = wordSegmenter
        ? Array.from(wordSegmenter.segment(text)).filter(segment => segment.isWordLike).length
        : text.trim().split(/\s+/).filter(Boolean).length;
      result = number.format(words) + ' words · ' + number.format(Array.from(text).length) + ' characters';
      break;
    }
  }
  output.textContent = result;
}

for (const card of tools) {
  renderFavorite(card);
  if (!card.hasAttribute('data-extra-tool')) {
    showResult(card);
    card.addEventListener('input', () => showResult(card));
  }
  card.querySelector('[data-favorite]').addEventListener('click', () => {
    const id = card.dataset.tool;
    if (favorites.has(id)) favorites.delete(id);
    else favorites.add(id);
    try {
      localStorage.setItem(favoriteKey, JSON.stringify([...favorites]));
    } catch {
      // Favorites remain available for the current page session.
    }
    renderFavorite(card);
    filterTools();
  });
}
search.addEventListener('input', filterTools);
category.addEventListener('change', filterTools);
onlyFavorites.addEventListener('change', filterTools);
filterTools();
