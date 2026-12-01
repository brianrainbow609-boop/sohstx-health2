import { createGameState, loadGame, saveGame } from '../shared/game-kit.mjs';
import { bindTouchControls } from '../shared/touch-controls.mjs';
import { startGameLoop } from '../hockey/engine/game-loop.mjs';
import { advance, disengage, dock, generateSpace, market, newFlight, random, upgradeCost, validFlight } from './flight.mjs';

const $ = selector => document.querySelector(selector);
const canvas = $('canvas');
const context = canvas.getContext('2d');
const keys = new Set();
const flightKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'Space', 'KeyE']);
const rates = [1, 4, 10];
const storageKey = 'sohlar-alpha';
let savesEnabled = true;
let ship = newFlight();
try {
  const saved = loadGame(localStorage, storageKey);
  if (saved && (saved.version !== 1 || !validFlight(saved.data))) throw Error('Incompatible save');
  if (saved) {
    ship = saved.data;
    disengage(ship);
    announce(ship.docked ? 'Flight restored at station' : 'Flight restored · manual control');
  }
} catch {
  savesEnabled = false;
  $('#save').textContent = 'Could not read your save. Autosave is paused to protect it.';
}
const space = generateSpace(ship.seed);
const roll = random(ship.seed);
const stars = Array.from({ length: 260 }, () => [roll(), roll(), roll()]);
const destinations = $('#course');
destinations.add(new Option('Select a station or planet', ''));
for (const body of space) {
  destinations.add(new Option(body.name + (body.price ? ' · Ore ' + body.price + ' cr' : ' · Planet'), body.id));
}
destinations.value = ship.target ?? '';

function announce(message) {
  if (message) $('#contact').textContent = message;
}

function save() {
  if (!savesEnabled) return;
  try {
    saveGame(localStorage, storageKey, createGameState({ name: 'SohLar', initial: ship }));
    $('#save').textContent = 'Progress saved on this device';
  } catch {
    $('#save').textContent = 'Autosave failed. Browser storage may be unavailable.';
  }
}

function updatePanel() {
  const port = space.find(body => body.id === ship.docked);
  const target = space.find(body => body.id === ship.target);
  const speed = Math.hypot(ship.vx, ship.vy);
  $('#telemetry').textContent = 'Hull ' + Math.ceil(ship.hull) + '% · Fuel ' + Math.ceil(ship.fuel) +
    '% · Speed ' + Math.round(speed) + ' · ' + ship.credits + ' cr · Ore ' + ship.cargo + '/8' +
    (ship.threat ? ' · Raider ' + ship.threat.hp + '/3' : '');
  $('#range').textContent = target ? 'Range ' + Math.round(Math.hypot(target.x - ship.x, target.y - ship.y)) + ' units' : 'Choose a course to use autopilot.';
  $('#pilot').disabled = !target || Boolean(ship.docked || ship.threat) || !ship.hull || !ship.fuel;
  $('#pilot').textContent = ship.auto ? 'Cancel autopilot' : 'Autopilot';
  $('#rate').disabled = !ship.auto;
  $('#rate').textContent = 'Time ×' + ship.rate;
  $('#dock').textContent = ship.docked ? 'Launch' : 'Dock';
  $('#dock').disabled = !ship.hull;
  $('#tow').disabled = Boolean(port);
  $('#market').hidden = !port;
  if (port) {
    $('#prices').textContent = port.name + ' · Ore ' + port.price + ' cr per unit';
    $('[data-market=upgrade]').textContent = ship.engine < 3 ? 'Thrusters (' + upgradeCost(ship) + ' cr)' : 'Thrusters maxed';
    $('[data-market=upgrade]').disabled = ship.engine === 3 || ship.credits < upgradeCost(ship);
    $('[data-market=buy]').disabled = ship.cargo === 8 || ship.credits < port.price;
    $('[data-market=sell]').disabled = !ship.cargo;
    $('[data-market=repair]').disabled = ship.hull === 100 || ship.credits < 20;
    const fuelPrice = Math.ceil((100 - ship.fuel) / 5);
    $('[data-market=fuel]').textContent = fuelPrice ? 'Refuel (' + fuelPrice + ' cr)' : 'Fuel full';
    $('[data-market=fuel]').disabled = !fuelPrice || ship.credits < fuelPrice;
  }
}

function commitAction(message) {
  announce(message);
  updatePanel();
  save();
}

function toggleDock() {
  if (ship.hull) commitAction(dock(ship, space));
}

destinations.addEventListener('change', () => {
  ship.target = destinations.value || null;
  disengage(ship);
  commitAction('Course updated');
});
$('#dock').addEventListener('click', toggleDock);
$('#pilot').addEventListener('click', () => {
  if (ship.auto) disengage(ship);
  else ship.auto = true;
  commitAction(ship.auto ? 'Autopilot engaged' : 'Manual control');
});
$('#rate').addEventListener('click', () => {
  if (!ship.auto) return;
  ship.rate = rates[(rates.indexOf(ship.rate) + 1) % rates.length];
  commitAction('Time acceleration ×' + ship.rate);
});
$('#tow').addEventListener('click', () => {
  const penalty = Math.min(30, ship.credits);
  if (!confirm('Return to Lantern Station? Tow costs ' + penalty + ' credits and all cargo.')) return;
  ship = {
    ...newFlight(ship.seed), engine: ship.engine, credits: ship.credits - penalty,
    encounters: ship.encounters, fuel: Math.max(25, ship.fuel), hull: Math.max(25, ship.hull)
  };
  destinations.value = '';
  commitAction('Towed to Lantern Station');
});
for (const button of document.querySelectorAll('[data-market]')) {
  button.addEventListener('click', () => commitAction(market(ship, space, button.dataset.market)));
}

const touchActions = new Set();
const touch = bindTouchControls($('#touch'), {
  enabled: () => !ship.docked && Boolean(ship.hull),
  onAction: action => touchActions.add(action)
});
window.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || !flightKeys.has(event.code) ||
      event.target.closest?.('input, select, textarea') ||
      (event.code === 'Space' && event.target.closest?.('button, a'))) return;
  event.preventDefault();
  if (event.code === 'KeyE' && !event.repeat) toggleDock();
  else keys.add(event.code);
});
window.addEventListener('keyup', event => keys.delete(event.code));
function resetInput() {
  keys.clear();
  touchActions.clear();
  touch.reset();
}
window.addEventListener('blur', resetInput);
window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resetInput();
    save();
  }
});

let width;
let height;
function resize() {
  const box = canvas.getBoundingClientRect();
  const density = Math.min(2, devicePixelRatio);
  width = box.width;
  height = box.height;
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  context.setTransform(density, 0, 0, density, 0, 0);
}
new ResizeObserver(resize).observe(canvas);
resize();

function render() {
  context.fillStyle = '#040914';
  context.fillRect(0, 0, width, height);
  for (const [x, y, brightness] of stars) {
    const sx = ((x * width - ship.x * .1) % width + width) % width;
    const sy = ((y * height - ship.y * .1) % height + height) % height;
    context.fillStyle = 'rgba(163, 199, 234, ' + (.2 + brightness * .6) + ')';
    context.fillRect(sx, sy, 1 + brightness, 1 + brightness);
  }
  context.save();
  context.translate(width / 2, height / 2);
  const scale = Math.min(width, height) / 560;
  const target = space.find(body => body.id === ship.target);
  if (target) {
    const x = (target.x - ship.x) * scale;
    const y = (target.y - ship.y) * scale;
    const factor = Math.max(1, Math.abs(x) / (width / 2 - 22), Math.abs(y) / (height / 2 - 22));
    context.strokeStyle = '#f5d278';
    context.setLineDash([4, 7]);
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(x / factor, y / factor);
    context.stroke();
    context.setLineDash([]);
    context.strokeRect(x / factor - 5, y / factor - 5, 10, 10);
  }
  for (const body of space) {
    const x = (body.x - ship.x) * scale;
    const y = (body.y - ship.y) * scale;
    const radius = body.radius ? body.radius * scale : 16;
    if (Math.abs(x) > width / 2 + radius || Math.abs(y) > height / 2 + radius) continue;
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    if (body.radius) {
      const gradient = context.createRadialGradient(x - radius * .4, y - radius * .4, 1, x, y, radius);
      gradient.addColorStop(0, 'hsl(' + body.hue + ' 60% 62%)');
      gradient.addColorStop(1, 'hsl(' + body.hue + ' 62% 16%)');
      context.fillStyle = gradient;
      context.fill();
    } else {
      context.strokeStyle = '#8af0d6';
      context.stroke();
      context.strokeRect(x - 7, y - 7, 14, 14);
    }
    context.fillStyle = '#e8f2fc';
    context.font = '12px system-ui';
    context.textAlign = 'center';
    context.fillText(body.name, x, y + radius + 15);
  }
  if (ship.threat) {
    const x = (ship.threat.x - ship.x) * scale;
    const y = (ship.threat.y - ship.y) * scale;
    context.fillStyle = '#ff806b';
    context.fillRect(x - 6, y - 6, 12, 12);
    if (ship.shotTime > .27 && Math.hypot(ship.threat.x - ship.x, ship.threat.y - ship.y) < 290) {
      context.strokeStyle = '#8af0d6';
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(x, y);
      context.stroke();
    }
  }
  context.rotate(ship.heading);
  context.fillStyle = ship.hull ? '#8af0d6' : '#ff806b';
  context.beginPath();
  context.moveTo(12, 0);
  context.lineTo(-8, -7);
  context.lineTo(-4, 0);
  context.lineTo(-8, 7);
  context.closePath();
  context.fill();
  context.restore();
}

let backlog = 0;
let panelTime = 0;
let saveTime = 0;
const held = (...codes) => codes.some(code => keys.has(code));
updatePanel();
startGameLoop(elapsed => {
  if (document.hidden) return;
  backlog += Math.min(elapsed, .1);
  const movement = touch.movement;
  const input = {
    x: movement.x + Number(held('KeyD', 'ArrowRight')) - Number(held('KeyA', 'ArrowLeft')),
    y: movement.y + Number(held('KeyS', 'ArrowDown')) - Number(held('KeyW', 'ArrowUp')),
    brake: held('ShiftLeft', 'ShiftRight') || touch.isHeld('brake'),
    fire: held('Space') || touch.isHeld('fire')
  };
  while (backlog >= 1 / 60) {
    backlog -= 1 / 60;
    const alive = ship.hull > 0;
    const message = advance(ship, space, {
      ...input,
      brake: input.brake || touchActions.has('brake'),
      fire: input.fire || touchActions.has('fire')
    });
    touchActions.clear();
    if (alive && !ship.hull) commitAction('Ship disabled · use emergency tow');
    else if (message) commitAction(message);
  }
  render();
  panelTime += elapsed;
  saveTime += elapsed;
  if (panelTime >= .15) {
    panelTime = 0;
    updatePanel();
  }
  if (saveTime >= 5) {
    saveTime = 0;
    save();
  }
});
