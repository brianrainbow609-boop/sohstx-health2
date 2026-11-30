export const rink = { width: 840, height: 460, left: 48, right: 792, top: 34, bottom: 426, goal: 59 };
export const center = { x: rink.width / 2, y: rink.height / 2 };
export const step = 1 / 120;
export const teams = ['Bev', 'London'];
export const grades = { rookie: [158, 0.30, 0.13], club: [195, 0.19, 0.09], ace: [224, 0.11, 0.055] };
const playerRadius = 15;
const puckRadius = 5;
const end = side => side === 0 ? rink.right : rink.left;
const attack = side => side === 0 ? 1 : -1;
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function direction(x, y) {
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : { x: 0, y: 0 };
}

export function faceoff(match) {
  match.puck = { ...center, vx: 0, vy: 0, owner: null, lock: 0, receiver: null };
  match.players = [0, 1, 2, 3].map(id => {
    const side = id % 2;
    return {
      id, side, x: center.x - attack(side) * (id < 2 ? 67 : 145),
      y: center.y + (id < 2 ? 0 : attack(side) * 104),
      vx: 0, vy: 0, fx: attack(side), fy: 0, pose: '', cue: 0, stagger: 0, check: 0, recovery: 0,
      decision: 0, target: center
    };
  });
  match.active = match.side;
  match.phase = 'faceoff';
  match.delay = 0.85;
  match.goalBy = null;
}

export function newMatch({ side = 0, difficulty = 'club', duration = 30 } = {}) {
  const match = { side, difficulty, duration, clock: duration, period: 1, score: [0, 0], winner: null };
  faceoff(match);
  return match;
}

function release(match, player, aim, speed, receiver = null) {
  const { puck } = match;
  if (puck.owner !== player.id) return;
  const heading = direction(aim.x - player.x, aim.y - player.y);
  puck.x = player.x + heading.x * 20;
  puck.y = player.y + heading.y * 20;
  puck.vx = heading.x * speed + player.vx * 0.15;
  puck.vy = heading.y * speed + player.vy * 0.15;
  puck.owner = null;
  puck.lock = 0.18;
  puck.receiver = receiver;
  player.fx = heading.x;
  player.fy = heading.y;
  player.pose = 'shoot';
  player.cue = 0.32;
}

function ai(match, player) {
  const { puck } = match;
  const teammate = match.players[(player.id + 2) % 4];
  const lead = player.id < 2;
  const [speed, reaction, error] = grades[match.difficulty];
  const sign = attack(player.side);
  if (puck.owner === player.id) {
    const shotY = center.y + (player.y > center.y + 8 ? 30 : -30);
    if (Math.abs(end(player.side) - player.x) < 305 && Math.abs(player.y - center.y) < 130) {
      release(match, player, { x: end(player.side), y: shotY + Math.sin(match.clock * 5) * error * 150 }, 590);
    }
    return { ...direction(end(player.side) - sign * 45 - player.x, shotY - player.y), speed };
  }
  const chaser = teammate.id === match.active
    ? distance(teammate, puck) > 150 && puck.owner !== teammate.id
    : lead && puck.owner !== teammate.id;
  if (player.decision <= 0) {
    player.decision = reaction;
    player.target = chaser
      ? { x: puck.x + puck.vx * error, y: puck.y + puck.vy * error }
      : {
          x: clamp(puck.x - sign * 96, rink.left + 82, rink.right - 82),
          y: center.y + (puck.y > center.y ? -102 : 102)
        };
  }
  if (chaser && puck.owner !== null && match.players[puck.owner].side !== player.side &&
      distance(player, match.players[puck.owner]) < 44 && player.recovery <= 0) beginCheck(player);
  return {
    ...direction(player.target.x - player.x, player.target.y - player.y),
    speed: Math.min(speed, distance(player, player.target) * 8)
  };
}

function beginCheck(player) {
  if (player.recovery > 0 || player.stagger > 0) return;
  player.check = 0.21;
  player.recovery = 0.78;
  player.pose = 'check';
  player.cue = 0.28;
}

function skate(player, motion, dt) {
  const d = direction(motion.x, motion.y);
  if ((d.x || d.y) && player.cue <= 0) {
    player.fx = d.x;
    player.fy = d.y;
  }
  const power = player.stagger > 0 ? 0 : motion.speed;
  const boost = player.check > 0 ? 145 : 0;
  const grip = Math.min(1, dt * (power ? 12 : 6));
  player.vx += (d.x * power + player.fx * boost - player.vx) * grip;
  player.vy += (d.y * power + player.fy * boost - player.vy) * grip;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
}

function collidePlayers(match, a, b) {
  const gap = distance(a, b);
  if (gap >= 2 * playerRadius) return;
  const normal = gap ? direction(b.x - a.x, b.y - a.y) : { x: 1, y: 0 };
  const overlap = (2 * playerRadius - gap) / 2;
  a.x -= normal.x * overlap;
  a.y -= normal.y * overlap;
  b.x += normal.x * overlap;
  b.y += normal.y * overlap;
  if (a.side === b.side) return;
  for (const [checker, other] of [[a, b], [b, a]]) {
    if (checker.check <= 0 || other.stagger > 0) continue;
    checker.check = 0;
    other.stagger = 0.46;
    other.pose = 'hit';
    other.cue = 0.46;
    const push = direction(other.x - checker.x, other.y - checker.y);
    other.vx += push.x * 180;
    other.vy += push.y * 180;
    if (match.puck.owner === other.id) {
      Object.assign(match.puck, { owner: null, receiver: null, lock: 0.24,
        x: other.x + push.x * 19, y: other.y + push.y * 19, vx: push.x * 230, vy: push.y * 230 });
    }
  }
}

function goal(match, side) {
  match.score[side]++;
  match.goalBy = side;
  match.phase = 'goal';
  match.delay = 1.05;
  if (match.period === 4) match.winner = side;
}

function movePuck(match, dt) {
  const { puck, players } = match;
  if (puck.owner !== null) {
    const carrier = players[puck.owner];
    puck.x = clamp(carrier.x + carrier.fx * 15, rink.left + puckRadius, rink.right - puckRadius);
    puck.y = clamp(carrier.y + carrier.fy * 15, rink.top + puckRadius, rink.bottom - puckRadius);
    return;
  }
  const drag = Math.exp(-0.66 * dt);
  const oldX = puck.x;
  const oldY = puck.y;
  puck.vx *= drag;
  puck.vy *= drag;
  puck.x += puck.vx * dt;
  puck.y += puck.vy * dt;
  if (puck.y < rink.top + puckRadius || puck.y > rink.bottom - puckRadius) {
    puck.y = clamp(puck.y, rink.top + puckRadius, rink.bottom - puckRadius);
    puck.vy *= -0.79;
  }
  const left = puck.x < rink.left + puckRadius;
  const right = puck.x > rink.right - puckRadius;
  if (left || right) {
    const line = left ? rink.left : rink.right;
    const crossing = (left && puck.x <= line) || (right && puck.x >= line);
    const crossingY = crossing ? oldY + (puck.y - oldY) * clamp((line - oldX) / (puck.x - oldX), 0, 1) : puck.y;
    if (Math.abs(crossingY - center.y) < rink.goal - puckRadius) {
      if (crossing) return goal(match, left ? 1 : 0);
    } else {
      puck.x = clamp(puck.x, rink.left + puckRadius, rink.right - puckRadius);
      puck.vx *= -0.79;
    }
  }
  puck.lock -= dt;
  if (puck.lock > 0) return;
  const receiver = players.reduce((nearest, player) => {
    if (player.stagger > 0 || distance(player, puck) >= (nearest ? distance(nearest, puck) : 20)) return nearest;
    return player;
  }, null);
  if (!receiver) return;
  const speed = Math.hypot(puck.vx, puck.vy);
  if (speed < 340 || puck.receiver === receiver.id) {
    puck.owner = receiver.id;
    puck.receiver = null;
    puck.vx = 0;
    puck.vy = 0;
    if (receiver.side === match.side) match.active = receiver.id;
  } else {
    const n = direction(puck.x - receiver.x, puck.y - receiver.y);
    const toward = puck.vx * n.x + puck.vy * n.y;
    if (toward >= 0) return;
    puck.vx -= 1.6 * toward * n.x;
    puck.vy -= 1.6 * toward * n.y;
    receiver.pose = 'hit';
    receiver.cue = 0.22;
    puck.lock = 0.055;
  }
}

function nextPeriod(match) {
  if (match.period === 3 && match.score[0] !== match.score[1]) {
    match.winner = match.score[0] > match.score[1] ? 0 : 1;
    match.phase = 'finished';
    return;
  }
  match.period++;
  match.clock = match.period === 4 ? 0 : match.duration;
  faceoff(match);
}

export function advance(match, input = {}, dt = step) {
  if (match.phase === 'finished') return;
  if (match.phase !== 'play') {
    match.delay -= dt;
    if (match.delay > 0) return;
    if (match.winner !== null) match.phase = 'finished';
    else if (match.phase === 'intermission' || (match.phase === 'goal' && match.period < 4 && match.clock <= 0)) nextPeriod(match);
    else if (match.phase === 'goal') faceoff(match);
    else match.phase = 'play';
    return;
  }
  if (match.period < 4) match.clock = Math.max(0, match.clock - dt);
  else match.clock += dt;
  const active = input.cpu ? -1 : match.active;
  for (const player of match.players) {
    player.cue -= dt;
    player.stagger -= dt;
    player.check -= dt;
    player.recovery -= dt;
    player.decision -= dt;
    if (player.id !== active) {
      skate(player, ai(match, player), dt);
      continue;
    }
    const d = direction(input.x ?? 0, input.y ?? 0);
    if (player.stagger <= 0 && (input.shoot || input.pass)) {
      const teammate = match.players[(player.id + 2) % 4];
      if (input.pass) {
        release(match, player, { x: teammate.x + teammate.vx * 0.17, y: teammate.y + teammate.vy * 0.17 }, 400, teammate.id);
      } else if (match.puck.owner === player.id) {
        const aimY = d.y || player.fy;
        release(match, player, { x: end(player.side), y: center.y + aimY * 44 }, 665);
      } else beginCheck(player);
    }
    skate(player, { ...d, speed: 239 }, dt);
  }
  for (let i = 0; i < match.players.length; i++) {
    for (let j = i + 1; j < match.players.length; j++) collidePlayers(match, match.players[i], match.players[j]);
  }
  for (const player of match.players) {
    player.x = clamp(player.x, rink.left + playerRadius, rink.right - playerRadius);
    player.y = clamp(player.y, rink.top + playerRadius, rink.bottom - playerRadius);
  }
  movePuck(match, dt);
  if (match.phase === 'play' && match.period < 4 && match.clock <= 0) {
    match.phase = 'intermission';
    match.delay = 0.95;
  }
}
