const number = new Intl.NumberFormat('en-US');
const byId = (id) => document.getElementById(id);
const total = (metric) => snapshot.traffic.reduce((sum, day) => sum + day[metric], 0);

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function rank(id, rows) {
  const max = Math.max(1, ...rows.map(([, count]) => count));
  for (const [label, count] of rows) {
    const item = element('li', '');
    const bar = element('span', '');
    bar.className = 'rank-bar';
    bar.style.width = (count / max * 100) + '%';
    bar.setAttribute('aria-hidden', 'true');
    item.append(element('span', label), element('strong', number.format(count)), bar);
    byId(id).append(item);
  }
}

function draw(metric) {
  const max = Math.max(1, ...snapshot.traffic.map((row) => row[metric]));
  const labels = { requests: 'HTTP requests', pageviews: 'edge pageviews' };
  byId('chart-summary').textContent = number.format(total(metric)) + ' ' + labels[metric] + ' during the reporting window';
  const bars = snapshot.traffic.map((row) => {
    const column = element('div', '');
    const bar = element('div', '');
    bar.className = 'bar';
    bar.style.height = (row[metric] / max * 100) + '%';
    const track = element('div', '');
    track.className = 'track';
    track.append(bar);
    column.append(element('strong', number.format(row[metric])), track, element('span', row.day));
    return column;
  });
  byId('traffic-chart').replaceChildren(...bars);
  for (const button of document.querySelectorAll('[data-metric]')) {
    button.setAttribute('aria-pressed', String(button.dataset.metric === metric));
  }
}

byId('period').textContent = snapshot.period;
byId('distinct').textContent = number.format(snapshot.audience.distinct);
byId('returning').textContent = number.format(snapshot.audience.returning);
const share = snapshot.audience.distinct ? Math.round(100 * snapshot.audience.returning / snapshot.audience.distinct) : 0;
byId('return-summary').textContent = share + '% of distinct browsers. Lookback starts ' + snapshot.returnLookback + '.';
byId('requests').textContent = number.format(total('requests'));
byId('snapshot-note').textContent = 'Manual snapshot updated ' + snapshot.updated + '. Sources: Cloudflare and PostHog.';
for (const row of snapshot.traffic) {
  const tr = element('tr', '');
  const day = element('th', row.day);
  day.scope = 'row';
  tr.append(day, element('td', number.format(row.requests)), element('td', number.format(row.pageviews)));
  byId('traffic-rows').append(tr);
}
for (const [label, count] of snapshot.gameEvents) {
  byId('game-events').append(element('dt', label), element('dd', number.format(count)));
}
rank('top-pages', snapshot.pages);
rank('game-starts', snapshot.gameStarts);
for (const button of document.querySelectorAll('[data-metric]')) {
  button.addEventListener('click', () => draw(button.dataset.metric));
}
draw('requests');
