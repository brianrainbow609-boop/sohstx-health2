import { animationFrame, createGameState, loadGame, saveGame } from '/games/shared/game-kit.mjs';
import { startGameLoop } from './engine/game-loop.mjs';
import { createGameAudio } from './engine/game-audio.mjs';
import { BOARD, DIFFICULTIES, SHOTS, STEP, TARGET, canRestore, chooseCpuShot, newMatch, nextEnd, shotDistance, startShot, stepShot, zone } from './rules.mjs';

const $ = id => document.getElementById(id);
const saveKey = 'shuffle-deez';
const board = $('board').getContext('2d');
const sprite = $('sprite').getContext('2d');
const photo = new Image();
photo.src = '/tire-shots-rival/roster/motion/blue-cap-retread-tech.png';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const audio = createGameAudio();
const colors = ['#71e2cb', '#ff9071'];
const sliders = [$('lane'), $('aim'), $('power')];

let match = newMatch();
try {
  const saved = loadGame(localStorage, saveKey);
  if (saved?.version === 1 && canRestore(saved.data.match)) {
    match = saved.data.match;
    $('sound').checked = saved.data.sound !== false;
  }
} catch {
  // A malformed or inaccessible save should never prevent starting a match.
}
$('mode').value = match.mode;
$('difficulty').value = match.difficulty;

let accumulator = 0;
let clock = 0;
let turnStarted = 0;
let shotSide = 0;
let returnFocus = false;

const cpuTurn = () => match.mode === 'cpu' && match.turn === 1;
const names = () => match.mode === 'cpu' ? ['You', 'D'] : ['Player 1', 'Player 2'];
const controls = () => ({ lane: Number($('lane').value), angle: Number($('aim').value), power: Number($('power').value) });
const puckCount = count => count + (count === 1 ? ' puck' : ' pucks');
const scoreText = count => count + (count === 1 ? ' point' : ' points');

function save() {
  try {
    saveGame(localStorage, saveKey, createGameState({ name: 'Shuffle Deez', initial: { match, sound: $('sound').checked } }));
    $('save-note').hidden = true;
  } catch {
    $('save-note').hidden = false;
  }
}

function status() {
  const players = names();
  if (match.phase === 'sliding') return shotSide === 0 && match.mode === 'cpu' ? 'Your puck is sliding.' : players[shotSide] + ' slides a puck.';
  if (match.phase === 'finished') {
    if (match.mode === 'cpu') return match.totals[0] >= TARGET ? 'You win the match!' : 'D wins the match!';
    return players[match.totals[0] >= TARGET ? 0 : 1] + ' wins the match!';
  }
  if (match.phase === 'scored') {
    if (match.last[0]) return (match.mode === 'cpu' ? 'You score ' : 'Player 1 scores ') + scoreText(match.last[0]) + '.';
    if (match.last[1]) return players[1] + ' scores ' + scoreText(match.last[1]) + '.';
    return 'No points this end.';
  }
  if (cpuTurn()) return 'D is lining up a shot.';
  return match.mode === 'cpu' ? 'Your shot.' : players[match.turn] + ', your shot.';
}

function updateSliders() {
  const { lane, angle, power } = controls();
  $('lane-value').textContent = lane === 50 ? 'Center' : lane < 50 ? 'Left ' + (50 - lane) : 'Right ' + (lane - 50);
  $('aim-value').textContent = angle ? Math.abs(angle) + '° ' + (angle < 0 ? 'left' : 'right') : 'Straight';
  $('power-value').textContent = power + '%';
}

function refresh() {
  const players = names();
  const canShoot = match.phase === 'ready' && !cpuTurn();
  for (const side of [0, 1]) {
    $('name-' + side).textContent = players[side];
    $('score-' + side).textContent = match.totals[side];
    $('left-' + side).textContent = puckCount(SHOTS - match.taken[side]);
  }
  $('end').textContent = match.end;
  $('status').textContent = status();
  $('table-description').textContent = match.pucks.length ? match.pucks.slice().sort((a, b) => a.y - b.y)
    .map(puck => {
      const lane = puck.x < 40 ? 'left' : puck.x > 60 ? 'right' : 'center';
      return players[puck.side] + ': ' + (zone(puck) ? scoreText(zone(puck)) : 'outside scoring zones') + ', ' + lane + ' lane';
    }).join('. ') + '.' : 'The board is clear.';
  $('shoot').disabled = !canShoot;
  for (const input of sliders) input.disabled = !canShoot;
  $('next').hidden = !['scored', 'finished'].includes(match.phase);
  $('next').textContent = match.phase === 'finished' ? 'Play again' : 'Next end';
  $('difficulty').disabled = $('mode').value === 'local';
}

function cue(name) {
  if ($('sound').checked) audio.play(name);
}

function launch(shot) {
  shotSide = match.turn;
  startShot(match, shot);
  refresh();
}

function restart() {
  match = newMatch($('mode').value, DIFFICULTIES.includes($('difficulty').value) ? $('difficulty').value : 'club');
  accumulator = 0;
  returnFocus = false;
  $('confirm-new').hidden = true;
  save();
  refresh();
  $('shoot').focus();
}

for (const input of sliders) input.addEventListener('input', updateSliders);
$('shoot').addEventListener('click', () => {
  if (match.phase !== 'ready' || cpuTurn()) return;
  returnFocus = document.activeElement === $('shoot');
  if ($('sound').checked) void audio.unlock().then(() => cue('pickup'));
  launch(controls());
});
$('next').addEventListener('click', () => {
  if (match.phase === 'finished') {
    restart();
    return;
  }
  nextEnd(match);
  turnStarted = clock;
  save();
  refresh();
  if (!$('shoot').disabled) $('shoot').focus();
});
$('mode').addEventListener('change', () => { $('difficulty').disabled = $('mode').value === 'local'; });
$('sound').addEventListener('change', () => {
  if ($('sound').checked) void audio.unlock();
  if (match.phase !== 'sliding') save();
});
$('new').addEventListener('click', () => {
  if (match.phase === 'finished' || (match.end === 1 && !match.taken.some(Boolean))) restart();
  else {
    $('confirm-new').hidden = false;
    $('cancel').focus();
  }
});
$('replace').addEventListener('click', restart);
$('cancel').addEventListener('click', () => {
  $('confirm-new').hidden = true;
  $('new').focus();
});

function point(x, y) {
  const depth = y / BOARD.length;
  return [150 + (x - BOARD.width / 2) * (1.55 + depth * 0.73), 30 + y * 1.27];
}

function drawPuck(puck, ghost = false) {
  const [x, y] = point(puck.x, puck.y);
  const radius = 8.3 + puck.y / BOARD.length * 3.5;
  board.save();
  board.globalAlpha = ghost ? 0.56 : 1;
  board.fillStyle = '#151811';
  board.beginPath();
  board.ellipse(x, y + 3, radius + 2, radius * .83 + 1, 0, 0, Math.PI * 2);
  board.fill();
  board.beginPath();
  board.ellipse(x, y, radius, radius * .82, 0, 0, Math.PI * 2);
  board.fillStyle = colors[puck.side];
  board.fill();
  board.beginPath();
  board.ellipse(x, y, radius * .55, radius * .43, 0, 0, Math.PI * 2);
  board.strokeStyle = '#18221e';
  board.lineWidth = 1.4;
  board.stroke();
  board.restore();
}

const surface = document.createElement('canvas');
surface.width = 300;
surface.height = 620;
const paint = surface.getContext('2d');
function polygon(corners, fill) {
  paint.beginPath();
  corners.forEach(([x, y], index) => index ? paint.lineTo(x, y) : paint.moveTo(x, y));
  paint.closePath();
  paint.fillStyle = fill;
  paint.fill();
}
const grain = paint.createLinearGradient(40, 0, 260, 0);
grain.addColorStop(0, '#996239');
grain.addColorStop(.3, '#c19059');
grain.addColorStop(.65, '#d8a971');
grain.addColorStop(1, '#a26d42');
const corners = inset => [point(-inset, -inset), point(100 + inset, -inset), point(100 + inset, 440 + inset), point(-inset, 440 + inset)];
polygon(corners(14), '#4c3123');
polygon(corners(9), '#271f1b');
polygon(corners(0), grain);
for (let i = 1; i < 32; i++) {
  const lane = i * 3.105;
  paint.beginPath();
  paint.moveTo(...point(lane, 0));
  paint.lineTo(...point(lane, 440));
  paint.strokeStyle = i % 5 ? '#683b1e28' : '#653a235c';
  paint.stroke();
}
paint.font = 'bold 26px Georgia';
paint.textAlign = 'center';
paint.textBaseline = 'middle';
let previous = 0;
for (const [index, line] of BOARD.lines.entries()) {
  paint.beginPath();
  paint.moveTo(...point(0, line));
  paint.lineTo(...point(100, line));
  paint.strokeStyle = '#5c351e';
  paint.lineWidth = 2;
  paint.stroke();
  paint.fillStyle = '#5c351e';
  paint.fillText(3 - index, ...point(50, (previous + line) / 2));
  previous = line;
}
paint.setLineDash([4, 5]);
paint.beginPath();
paint.moveTo(...point(7, BOARD.release));
paint.lineTo(...point(93, BOARD.release));
paint.stroke();
paint.setLineDash([]);

function draw() {
  board.clearRect(0, 0, 300, 620);
  board.drawImage(surface, 0, 0);
  if (match.phase === 'ready' && !cpuTurn()) {
    const { lane, angle, power } = controls();
    const rad = angle * Math.PI / 180;
    const distance = Math.min(74, shotDistance(power));
    const [x, y] = point(lane, BOARD.release);
    board.beginPath();
    board.moveTo(x, y);
    board.lineTo(...point(lane + Math.sin(rad) * distance, BOARD.release - Math.cos(rad) * distance));
    board.setLineDash([4, 5]);
    board.lineWidth = 2;
    board.strokeStyle = '#252d25';
    board.stroke();
    board.setLineDash([]);
    drawPuck({ x: lane, y: BOARD.release, side: match.turn }, true);
  }
  for (const puck of match.pucks) drawPuck(puck);
  if (photo.complete && photo.naturalWidth) {
    const animated = match.mode === 'cpu' && (cpuTurn() || match.phase === 'sliding' && shotSide === 1);
    const frame = animated && !reducedMotion.matches ? animationFrame({ frameCount: 8, fps: 7, elapsedMs: clock * 1000 }) : 0;
    sprite.clearRect(0, 0, 128, 128);
    sprite.drawImage(photo, frame * 128, 0, 128, 128, 0, 0, 128, 128);
  }
}

updateSliders();
refresh();
startGameLoop(elapsed => {
  clock += Math.min(elapsed, 0.1);
  if (match.phase === 'ready' && cpuTurn() && clock - turnStarted >= 0.55) launch(chooseCpuShot(match));
  if (match.phase === 'sliding') {
    accumulator += Math.min(elapsed, 0.1);
    while (accumulator >= STEP) {
      accumulator -= STEP;
      if (stepShot(match)) {
        accumulator = 0;
        turnStarted = clock;
        save();
        cue(match.phase === 'finished' ? 'complete' : match.phase === 'scored' ? 'objective' : 'level');
        refresh();
        if (returnFocus && (match.phase !== 'ready' || !cpuTurn())) {
          const focused = document.activeElement;
          if (focused === document.body || focused === $('shoot')) {
            (match.phase === 'ready' ? $('shoot') : $('next')).focus();
          }
          returnFocus = false;
        }
        break;
      }
    }
  }
  draw();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
