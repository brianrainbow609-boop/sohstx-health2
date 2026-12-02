import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jobs, rigs, PIVOT, capacity, createLift, estimate, latch, swing, telemetry, tick } from './model.mjs';
import { SAVE_KEY, persist, readProgress, unlocked } from './save.mjs';
import { frames } from './sprite.mjs';

function run(state, steps, input) {
  for (let step = 0; step < steps; step++) tick(state, typeof input === 'function' ? input(state) : input);
}
const limit = value => Math.max(-1, Math.min(1, value));
const settle = (state, x, y) => {
  const radius = Math.hypot(x - PIVOT.x, y - PIVOT.y);
  const angle = Math.atan2(y - PIVOT.y, x - PIVOT.x);
  const slow = state.index === 3;
  run(state, slow ? 950 : 340, current => ({
    trolley: limit((radius - current.radius) / 25),
    slew: limit((angle - current.angle) * 2.3),
    creep: slow
  }));
};

test('weighted center, radius, outrigger, boom and rig all affect planning', () => {
  assert.deepEqual(estimate(jobs[1]), { mass: 8, center: 5 });
  const lift = createLift(2, 1, 1, true);
  const initial = capacity(lift);
  lift.radius += 20;
  assert.ok(capacity(lift) < initial);
  lift.outriggers = false;
  const stowed = capacity(lift);
  lift.outriggers = true;
  assert.ok(capacity(lift) > stowed);
  const low = capacity(lift);
  lift.boom = 'high';
  assert.ok(capacity(lift) < low);
  lift.rig = 2;
  assert.ok(capacity(lift) > low);
});

test('pickup rejects a high hook, a poor balance point and an under-rated setup', () => {
  const high = createLift(0, 0, 1, true);
  assert.equal(latch(high), false);
  const unbalanced = createLift(1, 1, 0, true);
  run(unbalanced, 40, { hoist: -1 });
  assert.equal(latch(unbalanced), false);
  assert.match(unbalanced.message, /balance/);
  const weak = createLift(3, 0, 2, false);
  run(weak, 40, { hoist: -1 });
  assert.equal(latch(weak), false);
  assert.match(weak.message, /interlock/);
});

test('fixed-step wind and swing are reproducible, and the damper changes the trajectory', () => {
  const simulate = damper => {
    const state = createLift(2, 1, 1, true, 'high', damper);
    run(state, 40, { hoist: -1 });
    assert.equal(latch(state), true);
    run(state, 92, { hoist: 1 });
    run(state, 47, { slew: -1, trolley: -0.2 });
    run(state, 45, {});
    assert.ok(swing(state) > 0);
    assert.notEqual(telemetry(state).wind, 0);
    return state;
  };
  const normal = simulate(false);
  assert.deepEqual(normal, simulate(false));
  assert.notEqual(normal.x, simulate(true).x);
});

test('capacity overload and barrier contact add damage and terminate a lift at 100%', () => {
  const state = createLift(2, 1, 1, true, 'high');
  run(state, 40, { hoist: -1 });
  assert.equal(latch(state), true);
  state.height = 38;
  state.radius = rigs[state.rig].reach;
  run(state, 15, {});
  assert.ok(state.damage > 0);
  assert.match(state.warning, /Capacity/);

  const barrier = createLift(0, 0, 1, true);
  run(barrier, 40, { hoist: -1 });
  assert.equal(latch(barrier), true);
  settle(barrier, jobs[0].obstacle[0], jobs[0].obstacle[1]);
  run(barrier, 250, {});
  assert.deepEqual(barrier.result, { failed: true, score: 0 });
});

test('placement rejects offset, altitude, velocity and swing', () => {
  const state = createLift(0, 0, 1, true);
  run(state, 40, { hoist: -1 });
  assert.equal(latch(state), true);
  assert.equal(latch(state), false);
  assert.match(state.message, /Center/);
  settle(state, ...jobs[0].pad);
  state.height = 5;
  assert.equal(latch(state), false);
  assert.match(state.message, /Lower/);
  state.height = 0;
  state.vx = 6;
  assert.equal(latch(state), false);
  state.vx = 0;
  state.x += 5.5;
  assert.equal(latch(state), false);
  assert.match(state.message, /settle/);
});

test('all four jobs can be delivered with the rigs unlocked at that stage', () => {
  jobs.forEach((job, index) => {
    const hook = index === 1 || index === 3 ? 2 : 1;
    const state = createLift(index, Math.min(index, 2), hook, true, index > 1 ? 'high' : 'low');
    run(state, 50, { hoist: -1 });
    assert.equal(latch(state), true, job.name);
    run(state, 160, { hoist: 1 });
    const lead = job.wind * 2;
    const preferredX = job.pad[0] + [-10, 0, 10][hook];
    settle(state, preferredX - lead, job.pad[1]);
    assert.ok(state.damage < (index === 3 ? 8 : 1), job.name + ' damage ' + state.damage);
    run(state, 168, { hoist: -1 });
    run(state, 100, {});
    assert.equal(latch(state), true, job.name + ' ' + state.message + ' ' + JSON.stringify(telemetry(state)));
    const result = state.result;
    assert.equal(result.failed, false);
    assert.ok(result.score > 65 && result.score <= 100);
    assert.equal(result.score, result.precision + result.time + result.condition + result.efficiency);
  });
});

test('progress migrates v1, validates v2 and recovers from hostile or unavailable storage', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) };
  const key = 'sohstx-game-' + SAVE_KEY;
  function seed(version, saved) {
    data.set(key, JSON.stringify({ name: 'NickG Crane Operator', version, data: saved }));
  }
  seed(1, { best: [88, 76, -1, 94], damper: true, muted: 'true' });
  const migrated = readProgress(storage);
  assert.deepEqual(migrated, { scores: { 0: 88, 1: 76 }, damper: true, muted: false });
  assert.equal(unlocked(migrated), 2);
  assert.equal(persist(storage, migrated), true);
  assert.equal(key, 'sohstx-game-nickg-crane');
  assert.equal(JSON.parse(data.get(key)).version, 2);
  assert.equal(JSON.parse(data.get(key)).name, "NickG's Crane and Rigging");
  assert.deepEqual(readProgress(storage), migrated);
  seed(2, { scores: { 0: 88, 1: 76 }, damper: true });
  assert.deepEqual(readProgress(storage), migrated);
  seed(2, { scores: { 0: '<img onerror=alert(1)>', 1: 90 }, damper: true });
  assert.deepEqual(readProgress(storage), { scores: {}, damper: false, muted: false });
  data.set(key, '{');
  assert.deepEqual(readProgress(storage), readProgress(null));
  assert.equal(persist(null, migrated), false);
});

test('procedural atlas matches the catalog grid and preserves source attribution', () => {
  const metadata = JSON.parse(readFileSync(new URL('./sprite.json', import.meta.url)));
  const index = JSON.parse(readFileSync(new URL('../../development/sprite-index.json', import.meta.url)));
  const record = index.procedural.find(character => character.name === 'NickG');
  const catalog = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url)));
  const game = catalog.find(entry => entry.dir === 'games/nickg-crane');
  assert.equal(game.title, "NickG's Crane and Rigging");
  assert.equal(metadata.project, game.title);
  assert.equal(record.projectTitle, game.title);
  assert.equal(metadata.source.originalSheetStatus, record.sourceSheetStatus);
  assert.equal(metadata.source.originalSheetFile, null);
  assert.match(metadata.source.referencePhoto, /User-provided/);
  assert.match(metadata.source.referenceSheet, /User-generated/);
  const { atlas, frameWidth, frameHeight, columns, rows } = metadata.asset;
  assert.deepEqual(rows, Object.keys(frames));
  assert.ok(rows.every(action => frames[action] === columns));
  const png = readFileSync(new URL(atlas, import.meta.url));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[25]], [frameWidth * columns, frameHeight * rows.length, 6]);
});
