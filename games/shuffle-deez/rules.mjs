export const BOARD = Object.freeze({ width: 100, length: 440, release: 409, radius: 7, lines: [48, 96, 154] });
export const STEP = 1 / 120;
export const SHOTS = 4;
export const TARGET = 15;
export const DIFFICULTIES = ['casual', 'club', 'pro'];
const drag = 150;
const separation = BOARD.radius * 2;
const settings = { casual: 4, club: 2, pro: 0.65 };

export function launchSpeed(power) {
  return 110 + 2.65 * power;
}

export function shotDistance(power) {
  return launchSpeed(power) ** 2 / (2 * drag);
}

export function zone(puck) {
  if (puck.y <= BOARD.radius) return 4;
  const line = BOARD.lines.findIndex(y => puck.y + BOARD.radius < y);
  return line === -1 ? 0 : 3 - line;
}

export function scoreEnd(pucks) {
  const ranked = pucks.flatMap(puck => {
    const points = zone(puck);
    return points ? [{ ...puck, points }] : [];
  }).sort((a, b) => a.y - b.y);
  const leader = ranked[0];
  const rival = ranked.find(puck => puck.side !== leader.side);
  if (!leader || (rival && Math.abs(leader.y - rival.y) < 0.2)) return [0, 0];
  const points = ranked.filter(puck => puck.side === leader.side && (!rival || puck.y < rival.y))
    .reduce((sum, puck) => sum + puck.points, 0);
  return leader.side === 0 ? [points, 0] : [0, points];
}

export function newMatch(mode = 'cpu', difficulty = 'club') {
  return { mode, difficulty, end: 1, first: 0, turn: 0, taken: [0, 0], totals: [0, 0],
    last: [0, 0], phase: 'ready', pucks: [] };
}

export function startShot(match, { lane, angle, power }) {
  const speed = launchSpeed(power);
  const radians = angle * Math.PI / 180;
  match.pucks.push({ side: match.turn, x: lane, y: BOARD.release,
    vx: Math.sin(radians) * speed, vy: -Math.cos(radians) * speed });
  match.taken[match.turn]++;
  match.phase = 'sliding';
}

function move(puck) {
  const speed = Math.hypot(puck.vx, puck.vy);
  if (!speed) return;
  const next = Math.max(0, speed - drag * STEP);
  const distance = (speed + next) / 2 * Math.min(STEP, speed / drag);
  puck.x += puck.vx / speed * distance;
  puck.y += puck.vy / speed * distance;
  puck.vx *= next / speed;
  puck.vy *= next / speed;
}

function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  if (distance >= separation) return;
  const nx = distance ? dx / distance : 1;
  const ny = distance ? dy / distance : 0;
  const overlap = (separation - distance) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  const approach = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (approach <= 0) return;
  const impulse = 0.92 * approach;
  a.vx -= nx * impulse;
  a.vy -= ny * impulse;
  b.vx += nx * impulse;
  b.vy += ny * impulse;
}

function onBoard(puck) {
  return puck.x >= 0 && puck.x <= BOARD.width && puck.y >= 0 && puck.y <= BOARD.length;
}

export function stepShot(match) {
  if (match.phase !== 'sliding') return false;
  for (const puck of match.pucks) move(puck);
  match.pucks = match.pucks.filter(onBoard);
  for (let i = 0; i < match.pucks.length; i++) {
    for (let j = i + 1; j < match.pucks.length; j++) collide(match.pucks[i], match.pucks[j]);
  }
  match.pucks = match.pucks.filter(onBoard);
  if (match.pucks.some(puck => puck.vx || puck.vy)) return false;

  if (match.taken.every(count => count === SHOTS)) {
    match.last = scoreEnd(match.pucks);
    match.totals = match.totals.map((total, side) => total + match.last[side]);
    match.phase = match.totals.some(points => points >= TARGET) ? 'finished' : 'scored';
  } else {
    match.turn = 1 - match.turn;
    match.phase = 'ready';
  }
  return true;
}

export function nextEnd(match) {
  if (match.phase !== 'scored') return;
  match.end++;
  match.first = match.last[0] ? 0 : match.last[1] ? 1 : 1 - match.first;
  match.turn = match.first;
  match.taken = [0, 0];
  match.pucks = [];
  match.phase = 'ready';
}

export function chooseCpuShot(match, random = Math.random) {
  const accuracy = settings[match.difficulty];
  const candidates = [19, 34, 50, 66, 81];
  const bestRival = match.pucks.filter(puck => puck.side !== match.turn).sort((a, b) => a.y - b.y)[0];
  const attempts = [];
  for (const lane of candidates) {
    for (const distanceFromEnd of [11, 26, 53]) {
      attempts.push({ lane, angle: 0, power: (Math.sqrt(2 * drag * (BOARD.release - distanceFromEnd)) - 110) / 2.65 });
    }
  }
  if (bestRival && zone(bestRival)) {
    const lane = Math.min(91, Math.max(9, bestRival.x));
    const angle = Math.atan2(bestRival.x - lane, BOARD.release - bestRival.y) * 180 / Math.PI;
    attempts.push({ lane, angle, power: 90 }, { lane, angle, power: 96 });
  }
  let best = attempts[0];
  let rating = -Infinity;
  for (const attempt of attempts) {
    const simulation = structuredClone(match);
    startShot(simulation, attempt);
    for (let i = 0; i < 600 && simulation.phase === 'sliding'; i++) stepShot(simulation);
    const score = scoreEnd(simulation.pucks);
    const value = score[match.turn] - score[1 - match.turn] + random() * accuracy;
    if (value > rating) {
      best = attempt;
      rating = value;
    }
  }
  return { lane: best.lane, angle: best.angle, power: Math.min(100, Math.max(0, best.power + (random() - 0.5) * accuracy)) };
}

function validPair(pair, max) {
  return Array.isArray(pair) && pair.length === 2 && pair.every(value => Number.isSafeInteger(value) && value >= 0 && value <= max);
}

export function canRestore(match) {
  if (!match || !['cpu', 'local'].includes(match.mode) || !DIFFICULTIES.includes(match.difficulty)
    || !Number.isSafeInteger(match.end) || match.end < 1 || ![0, 1].includes(match.first)
    || ![0, 1].includes(match.turn) || !['ready', 'scored', 'finished'].includes(match.phase)
    || !validPair(match.taken, SHOTS) || !validPair(match.totals, TARGET - 1 + SHOTS * 4)
    || !validPair(match.last, SHOTS * 4) || !Array.isArray(match.pucks)
    || match.pucks.length > match.taken[0] + match.taken[1]) return false;

  const count = match.taken[0] + match.taken[1];
  const complete = match.phase !== 'ready';
  const expectedTurn = count % 2 ? 1 - match.first : match.first;
  if (match.taken[match.first] !== Math.ceil(count / 2) || complete !== (count === 2 * SHOTS)
    || match.turn !== (complete ? 1 - match.first : expectedTurn)
    || (match.phase === 'finished') !== match.totals.some(total => total >= TARGET)
    || match.totals.every(total => total >= TARGET)) return false;

  const validPucks = match.pucks.every(puck => puck && [0, 1].includes(puck.side)
    && Number.isFinite(puck.x) && Number.isFinite(puck.y) && onBoard(puck)
    && puck.vx === 0 && puck.vy === 0)
    && [0, 1].every(side => match.pucks.filter(puck => puck.side === side).length <= match.taken[side]);
  return validPucks && (!complete || scoreEnd(match.pucks).every((points, side) =>
    points === match.last[side] && points <= match.totals[side]));
}
