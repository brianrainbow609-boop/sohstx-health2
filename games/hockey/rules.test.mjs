import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, center, grades, newMatch, rink, step } from './rules.mjs';

function tick(match, ticks, input = {}) {
  for (let i = 0; i < ticks; i++) advance(match, input);
}
function open(options) {
  const match = newMatch(options);
  tick(match, 104);
  return match;
}

test('choosing either skater controls that side with normalized movement', () => {
  for (const side of [0, 1]) {
    const match = open({ side });
    const player = match.players[side];
    const before = player.x;
    tick(match, 24, { x: 1, y: 1 });
    assert.equal(match.active, side);
    assert.ok(player.x > before);
    assert.ok(Math.abs(player.vx - player.vy) < 0.01);
    assert.ok(Math.hypot(player.vx, player.vy) < 240);
  }
});

test('puck drag and boards rebound outside the mouth on both ends', () => {
  for (const sign of [-1, 1]) {
    const match = open();
    Object.assign(match.puck, { x: sign === -1 ? rink.left + 7 : rink.right - 7,
      y: rink.top + 8, vx: sign * 490, vy: -490 });
    advance(match);
    assert.ok(match.puck.vx * sign < 0);
    assert.ok(match.puck.vy > 0);
    assert.ok(Math.abs(match.puck.vx) < 490);
    assert.deepEqual(match.score, [0, 0]);
  }
});

test('a shot must cross the goal line and only scores once before faceoff', () => {
  for (const side of [0, 1]) {
    const match = open({ side });
    const player = match.players[side];
    Object.assign(player, { x: side === 0 ? rink.right - 85 : rink.left + 85, y: center.y });
    match.puck.owner = side;
    advance(match, { shoot: true });
    assert.equal(player.pose, 'shoot');
    assert.equal(match.puck.owner, null);
    assert.equal(match.score[side], 0);
    tick(match, 30);
    assert.equal(match.score[side], 1);
    assert.equal(match.phase, 'goal');
    tick(match, 135);
    assert.equal(match.score[side], 1);
    assert.equal(match.phase, 'faceoff');
  }
});

test('a successful pass transfers control to the wing on reception', () => {
  const match = open();
  const wing = match.players[2];
  Object.assign(wing, { x: match.players[0].x, y: center.y - 90, decision: 1, target: { x: match.players[0].x, y: center.y - 90 } });
  match.puck.owner = 0;
  advance(match, { pass: true });
  assert.equal(match.puck.receiver, 2);
  assert.equal(match.active, 0);
  tick(match, 35);
  assert.equal(match.puck.owner, 2);
  assert.equal(match.active, 2);
});

test('a defending check knocks the puck loose and staggers the carrier', () => {
  const match = open();
  const rival = match.players[1];
  rival.x = match.players[0].x + 25;
  rival.y = match.players[0].y;
  match.puck.owner = rival.id;
  advance(match, { shoot: true, x: 1 });
  assert.equal(match.puck.owner, null);
  assert.equal(rival.pose, 'hit');
  assert.ok(rival.stagger > 0);
});

test('three periods use the configured clock and a late goal counts once', () => {
  const match = open({ duration: 20 });
  match.clock = step / 2;
  Object.assign(match.puck, { x: rink.right - 2, y: center.y, vx: 570 });
  advance(match);
  assert.equal(match.clock, 0);
  assert.equal(match.phase, 'goal');
  tick(match, 140);
  assert.equal(match.period, 2);
  assert.equal(match.clock, 20);
  for (let period = 2; period <= 3; period++) {
    match.phase = 'play';
    match.clock = step / 2;
    advance(match);
    assert.equal(match.phase, 'intermission');
    tick(match, 116);
  }
  assert.equal(match.phase, 'finished');
  assert.equal(match.winner, 0);
});

test('a tie enters sudden-death overtime', () => {
  const match = open();
  match.period = 3;
  match.clock = step / 2;
  advance(match);
  tick(match, 225);
  assert.equal(match.period, 4);
  assert.equal(match.phase, 'play');
  Object.assign(match.puck, { x: rink.left + 2, y: center.y, vx: -550 });
  advance(match);
  tick(match, 130);
  assert.equal(match.phase, 'finished');
  assert.deepEqual(match.score, [0, 1]);
  assert.equal(match.winner, 1);
});

test('AI completes full matches at each of the three difficulties', () => {
  for (const difficulty of Object.keys(grades)) {
    const match = newMatch({ difficulty, duration: 20 });
    for (let i = 0; i < 24000 && match.phase !== 'finished'; i++) advance(match, { cpu: true });
    assert.equal(match.phase, 'finished', difficulty);
    assert.ok(match.score[match.winner] > match.score[1 - match.winner]);
    assert.ok(match.period >= 3);
  }
});
