import { createGameState, loadGame, saveGame } from '../shared/game-kit.mjs';
import { startGameLoop } from './engine/game-loop.mjs';
import { advance, center, grades, newMatch, rink, step, teams } from './rules.mjs';
import { drawSkater } from './sprites.mjs';

const get = id => document.getElementById(id);
const canvas = get('rink');
const ctx = canvas.getContext('2d');
const overlay = get('overlay');
const setup = get('setup');
const pause = get('pause');
const status = get('status');
const saveKey = 'sohstx-hockey';
const defaults = { side: 0, difficulty: 'club', duration: 30, wins: 0, losses: 0 };

function readProfile() {
  try {
    const saved = loadGame(localStorage, saveKey);
    if (!saved || saved.version !== 1) return { ...defaults };
    const data = saved.data;
    return {
      side: data.side === 1 ? 1 : 0,
      difficulty: Object.hasOwn(grades, data.difficulty) ? data.difficulty : defaults.difficulty,
      duration: [20, 30, 60].includes(data.duration) ? data.duration : defaults.duration,
      wins: Number.isSafeInteger(data.wins) && data.wins >= 0 ? data.wins : 0,
      losses: Number.isSafeInteger(data.losses) && data.losses >= 0 ? data.losses : 0
    };
  } catch {
    return { ...defaults };
  }
}
function saveProfile() {
  try {
    saveGame(localStorage, saveKey, createGameState({ name: 'SohStx Hockey', initial: profile }));
  } catch {
    get('save-note').hidden = false;
  }
}

const profile = readProfile();
for (const key of ['side', 'difficulty', 'duration']) get(key).value = String(profile[key]);
let match = newMatch(profile);
let screen = 'menu';
let accumulator = 0;
let animationTime = 0;
const keys = new Set();
const pointers = new Map();
const queued = new Set();
const directions = {
  ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
  ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down'
};

function clearInput() {
  keys.clear();
  queued.clear();
  for (const button of pointers.values()) delete button.dataset.held;
  pointers.clear();
}

function show(next, title) {
  screen = next;
  clearInput();
  accumulator = 0;
  overlay.hidden = next === 'playing';
  setup.hidden = next === 'paused';
  get('pause-actions').hidden = next !== 'paused';
  pause.disabled = next !== 'playing';
  get('menu-title').textContent = title;
  get('record').textContent = profile.wins + ' wins · ' + profile.losses + ' losses';
  if (next !== 'playing') status.textContent = next === 'paused' ? 'Match paused.' : title;
  if (next === 'paused') get('resume').focus();
  if (next === 'menu' || next === 'finished') setup.querySelector('button').focus();
}

function start() {
  match = newMatch(profile);
  show('playing', '');
  renderScore();
  pause.focus();
}

setup.addEventListener('change', () => {
  profile.side = Number(get('side').value);
  profile.difficulty = get('difficulty').value;
  profile.duration = Number(get('duration').value);
  saveProfile();
});
setup.addEventListener('submit', event => {
  event.preventDefault();
  start();
});
const pauseMatch = () => show('paused', 'Paused');
pause.addEventListener('click', pauseMatch);
get('resume').addEventListener('click', () => {
  show('playing', '');
  pause.focus();
});
get('restart').addEventListener('click', start);
get('menu').addEventListener('click', () => {
  match = newMatch(profile);
  show('menu', 'Bev vs. London');
  status.textContent = 'Choose a skater to start.';
  renderScore();
});

const normalized = key => key.length === 1 ? key.toLowerCase() : key;
window.addEventListener('keydown', event => {
  const key = normalized(event.key);
  if (key === 'Escape' && !event.repeat) {
    if (screen === 'playing') pauseMatch();
    else if (screen === 'paused') get('resume').click();
    return;
  }
  if (screen !== 'playing' || event.altKey || event.ctrlKey || event.metaKey) return;
  if (Object.hasOwn(directions, key)) {
    event.preventDefault();
    keys.add(key);
  } else if ((key === ' ' || key === 'x') && !event.repeat) {
    event.preventDefault();
    queued.add(key === 'x' ? 'pass' : 'shoot');
  }
});
window.addEventListener('keyup', event => keys.delete(normalized(event.key)));
window.addEventListener('blur', () => {
  if (screen === 'playing') pauseMatch();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === 'playing') pauseMatch();
});

for (const button of document.querySelectorAll('.touch button')) {
  button.addEventListener('pointerdown', event => {
    if (screen !== 'playing') return;
    event.preventDefault();
    if (button.dataset.action) queued.add(button.dataset.action);
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, button);
    button.dataset.held = '';
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(event, ({ pointerId }) => {
      pointers.delete(pointerId);
      if (![...pointers.values()].includes(button)) delete button.dataset.held;
    });
  }
  button.addEventListener('click', event => {
    if (event.detail === 0 && screen === 'playing' && button.dataset.action) queued.add(button.dataset.action);
  });
}

function renderScore() {
  const seconds = Math.max(0, match.period === 4 ? Math.floor(match.clock) : Math.ceil(match.clock - 1e-7));
  get('period').textContent = match.period === 4 ? 'Overtime' : 'Period ' + match.period;
  get('clock').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  get('score-bev').textContent = match.score[0];
  get('score-london').textContent = match.score[1];
}

function renderStatus() {
  if (screen !== 'playing') return;
  const carrier = match.players[match.puck.owner];
  const message = match.phase === 'faceoff' ? 'Faceoff'
    : match.phase === 'intermission' ? 'End of period ' + match.period
    : match.phase === 'goal' ? teams[match.goalBy] + ' scores!'
    : carrier?.side === match.side ? 'Your puck' : carrier ? teams[carrier.side] + ' has the puck' : 'Loose puck';
  if (status.textContent !== message) status.textContent = message;
}

const ice = document.createElement('canvas');
ice.width = rink.width;
ice.height = rink.height;
const paint = ice.getContext('2d');
function circle(context, x, y, radius) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
}
function drawIce() {
  paint.fillStyle = '#193653';
  paint.fillRect(0, 0, rink.width, rink.height);
  const gradient = paint.createLinearGradient(0, rink.top, 0, rink.bottom);
  gradient.addColorStop(0, '#edf8ff');
  gradient.addColorStop(0.55, '#d8ebf7');
  gradient.addColorStop(1, '#bfddec');
  paint.fillStyle = gradient;
  paint.fillRect(rink.left, rink.top, rink.right - rink.left, rink.bottom - rink.top);
  paint.strokeStyle = '#e4f1fa';
  paint.lineWidth = 6;
  paint.strokeRect(rink.left, rink.top, rink.right - rink.left, rink.bottom - rink.top);
  for (const x of [rink.left, 296, center.x, 544, rink.right]) {
    paint.strokeStyle = x === 296 || x === 544 ? '#4b85ba' : '#bd536b';
    paint.lineWidth = x === center.x ? 4 : 2;
    paint.beginPath();
    paint.moveTo(x, rink.top);
    paint.lineTo(x, rink.bottom);
    paint.stroke();
  }
  for (const x of [185, center.x, 655]) {
    for (const y of x === center.x ? [center.y] : [141, 319]) {
      paint.strokeStyle = x === center.x ? '#4779a5' : '#c47684';
      paint.lineWidth = 2;
      circle(paint, x, y, x === center.x ? 62 : 35);
      paint.stroke();
      paint.fillStyle = paint.strokeStyle;
      circle(paint, x, y, 3.5);
      paint.fill();
    }
  }
  for (const [line, sign] of [[rink.left, 1], [rink.right, -1]]) {
    paint.beginPath();
    paint.ellipse(line, center.y, 34, rink.goal, 0, sign > 0 ? -Math.PI / 2 : Math.PI / 2, sign > 0 ? Math.PI / 2 : Math.PI * 1.5);
    paint.fillStyle = '#7cb5d852';
    paint.fill();
    paint.strokeStyle = '#6998b9';
    paint.stroke();
    const x = sign > 0 ? line - 25 : line;
    const y = center.y - rink.goal;
    paint.fillStyle = '#ecf5fb';
    paint.fillRect(x, y, 25, rink.goal * 2);
    paint.strokeStyle = '#a9c0cf';
    paint.lineWidth = 1;
    for (let row = 5; row < rink.goal * 2; row += 8) {
      paint.beginPath();
      paint.moveTo(x, y + row);
      paint.lineTo(x + 25, y + row);
      paint.stroke();
    }
    paint.strokeStyle = '#b63a54';
    paint.lineWidth = 4;
    paint.strokeRect(x, y, 25, rink.goal * 2);
  }
}
drawIce();

function render() {
  ctx.drawImage(ice, 0, 0);
  for (const player of match.players) {
    drawSkater(ctx, player, animationTime, player.id === match.active, match.goalBy === player.side);
  }
  const { puck } = match;
  ctx.fillStyle = '#122337';
  circle(ctx, puck.x, puck.y, 6);
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

startGameLoop(elapsed => {
  animationTime += Math.min(elapsed, 0.1) * 1000;
  if (screen === 'playing') {
    const held = new Set([...keys].map(key => directions[key]));
    for (const button of pointers.values()) held.add(button.dataset.dir);
    accumulator += Math.min(elapsed, 0.10);
    let stepped = false;
    while (accumulator >= step && screen === 'playing') {
      advance(match, {
        x: Number(held.has('right')) - Number(held.has('left')),
        y: Number(held.has('down')) - Number(held.has('up')),
        shoot: queued.has('shoot'), pass: queued.has('pass')
      });
      accumulator -= step;
      stepped = true;
      queued.clear();
      if (match.phase === 'finished') {
        const won = match.winner === match.side;
        profile[won ? 'wins' : 'losses']++;
        saveProfile();
        show('finished', teams[match.winner] + ' wins!');
      }
    }
    if (stepped) {
      renderScore();
      renderStatus();
    }
  }
  render();
});
renderScore();
get('record').textContent = profile.wins + ' wins · ' + profile.losses + ' losses';

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('Hockey offline setup failed:', error.message);
  });
}
