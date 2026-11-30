import test from 'node:test';
import assert from 'node:assert/strict';
import { BOARD, canRestore, chooseCpuShot, newMatch, nextEnd, scoreEnd, startShot, stepShot, zone } from './rules.mjs';

const puck = (side, y, x = 50) => ({ side, y, x, vx: 0, vy: 0 });
function slide(match, power, lane = 50, angle = 0) {
  startShot(match, { lane, angle, power });
  let ticks = 0;
  for (; ticks < 600 && match.phase === 'sliding'; ticks++) stepShot(match);
  assert.ok(ticks < 600, 'shot must settle');
}

test('scoring requires clearing a line, and a hanger earns four', () => {
  assert.deepEqual([3, 7, 8, 40, 41, 89, 147, 155].map(y => zone(puck(0, y))), [4, 4, 3, 3, 2, 1, 0, 0]);
});
test('only the leading side scores its pucks ahead of the best opponent', () => {
  assert.deepEqual(scoreEnd([puck(0, 6), puck(0, 30), puck(1, 84), puck(0, 110)]), [7, 0]);
  assert.deepEqual(scoreEnd([puck(0, 12), puck(1, 12.1)]), [0, 0]);
  assert.deepEqual(scoreEnd([puck(1, 11), puck(0, 170)]), [0, 3]);
});
test('physics preserves a hanger and removes pucks that leave either edge', () => {
  const match = newMatch('local');
  slide(match, 90, 20);
  assert.equal(zone(match.pucks[0]), 4);
  slide(match, 100, 60);
  slide(match, 82, 91, 12);
  assert.equal(match.pucks.length, 1);
  assert.deepEqual(match.taken, [2, 1]);
  assert.ok(canRestore(match));
});
test('a following puck can knock a hanger off the end', () => {
  const match = newMatch('local');
  slide(match, 90);
  const first = match.pucks[0];
  assert.equal(first.side, 0);
  slide(match, 95);
  assert.ok(!match.pucks.includes(first));
  assert.ok(match.pucks.some(p => p.side === 1 && p.y < 20));
});
test('eight alternating shots score one end and reset the board for the next', () => {
  const match = newMatch('local');
  for (const lane of [20, 40, 60, 80]) {
    slide(match, 90, lane);
    slide(match, 0, lane);
  }
  assert.deepEqual(match.taken, [4, 4]);
  assert.equal(match.phase, 'finished');
  assert.ok(canRestore(match));

  const next = newMatch('local');
  slide(next, 82, 20);
  for (const lane of [40, 60, 80, 20, 40, 60, 80]) slide(next, 0, lane, 10);
  assert.equal(next.phase, 'scored');
  assert.equal(next.totals[0], 2);
  assert.ok(canRestore(next));
  nextEnd(next);
  assert.equal(next.end, 2);
  assert.deepEqual(next.taken, [0, 0]);
  assert.deepEqual(next.pucks, []);
  assert.equal(next.turn, 0);
  assert.ok(canRestore(next));
});
test('D searches legal shots without altering the current position', () => {
  const match = newMatch('cpu', 'pro');
  slide(match, 82, 50);
  const before = structuredClone(match);
  const shot = chooseCpuShot(match, () => 0.5);
  assert.deepEqual(match, before);
  assert.ok(shot.lane >= BOARD.radius && shot.lane <= BOARD.width - BOARD.radius);
  slide(match, shot.power, shot.lane, shot.angle);
  assert.ok(scoreEnd(match.pucks)[1] > 0);
  assert.equal(match.turn, 0);
});
test('save validation rejects impossible turns, off-board pucks, and mid-shot snapshots', () => {
  assert.ok(canRestore(newMatch()));
  assert.ok(!canRestore({ ...newMatch(), turn: 1 }));
  assert.ok(!canRestore({ ...newMatch(), totals: [15, 0] }));
  assert.ok(!canRestore({ ...newMatch(), taken: [1, 0], turn: 1, pucks: [puck(0, -1)] }));
  const match = newMatch();
  startShot(match, { lane: 50, angle: 0, power: 90 });
  assert.ok(!canRestore(match));
});
