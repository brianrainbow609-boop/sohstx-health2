const cards = document.querySelector('#cards');
const count = document.querySelector('#count');
const categoryNav = document.querySelector('#game-genres');
const viewNav = document.querySelector('#game-views');
const planned = document.querySelector('#game-planned');
const genreNames = {
  adventure: 'Adventure', simulation: 'Simulation', strategy: 'Strategy',
  arcade: 'Arcade', action: 'Action', fighting: 'Fighting', sports: 'Sports'
};
const filters = { featured: 'Featured', recent: 'Recently opened', favorites: 'Favorites' };
const storageKey = 'sohstx-game-library-v1';

function readLibrary() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return {
      favorites: new Set(Array.isArray(saved?.favorites) ? saved.favorites : []),
      recent: Array.isArray(saved?.recent) ? saved.recent : []
    };
  } catch {
    return null;
  }
}

let local = readLibrary() ?? { favorites: new Set(), recent: [] };

function saveLibrary() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ favorites: [...local.favorites], recent: local.recent }));
  } catch {
    // Use the in-memory selection when browser storage is unavailable.
  }
}

function createFilter(label, genre, view, current) {
  const link = document.createElement('a');
  const query = new URLSearchParams();
  if (genre) query.set('genre', genre);
  if (view) query.set('view', view);
  link.className = 'game-filter';
  link.href = '/games/' + (query.size ? '?' + query : '') + '#library';
  link.textContent = label;
  if (current) link.setAttribute('aria-current', 'page');
  return link;
}

function addFilters(genre, view, categories) {
  categoryNav.append(
    createFilter('All genres', '', view, !genre),
    ...categories.map(([id, label]) => createFilter(label, id, view, genre === id))
  );
  viewNav.append(
    createFilter('Featured', genre, 'featured', view === 'featured'),
    createFilter('All games', genre, '', !view)
  );
  const personal = document.createElement('details');
  personal.className = 'library-personal';
  const summary = document.createElement('summary');
  summary.textContent = 'My Library';
  personal.open = view === 'recent' || view === 'favorites';
  personal.append(summary, ...['recent', 'favorites'].map(
    id => createFilter(filters[id], genre, id, view === id)
  ));
  viewNav.append(personal);
}
function makeGameCard(game, render, titleTag = 'h3') {
  const template = document.createElement('template');
  template.innerHTML = '<article><div class="cover"><img alt="" loading="lazy"><span></span></div><div class="copy"><' + titleTag + '></' + titleTag + '> <p></p><div class="actions"><a class="primary">Play</a><a class="secondary">Install</a><button type="button" class="game-favorite">☆</button></div></div></article>';
  const card = template.content.firstElementChild;
  card.querySelector('img').src = game.artUrl?.startsWith('/games/art/')
    ? game.artUrl : '/games/art/' + game.art + '.webp';
  card.querySelector('.cover span').textContent = game.genre;
  card.querySelector(titleTag).textContent = game.title;
  card.querySelector('p').textContent = game.description;
  const play = card.querySelector('.primary');
  play.href = '/' + game.dir + '/';
  play.setAttribute('aria-label', 'Play ' + game.title);
  play.addEventListener('click', () => {
    local = readLibrary() ?? local;
    local.recent = [game.dir, ...local.recent.filter(dir => dir !== game.dir)].slice(0, 10);
    saveLibrary();
  });
  const install = card.querySelector('.secondary');
  install.href = game.installUrl || '/' + game.dir + '/install.html';
  install.setAttribute('aria-label', 'Install ' + game.title);
  if (game.installable === false) install.remove();
  const favorite = card.querySelector('.game-favorite');
  favorite.title = 'Favorite ' + game.title;
  favorite.setAttribute('aria-label', 'Favorite ' + game.title);
  function updateFavorite() {
    const selected = local.favorites.has(game.dir);
    favorite.setAttribute('aria-pressed', String(selected));
    favorite.textContent = selected ? '★' : '☆';
  }
  updateFavorite();
  favorite.addEventListener('click', () => {
    const wasFavorite = favorite.getAttribute('aria-pressed') === 'true';
    local = readLibrary() ?? local;
    if (wasFavorite) local.favorites.delete(game.dir);
    else local.favorites.add(game.dir);
    saveLibrary();
    if (new URLSearchParams(location.search).get('view') === 'favorites' && !local.favorites.has(game.dir)) {
      card.remove();
      const remaining = cards.querySelectorAll('article').length;
      count.textContent = remaining + (remaining === 1 ? ' game' : ' games');
      if (remaining === 0) render();
      viewNav.querySelector('[aria-current="page"]')?.focus();
      return;
    }
    updateFavorite();
  });
  return card;
}

async function renderLibrary() {
  const catalogRequest = fetch('/games/catalog.json', { cache: 'no-store' });
  const plannedRequest = fetch('/games/planned.json', { cache: 'no-store' }).catch(() => null);
  const catalogResponse = await catalogRequest;
  if (!catalogResponse.ok) throw new Error('Catalog unavailable');
  const games = await catalogResponse.json();
  const declared = new Set(games.map(game => game.category));
  const categories = Object.entries(genreNames).filter(([id]) => declared.has(id));
  const params = new URLSearchParams(location.search);
  const requestedGenre = params.get('genre');
  const genre = categories.some(([id]) => id === requestedGenre) ? requestedGenre : '';
  const view = Object.hasOwn(filters, params.get('view')) ? params.get('view') : '';
  addFilters(genre, view, categories);
  function render() {
    let visible = genre ? games.filter(game => game.category === genre) : games;
    if (view === 'recent') {
      const byDir = new Map(visible.map(game => [game.dir, game]));
      visible = local.recent.map(dir => byDir.get(dir)).filter(Boolean);
    } else if (view === 'favorites') {
      visible = visible.filter(game => local.favorites.has(game.dir));
    } else if (view === 'featured') {
      visible = visible.filter(game => game.featured);
    }
    const entries = [];
    if (!genre && !view) {
      const groups = new Map(Object.keys(genreNames).map(id => [id, []]));
      for (const game of visible) {
        const id = Object.hasOwn(genreNames, game.category) ? game.category : 'other';
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id).push(game);
      }
      for (const [id, gamesInGenre] of groups) {
        if (!gamesInGenre.length) continue;
        const section = document.createElement('section');
        const heading = document.createElement('h3');
        const grid = document.createElement('div');
        section.className = 'genre-group';
        heading.id = 'genre-group-' + id;
        heading.textContent = genreNames[id] ?? 'Other games';
        section.setAttribute('aria-labelledby', heading.id);
        grid.className = 'grid';
        grid.append(...gamesInGenre.map(game => makeGameCard(game, render, 'h4')));
        section.append(heading, grid);
        entries.push(section);
      }
    } else {
      entries.push(...visible.map(game => makeGameCard(game, render)));
    }
    cards.replaceChildren(...entries);
    count.textContent = visible.length + (visible.length === 1 ? ' game' : ' games');
    if (visible.length === 0) {
      const empty = document.createElement('p');
      empty.textContent = view === 'recent' ? 'Open a game to see it here.' : view === 'favorites' ? 'Favorite a game to see it here.' : 'No games in this view.';
      cards.append(empty);
    }
  }
  render();
  const plannedResponse = await plannedRequest;
  if (plannedResponse?.ok) {
    const titles = await plannedResponse.json();
    for (const title of titles) {
      const item = document.createElement('li');
      item.textContent = title;
      planned.querySelector('ul').append(item);
    }
    planned.hidden = titles.length === 0;
  }
}
renderLibrary().catch(() => { if (!cards.firstElementChild) cards.textContent = 'The game library could not load. Refresh to try again.'; });
function revealInstallGuide() {
  if (location.hash === '#install') document.querySelector('#install').open = true;
}
window.addEventListener('hashchange', revealInstallGuide);
revealInstallGuide();
