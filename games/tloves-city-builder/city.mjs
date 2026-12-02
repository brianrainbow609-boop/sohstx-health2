import { createGameState, loadGame, saveGame } from '../shared/game-kit.mjs';
import { SIZE, CENTER, SAVE_KEY, TERRAIN, TOOLS, MILESTONES, newCity, validCity, terrainFor, survey, build, advance, advice } from './city-model.mjs';

const $ = id => document.getElementById(id);
const canvas = $('map');
const ctx = canvas.getContext('2d');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const currency = value => money.format(value);
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const colors = {
  hall: '#f1cb78', road: '#a9ada4', avenue: '#d1d4c8', home: '#7cd985', shop: '#6ac4ea',
  factory: '#e4985b', power: '#edc85c', water: '#83afff', park: '#86cdad', clinic: '#e58ca3',
};
const ground = ['#336575', '#3e694c', '#294f3c', '#777b65'];
const roadTypes = new Set(['road', 'avenue', 'hall']);
const legends = {
  city: 'Green residential · Blue commercial · Orange industrial · Gold City Hall',
  traffic: 'Red congested · Amber delayed by congestion ahead · Gray flowing · Dark gray disconnected',
  utilities: 'Aqua connected and supplied · Amber short on capacity · Red disconnected',
  services: 'Mint in range of a connected park or clinic · Amber outside service range',
};

let city;
let saved;
let persistenceIssue = '';
try {
  saved = loadGame(localStorage, SAVE_KEY);
  if (saved && (saved.version !== 2 || !validCity(saved.data))) throw new Error('Unsupported city save');
  city = saved?.data;
} catch {
  persistenceIssue = 'The city save could not be opened. It will be kept until you confirm a new city.';
}
city ??= newCity(randomSeed());
let terrain = terrainFor(city.seed);
let report = survey(city);
let tool = 'inspect';
let selected = CENTER;
let note = 'Select a build tool, then tap a plot. Drag the map to pan.';
let frame;
let gesture;
const camera = { x: 64.5, y: 64.5, scale: 26 };

function persist() {
  if (persistenceIssue) return;
  try {
    saveGame(localStorage, SAVE_KEY, createGameState({ name: 'TLoves City Builder', version: 2, initial: city }));
  } catch {
    note += ' This change could not be saved on this device.';
  }
}

const tools = Object.entries(TOOLS).map(([id, spec]) => {
  const button = document.createElement('button');
  const detail = document.createElement('small');
  button.append(spec.label, detail);
  button.onclick = () => {
    tool = id;
    note = id === 'inspect' ? 'Tap a plot to inspect it.' : 'Tap a plot to use ' + spec.label + '.';
    refresh();
  };
  $('tools').append(button);
  return { id, spec, button, detail };
});

function clampCamera() {
  camera.x = Math.max(0, Math.min(SIZE, camera.x));
  camera.y = Math.max(0, Math.min(SIZE, camera.y));
}

function drawRoad(x, y, px, py, scale) {
  ctx.strokeStyle = '#35473f';
  ctx.lineWidth = Math.max(1, scale * .045);
  const midX = px + scale / 2;
  const midY = py + scale / 2;
  ctx.beginPath();
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    if (x + dx < 0 || x + dx >= SIZE || y + dy < 0 || y + dy >= SIZE) continue;
    if (!roadTypes.has(city.plots[(y + dy) * SIZE + x + dx]?.type)) continue;
    ctx.moveTo(midX, midY);
    ctx.lineTo(midX + dx * scale / 2, midY + dy * scale / 2);
  }
  ctx.stroke();
}

function drawBuilding(plot, x, y, scale) {
  if (plot.level) {
    for (let n = 0; n < plot.level; n++) {
      const left = x + scale * (.22 + n * .2);
      const height = scale * (.34 + n * .12);
      const width = scale * .17;
      const top = y + scale * .78 - height;
      ctx.fillStyle = '#25433d';
      ctx.fillRect(left, top, width, height);
      ctx.fillStyle = '#fff1c7';
      ctx.fillRect(left + width * .2, top + height * .2, width * .6, Math.max(1, scale * .06));
    }
    return;
  }
  ctx.fillStyle = '#152922';
  ctx.font = 'bold ' + Math.floor(scale * .48) + 'px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plot.type === 'hall' ? '★' : TOOLS[plot.type].label[0], x + scale / 2, y + scale / 2);
}

function draw() {
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(width * dpr);
  const h = Math.round(height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#132322';
  ctx.fillRect(0, 0, width, height);
  const s = camera.scale;
  const left = camera.x - width / (2 * s);
  const top = camera.y - height / (2 * s);
  const mode = $('view').value;
  for (let y = Math.max(0, Math.floor(top)); y < Math.min(SIZE, top + height / s); y++) {
    for (let x = Math.max(0, Math.floor(left)); x < Math.min(SIZE, left + width / s); x++) {
      const i = y * SIZE + x;
      const px = (x - left) * s;
      const py = (y - top) * s;
      ctx.fillStyle = terrain[i] === 1 && (x * 7 + y * 11) % 6 === 0 ? '#436e4f' : ground[terrain[i]];
      ctx.fillRect(px, py, s + .5, s + .5);
      if (s > 12) {
        ctx.strokeStyle = '#14292255';
        ctx.strokeRect(px, py, s, s);
        if (terrain[i] === 2) {
          ctx.fillStyle = '#6c9d65';
          ctx.beginPath();
          ctx.moveTo(px + s * .25, py + s * .7);
          ctx.lineTo(px + s * .5, py + s * .27);
          ctx.lineTo(px + s * .75, py + s * .7);
          ctx.fill();
        }
      }
      const plot = city.plots[i];
      if (plot) {
        const road = plot.type !== 'hall' && roadTypes.has(plot.type);
        const tone = colors[plot.type];
        let fill = tone;
        if (mode === 'traffic' && road) {
          fill = report.congested.has(i) ? '#fa7164' : report.delayed.has(i) ? '#ffd17a' :
            report.path.has(i) ? '#b9c5bb' : '#596561';
        } else if (plot.level !== undefined && mode === 'utilities') {
          fill = report.lots.get(i) === undefined ? '#fa7164' :
            report.utilityDemand > Math.min(report.power, report.water) ? '#ffd17a' : '#77dfd3';
        } else if (plot.level !== undefined && mode === 'services') {
          fill = report.serviceCoverage.has(i) ? '#91e3ba' : '#e5a65d';
        }
        const inset = s < 8 ? 0 : road ? 1 : s * .12;
        ctx.fillStyle = fill;
        ctx.globalAlpha = plot.level === 0 && mode === 'city' && s >= 8 ? .6 : 1;
        ctx.fillRect(px + inset, py + inset, s - 2 * inset, s - 2 * inset);
        ctx.globalAlpha = 1;
        if (road && s >= 8) drawRoad(x, y, px, py, s);
        else if (!road && s >= 18) drawBuilding(plot, px, py, s);
      }
      if (i === selected) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fff6cc';
        ctx.strokeRect(px + 1, py + 1, Math.max(0, s - 2), Math.max(0, s - 2));
      }
    }
  }
}

function repaint() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(draw);
}

function textList(element, items) {
  element.replaceChildren(...items.map(text => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
}

function refresh() {
  const stats = [
    ['Month', city.month], ['Treasury', currency(city.cash)], ['Population', report.population],
    ['Jobs', report.jobs], ['Power', report.utilityDemand + '/' + report.power],
    ['Water', report.utilityDemand + '/' + report.water], ['Monthly net', currency(report.net)],
  ];
  $('stats').replaceChildren(...stats.map(([label, value]) => {
    const item = document.createElement('div');
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    item.append(dt, dd);
    return item;
  }));
  for (const { id, spec, button, detail } of tools) {
    button.disabled = (spec.tier ?? 0) > city.tier;
    button.setAttribute('aria-pressed', String(tool === id));
    detail.textContent = button.disabled ? MILESTONES[spec.tier - 1].label : spec.cost ? currency(spec.cost) : 'Plot details';
  }
  const plot = city.plots[selected];
  const label = plot?.type === 'hall' ? 'City Hall' : plot ? TOOLS[plot.type].label : TERRAIN[terrain[selected]];
  const level = plot?.level === undefined ? '' : plot.level ? ' · Level ' + plot.level : ' · Zoned';
  const road = plot && ['road', 'avenue'].includes(plot.type);
  const access = road ? report.path.has(selected) ? ' · Traffic ' + (report.traffic.get(selected) ?? 0) : ' · Disconnected' :
    report.lots.has(selected) && report.lots.get(selected) === undefined ? ' · Disconnected' : '';
  $('plot').textContent = (selected % SIZE + 1) + ', ' + ((selected >> 7) + 1) + ' · ' + label + level + access;
  $('apply').disabled = tool === 'inspect';
  $('apply').textContent = tool === 'inspect' ? 'Select a build tool' : 'Apply ' + TOOLS[tool].label;
  $('status').textContent = persistenceIssue || note;
  $('legend').textContent = legends[$('view').value];
  $('tax').value = city.tax;
  $('rate').textContent = city.tax + '%';
  $('balance').textContent = city.balance ?
    'Last month · ' + currency(city.balance.taxes) + ' taxes · ' + currency(city.balance.upkeep) +
      ' upkeep' + (city.balance.grant ? ' · ' + currency(city.balance.grant) + ' grant' : '') :
    'Current estimate · ' + currency(report.taxes) + ' taxes · ' + currency(report.upkeep) + ' upkeep';
  $('world').textContent = '128 × 128 · Seed ' + city.seed + ' · Forest clearing adds $6';
  textList($('advice'), advice(city, report));
  textList($('progress'), MILESTONES.map((m, n) => m.label + ' · ' + m.population + ' residents · ' +
    currency(m.reward) + (m.unlock ? ' + ' + m.unlock : '') + (city.tier > n ? ' · Reached' : '')));
  repaint();
}

function usePlot() {
  if (tool !== 'inspect') {
    const error = build(city, terrain, selected, tool);
    note = error || (tool === 'clear' ? 'Plot cleared.' : TOOLS[tool].label + ' placed.');
    if (!error) {
      report = survey(city);
      persist();
    }
  }
  refresh();
}

canvas.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: camera.x, startY: camera.y, moved: false };
});
canvas.addEventListener('pointermove', event => {
  if (gesture?.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  if (Math.hypot(dx, dy) > 7) gesture.moved = true;
  if (!gesture.moved) return;
  camera.x = gesture.startX - dx / camera.scale;
  camera.y = gesture.startY - dy / camera.scale;
  clampCamera();
  repaint();
});
canvas.addEventListener('pointercancel', () => { gesture = null; });
canvas.addEventListener('lostpointercapture', () => { gesture = null; });
canvas.addEventListener('pointerup', event => {
  if (gesture?.id !== event.pointerId) return;
  const moved = gesture.moved;
  gesture = null;
  if (moved) return;
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor(camera.x + (event.clientX - rect.left - rect.width / 2) / camera.scale);
  const y = Math.floor(camera.y + (event.clientY - rect.top - rect.height / 2) / camera.scale);
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  selected = y * SIZE + x;
  if (camera.scale < 8) {
    camera.x = x + .5;
    camera.y = y + .5;
    camera.scale = 22;
    refresh();
  } else usePlot();
});

canvas.addEventListener('keydown', event => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    usePlot();
    return;
  }
  const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
  if (!direction) return;
  event.preventDefault();
  const x = Math.max(0, Math.min(SIZE - 1, selected % SIZE + direction[0]));
  const y = Math.max(0, Math.min(SIZE - 1, (selected >> 7) + direction[1]));
  selected = y * SIZE + x;
  camera.x = x + .5;
  camera.y = y + .5;
  refresh();
});

function zoom(factor) {
  camera.scale = Math.max(2, Math.min(52, camera.scale * factor));
  repaint();
}

function recenter() {
  camera.x = camera.y = 64.5;
  camera.scale = 26;
  selected = CENTER;
  refresh();
}

$('overview').onclick = () => {
  camera.x = camera.y = SIZE / 2;
  camera.scale = Math.min(canvas.clientWidth, canvas.clientHeight) / SIZE;
  repaint();
};
$('recenter').onclick = recenter;
$('zoom-in').onclick = () => zoom(1.4);
$('zoom-out').onclick = () => zoom(1 / 1.4);
$('view').onchange = refresh;
$('apply').onclick = usePlot;
$('tax').oninput = () => {
  city.tax = Number($('tax').value);
  report = survey(city);
  note = 'Tax rate set to ' + city.tax + '%.';
  persist();
  refresh();
};
$('advance').onclick = () => {
  report = advance(city);
  note = 'Month ' + city.month + ' started.' + (city.balance.grant ? ' Received ' + currency(city.balance.grant) + ' in milestone grants.' : '');
  persist();
  refresh();
};
$('new-city').onsubmit = event => {
  event.preventDefault();
  if (!confirm('Replace this City Builder 2.0 city with a new map?')) return;
  persistenceIssue = '';
  city = newCity($('seed').value === '' ? randomSeed() : Number($('seed').value));
  terrain = terrainFor(city.seed);
  report = survey(city);
  tool = 'inspect';
  note = 'New city founded.';
  persist();
  recenter();
};
new ResizeObserver(repaint).observe(canvas);
if (!saved && !persistenceIssue) persist();
refresh();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
