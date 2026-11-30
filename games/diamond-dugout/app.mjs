import { advanceDay, clubs, createSeason, positions, rankedStandings, restoreSeason, saveKey, schedule, seasonLength, signPlayer, tactics } from './sim.mjs';

const element = id => document.getElementById(id);
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
let message = '';
let storageError = '';
let season;
try {
  const raw = localStorage.getItem(saveKey);
  season = raw === null ? createSeason() : restoreSeason(raw);
} catch {
  season = createSeason();
  storageError = 'The existing save could not be loaded. Starting with a fresh roster.';
}

function save() {
  try {
    localStorage.setItem(saveKey, JSON.stringify(season));
    storageError = '';
  } catch {
    storageError = 'Progress could not be saved on this device.';
  }
}

function node(tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}

function row(parent, cells) {
  const tr = document.createElement('tr');
  cells.forEach((value, index) => {
    const cell = document.createElement(index === 0 ? 'th' : 'td');
    if (index === 0) cell.scope = 'row';
    if (value instanceof Node) cell.append(value);
    else cell.textContent = value;
    tr.append(cell);
  });
  parent.append(tr);
  return tr;
}

function score(game) {
  return clubs[game.away] + ' ' + game.visitor + ' at ' + clubs[game.home] + ' ' + game.host;
}

function render() {
  const focus = document.activeElement?.id;
  const finished = season.day === seasonLength;
  const ranked = rankedStandings(season);
  const summary = 'Season ' + season.year + ' · ' + season.day + '/' + seasonLength + ' games · ' + currency.format(season.budget);
  element('status').textContent = [summary, message, storageError].filter(Boolean).join(' | ');
  const play = element('play');
  play.disabled = finished;
  play.hidden = finished;
  element('new').hidden = !finished;
  if (!finished) {
    const [away, home] = schedule(season.day).find(pair => pair.includes(0));
    play.textContent = 'Play ' + clubs[away] + ' at ' + clubs[home];
  }
  element('tactic').value = season.tactic;
  element('rotation').checked = season.rotation;
  element('tactic').disabled = element('rotation').disabled = element('starter').disabled = finished;
  element('starter').replaceChildren(...season.pitchers.map((p, id) => new Option(p.name + ' · command ' + p.command + ' · fatigue ' + p.fatigue, id)));
  element('starter').value = season.starter;

  const league = element('league');
  league.replaceChildren();
  for (const team of ranked) {
    const diff = team.scored - team.allowed;
    const tr = row(league, [clubs[team.id], team.wins, team.losses, (diff > 0 ? '+' : '') + diff]);
    if (team.id === 0) tr.className = 'our-club';
  }
  const result = element('result');
  result.replaceChildren();
  if (finished) result.append(node('p', ranked[0].id === 0 ? 'Omaha wins the pennant.' : clubs[ranked[0].id] + ' wins the pennant.'));
  const last = season.results.at(-1);
  if (last) {
    const table = document.createElement('table');
    table.append(node('caption', 'Runs by inning'));
    const headers = table.createTHead().insertRow();
    ['Club', ...last.innings.map((_, i) => i + 1)].forEach(value => {
      const th = node('th', value);
      th.scope = 'col';
      headers.append(th);
    });
    const body = table.createTBody();
    const scroll = document.createElement('div');
    scroll.className = 'scroll';
    row(body, [clubs[last.away], ...last.innings.map(i => i[0])]);
    row(body, [clubs[last.home], ...last.innings.map(i => i[1] ?? '—')]);
    scroll.append(table);
    result.append(node('h3', score(last)), scroll);
  } else result.append(node('p', 'Play opening day to see your box score.'));
  element('history').hidden = !last;
  element('results').replaceChildren(...season.results.map(game => node('li', score(game))));

  const lineup = element('lineup');
  lineup.replaceChildren();
  for (const [slot, id] of season.lineup.entries()) {
    const player = season.hitters[id];
    const select = document.createElement('select');
    select.id = 'slot-' + slot;
    select.setAttribute('aria-label', 'Batting slot ' + (slot + 1) + ', ' + positions[slot]);
    select.replaceChildren(...season.hitters.map(p => new Option(p.name, p.id)));
    select.value = id;
    select.disabled = finished;
    select.addEventListener('change', () => {
      const replacement = Number(select.value);
      const otherSlot = season.lineup.indexOf(replacement);
      if (otherSlot >= 0) season.lineup[otherSlot] = id;
      season.lineup[slot] = replacement;
      update(season.hitters[replacement].name + ' moves to slot ' + (slot + 1) + '.');
    });
    row(lineup, [(slot + 1) + ' · ' + positions[slot], select, player.contact, player.power, player.fielding, player.fatigue]);
  }
  const bench = element('bench');
  bench.replaceChildren();
  for (const player of season.hitters.filter(p => !season.lineup.includes(p.id))) {
    const card = document.createElement('article');
    const button = node('button', 'Train ' + player.name);
    button.type = 'button';
    button.id = 'train-' + player.id;
    button.disabled = finished || season.budget < 350 || player.contact > 89;
    button.addEventListener('click', () => {
      if (signPlayer(season, player.id)) update(player.name + ' improved contact and power.');
    });
    card.append(node('h3', player.name), node('p', 'Contact ' + player.contact + ' · Power ' + player.power + ' · Fatigue ' + player.fatigue), button);
    bench.append(card);
  }
  if (focus?.startsWith('slot-') || focus?.startsWith('train-')) element(focus)?.focus();
}

function update(note) {
  message = note;
  save();
  render();
}

element('tactic').replaceChildren(...tactics.map(value => new Option(value, value)));
element('tactic').addEventListener('change', event => { season.tactic = event.target.value; update('Batting approach saved.'); });
element('starter').addEventListener('change', event => { season.starter = Number(event.target.value); update('Starting pitcher saved.'); });
element('rotation').addEventListener('change', event => { season.rotation = event.target.checked; update('Rotation preference saved.'); });
element('play').addEventListener('click', () => {
  const game = advanceDay(season);
  if (game) {
    update(score(game) + '.');
    if (season.day === seasonLength) element('new').focus();
  }
});
element('new').addEventListener('click', () => {
  if (season.day !== seasonLength) return;
  season = createSeason(Math.random, season.year + 1);
  update('New season opened.');
  element('play').focus();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
