import { createGameState, loadGame, saveGame } from '../shared/game-kit.mjs';
import { SIZE, CENTER, START_OFFSET, ROAD_CAPACITY, SAVE_KEY, TERRAIN, TOOLS, MILESTONES, newCity, LEGACY_SAVE_KEY, migrateCity, packCity, unpackCity, owns, expand, DISTRICTS, terrainFor, survey, build, advance, advice } from './city-model.mjs';

import { colors, ground, terrainDetails, building } from './city-art.mjs';

const $ = id => document.getElementById(id);
const canvas = $('map');
const ctx = canvas.getContext('2d');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const currency = value => money.format(value);
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const roadTypes = new Set(['road', 'avenue', 'bridge', 'hall']);
const legends = {
  city: 'Green residential · Blue commercial · Orange industrial · Gold City Hall',
  traffic: 'Red congested · Amber delayed by congestion ahead · Gray flowing · Dark gray disconnected',
  utilities: 'Aqua connected and supplied · Amber short on capacity · Red disconnected',
  services: 'Mint covered by a connected civic service · Amber uncovered',
  value: 'Gold higher land value · Olive moderate · Brown low',
  industry: 'Bright connected production and freight · Red interrupted',
  education: 'Purple school coverage · Gray uncovered',
  transit: 'Blue bus coverage · Gray uncovered',
};

let city;
let saved;
let persistenceIssue = '';
try {
  saved = loadGame(localStorage, SAVE_KEY);
  if (saved) {
    if (saved.version !== 3) throw new Error('Unsupported city save');
    city = unpackCity(saved.data);
  } else {
    const legacy = loadGame(localStorage, LEGACY_SAVE_KEY);
    if (legacy) {
      if (legacy.version !== 2) throw new Error('Unsupported legacy save');
      city = migrateCity(legacy.data);
    }
  }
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
let lineStart;
const groups = {
  zones: ['home', 'shop', 'factory'], roads: ['road', 'avenue', 'bridge', 'bus'],
  services: ['power', 'water', 'park', 'clinic', 'school', 'fire'], industry: ['mine', 'lumber', 'depot'],
};
const camera = { x: (SIZE + 1) / 2, y: (SIZE + 1) / 2, scale: 26 };

function persist() {
  if (persistenceIssue) return;
  try {
    saveGame(localStorage, SAVE_KEY, createGameState({ name: 'TLoves City Builder', version: 3, initial: packCity(city) }));
  } catch {
    note += ' This change could not be saved on this device.';
  }
}

const tools = Object.entries(TOOLS).map(([id, spec]) => {
  const button = document.createElement('button');
  const detail = document.createElement('small');
  button.append(spec.label, detail);
  button.onclick = () => {
    lineStart = undefined;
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

const mini = $('minimap');
const miniContext = mini.getContext('2d');
const mapLayer = document.createElement('canvas');
mapLayer.width = mapLayer.height = SIZE;
const layerContext = mapLayer.getContext('2d');
let layerReport, layerMode, groundTerrain, groundPixels;

function plotColor(i, plot, mode) {
  const road = plot.type !== 'hall' && roadTypes.has(plot.type);
  if (mode === 'traffic' && road) return report.congested.has(i) ? '#fa7164' : report.delayed.has(i) ? '#ffd17a' :
    report.path.has(i) ? '#b9c5bb' : '#596561';
  if (mode === 'industry' && ['factory', 'mine', 'lumber', 'depot'].includes(plot.type)) {
    const access = report.lots.get(i);
    return access === undefined || report.delayed.has(access) ? '#fa7164' : colors[plot.type];
  }
  if (plot.level === undefined) return colors[plot.type];
  if (mode === 'utilities') return report.lots.get(i) === undefined ? '#fa7164' :
    report.utilityDemand > Math.min(report.power, report.water) ? '#ffd17a' : '#77dfd3';
  if (mode === 'services') return report.serviceCoverage.has(i) ? '#91e3ba' : '#e5a65d';
  if (mode === 'education') return report.coverage.school.has(i) ? '#c6aaff' : '#6c7970';
  if (mode === 'transit') return report.coverage.bus.has(i) ? '#78d5e9' : '#6c7970';
  if (mode === 'value') {
    const value = report.landValue.get(i) ?? 0;
    return value >= 70 ? '#f4cf73' : value >= 53 ? '#a8b66b' : '#9a6b50';
  }
  return mode === 'industry' ? '#6c7970' : colors[plot.type];
}

function refreshMapLayer(mode) {
  if (groundTerrain !== terrain) {
    groundTerrain = terrain;
    groundPixels = layerContext.createImageData(SIZE, SIZE);
    const rgb = ground.map(color => Number.parseInt(color.slice(1), 16));
    for (let i = 0; i < terrain.length; i++) {
      const color = rgb[terrain[i]];
      groundPixels.data[i * 4] = color >> 16;
      groundPixels.data[i * 4 + 1] = (color >> 8) & 255;
      groundPixels.data[i * 4 + 2] = color & 255;
      groundPixels.data[i * 4 + 3] = 255;
    }
    layerReport = undefined;
  }
  if (layerReport === report && layerMode === mode) return;
  layerReport = report;
  layerMode = mode;
  layerContext.putImageData(groundPixels, 0, 0);
  for (const [key, plot] of Object.entries(city.plots)) {
    const i = Number(key);
    layerContext.fillStyle = plotColor(i, plot, mode);
    layerContext.fillRect(i % SIZE, Math.floor(i / SIZE), 1, 1);
  }
}

function drawMinimap(left, top, width, height) {
  const start = (SIZE - city.size) / 2;
  const scale = mini.width / city.size;
  miniContext.drawImage(mapLayer, start, start, city.size, city.size, 0, 0, mini.width, mini.height);
  miniContext.strokeStyle = '#fff3ce';
  miniContext.lineWidth = 2;
  miniContext.strokeRect((left - start) * scale, (top - start) * scale,
    Math.max(4, width * scale), Math.max(4, height * scale));
  miniContext.fillStyle = '#ffde91';
  miniContext.fillRect(mini.width / 2 - 2, mini.height / 2 - 2, 4, 4);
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
  refreshMapLayer(mode);
  drawMinimap(left, top, width / s, height / s);
  if (s < 5) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(mapLayer, -left * s, -top * s, SIZE * s, SIZE * s);
    const start = (SIZE - city.size) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.rect((start - left) * s, (start - top) * s, city.size * s, city.size * s);
    ctx.clip("evenodd");
    ctx.fillStyle = '#0c1619a6';
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return;
  }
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
        if (!city.plots[i]) terrainDetails(ctx, terrain[i], px, py, s, (x * 7 + y * 11) % 4);
      }
      const plot = city.plots[i];
      if (plot) {
        const road = plot.type !== 'hall' && roadTypes.has(plot.type);
        const fill = plotColor(i, plot, mode);
        const inset = s < 8 ? 0 : road ? 1 : s * .12;
        ctx.fillStyle = fill;
        ctx.globalAlpha = plot.level === 0 && mode === 'city' && s >= 8 ? .6 : 1;
        ctx.fillRect(px + inset, py + inset, s - 2 * inset, s - 2 * inset);
        ctx.globalAlpha = 1;
        if (road && s >= 8) drawRoad(x, y, px, py, s);
        else if (!road && s >= 18) building(ctx, plot, px, py, s);
      }
      if (!owns(city, i)) {
        ctx.fillStyle = '#0c1619a6';
        ctx.fillRect(px, py, s + .5, s + .5);
      }
      if (i === selected || i === lineStart) {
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
    ['Month', city.month + ' · ' + (city.tier ? MILESTONES[city.tier - 1].label : 'Settlement')], ['Treasury', currency(city.cash)], ['Population', report.population],
    ['Jobs filled', report.employed + '/' + (report.jobs + report.skilledJobs)], ['Power', report.utilityDemand + '/' + report.power],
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
    const group = $('tool-group').value;
    button.hidden = group !== 'all' && !['inspect', 'clear', ...groups[group]].includes(id);
    button.style.setProperty('--tool-color', colors[id] ?? 'var(--gold)');
    button.disabled = (spec.tier ?? 0) > city.tier;
    button.setAttribute('aria-pressed', String(tool === id));
    detail.textContent = button.disabled ? MILESTONES[spec.tier - 1].label : spec.cost ? currency(spec.cost) + (spec.terrain === undefined ? '' : ' · ' + TERRAIN[spec.terrain]) : 'Plot details';
  }
  const plot = city.plots[selected];
  const label = plot?.type === 'hall' ? 'City Hall' : plot ? TOOLS[plot.type].label : TERRAIN[terrain[selected]];
  const level = plot?.level === undefined ? '' : plot.level ? ' · Level ' + plot.level : ' · Zoned';
  const road = plot && plot.type !== 'hall' && roadTypes.has(plot.type);
  const access = road ? report.path.has(selected) ? ' · Traffic ' + (report.traffic.get(selected) ?? 0) + '/' +
    ROAD_CAPACITY[plot.type] : ' · Disconnected' :
    report.lots.has(selected) && report.lots.get(selected) === undefined ? ' · Disconnected' : '';
  $('plot').textContent = (selected % SIZE - START_OFFSET + 1) + ', ' + (Math.floor(selected / SIZE) - START_OFFSET + 1) + ' · ' + label + level + access +
    (report.landValue.has(selected) ? ' · Land value ' + report.landValue.get(selected) + '/100' : '') +
    (!owns(city, selected) ? ' · Locked territory' : '') +
    (plot?.level !== undefined && report.coverage.school.has(selected) ? ' · School access' : '') +
    (plot?.level !== undefined && report.coverage.bus.has(selected) ? ' · Transit access' : '');
  $('line').closest('label').hidden = !roadTypes.has(tool);
  $('apply').disabled = tool === 'inspect';
  $('apply').textContent = tool === 'inspect' ? 'Select a build tool' : 'Apply ' + TOOLS[tool].label;
  $('status').textContent = persistenceIssue || note;
  $('legend').textContent = legends[$('view').value];
  $('tax').value = city.tax;
  $('rate').textContent = city.tax + '%';
  const market = report.trade;
  $('demand').textContent = 'Residential ' + report.demand.home + '% · Commercial ' + report.demand.shop + '% · Industrial ' + report.demand.factory + '%';
  $('households').textContent = report.households + ' households · ' + report.workers + ' workers · ' + report.educated + ' with school access';
  const quantities = flow => flow.timber + flow.ore + flow.goods;
  $('inventory').textContent = 'Stock · ' + city.stock.timber + ' timber · ' + city.stock.ore + ' ore · ' + city.stock.goods + ' goods';
  $('trade').textContent = 'Projected · ' + market.produced + ' goods made · ' +
    quantities(market.imports) + ' imported (' + currency(market.cost) + ') · ' +
    quantities(market.exports) + ' exported (' + currency(market.revenue) + ')';
  $('freight').textContent = 'Freight capacity ' + market.capacity + ' units/month · Storage ' + market.storage + ' per resource';
  $('balance').textContent = city.balance ?
    'Last month · ' + currency(city.balance.taxes) + ' taxes · ' + currency(city.balance.upkeep) +
      ' upkeep · ' + currency(city.balance.exports ?? 0) + ' exports · ' + currency(city.balance.imports ?? 0) + ' imports' + (city.balance.grant ? ' · ' + currency(city.balance.grant) + ' grant' : '') :
    'Current estimate · ' + currency(report.taxes) + ' taxes · ' + currency(report.upkeep) + ' upkeep';
  const next = DISTRICTS.find(district => district.size > city.size);
  $('expand').disabled = !next || city.tier < next.tier;
  $('expand').textContent = next ? 'Open ' + next.size + ' × ' + next.size + ' · ' +
    (city.tier < next.tier ? MILESTONES[next.tier - 1].label : currency(next.cost)) : 'All territory open';
  $('world').textContent = city.size + ' × ' + city.size + ' tiles · Seed ' + city.seed + ' · Forest clearing adds $6';
  textList($('advice'), advice(city, report));
  textList($('progress'), MILESTONES.map((m, n) => m.label + ' · ' + m.population + ' residents · ' +
    currency(m.reward) + (m.unlock ? ' + ' + m.unlock : '') + (city.tier > n ? ' · Reached' : '')));
  repaint();
}

function layRoadLine() {
  const targetX = selected % SIZE;
  const targetY = Math.floor(selected / SIZE);
  let x = lineStart % SIZE;
  let y = Math.floor(lineStart / SIZE);
  const trial = { ...city, plots: { ...city.plots } };
  let count = 0;
  for (;;) {
    const i = y * SIZE + x;
    const existing = trial.plots[i]?.type;
    if (existing !== 'hall' && !(tool === 'road' && roadTypes.has(existing)) && existing !== tool) {
      const error = build(trial, terrain, i, tool);
      if (error) return 'Line blocked at ' + (x - START_OFFSET + 1) + ', ' + (y - START_OFFSET + 1) + '. ' + error;
      count++;
    }
    if (x !== targetX) x += Math.sign(targetX - x);
    else if (y !== targetY) y += Math.sign(targetY - y);
    else break;
  }
  city = trial;
  report = survey(city);
  persist();
  return count + ' road plots built.';
}

function usePlot() {
  if (roadTypes.has(tool) && $('line').checked) {
    if (lineStart === undefined) {
      lineStart = selected;
      note = 'Choose the end of the road. The line runs east or west first, then north or south.';
    } else {
      note = layRoadLine();
      lineStart = undefined;
    }
    refresh();
    return;
  }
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
  const step = event.shiftKey ? 16 : 1;
  const x = Math.max(0, Math.min(SIZE - 1, selected % SIZE + direction[0] * step));
  const y = Math.max(0, Math.min(SIZE - 1, Math.floor(selected / SIZE) + direction[1] * step));
  selected = y * SIZE + x;
  camera.x = x + .5;
  camera.y = y + .5;
  refresh();
});

function zoom(factor) {
  camera.scale = Math.max(Math.min(canvas.clientWidth, canvas.clientHeight) / city.size, Math.min(52, camera.scale * factor));
  repaint();
}

function recenter() {
  camera.x = camera.y = (SIZE + 1) / 2;
  camera.scale = 26;
  selected = CENTER;
  refresh();
}

$('overview').onclick = () => {
  camera.x = camera.y = SIZE / 2;
  camera.scale = Math.min(canvas.clientWidth, canvas.clientHeight) / city.size;
  repaint();
};
mini.addEventListener('click', event => {
  const rect = mini.getBoundingClientRect();
  const start = (SIZE - city.size) / 2;
  camera.x = start + (event.clientX - rect.left) / rect.width * city.size;
  camera.y = start + (event.clientY - rect.top) / rect.height * city.size;
  camera.scale = Math.max(12, camera.scale);
  clampCamera();
  repaint();
});
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  zoom(event.deltaY < 0 ? 1.15 : 1 / 1.15);
}, { passive: false });
$('recenter').onclick = recenter;
$('zoom-in').onclick = () => zoom(1.4);
$('zoom-out').onclick = () => zoom(1 / 1.4);
$('view').onchange = refresh;
$('tool-group').onchange = refresh;
$('line').onchange = () => { lineStart = undefined; refresh(); };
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
$('expand').onclick = () => {
  const error = expand(city);
  note = error || 'Territory expanded. Use Overview to survey the new land.';
  if (!error) {
    persist();
    $('overview').click();
  }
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
  lineStart = undefined;
  note = 'New city founded.';
  persist();
  recenter();
};
new ResizeObserver(repaint).observe(canvas);
if (!saved && !persistenceIssue) persist();
refresh();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
