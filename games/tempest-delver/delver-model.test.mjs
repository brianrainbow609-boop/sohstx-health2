import { test } from 'node:test';
import assert from 'node:assert/strict';
import { floorPlan, findPath, move, restorePose, walkable } from './delver-model.mjs';

test('all seeded chambers are deterministic and every walkable tile is connected', () => {
  for (let seed = 0; seed < 12; seed++) for (let zone = 0; zone < 3; zone++) for (let step = 0; step < 5; step++) {
    const run = { seed, zone, step, mode: 'route', map: Array.from({length: 5}, (_, i) => i === 4 ? ['boss'] : ['cache','fight','fight']) };
    const floor = floorPlan(run);
    assert.deepEqual(floor, floorPlan(run));
    assert.deepEqual(floor.doors.map(d => d.kind), step === 4 ? ['boss'] : ['cache','fight']);
    for (const cell of floor.cells) assert.ok(findPath(floor, floor.spawn, cell));
  }
  assert.notDeepEqual(floorPlan({seed: 1}).cells, floorPlan({seed: 2}).cells);
});

test('solid boundaries stop movement, including large steps and diagonal corners', () => {
  const floor = { cells: [{x:2,z:2},{x:3,z:2}], spawn: {x:2.5,z:2.5,yaw:0} };
  const end = move(floor, floor.spawn, 5, -5);
  assert.ok(walkable(floor, end.x, end.z));
  assert.ok(end.x > 3.5 && end.x < 4);
  assert.ok(end.z > 2);
  assert.equal(findPath(floor, end, {x:4,z:2}), null);
});

test('valid 3D poses resume and legacy or invalid coordinates use the spawn', () => {
  const floor = floorPlan(null);
  const pose = {...floor.spawn, yaw: 1};
  assert.deepEqual(restorePose(floor, {delver3d: pose}), pose);
  for (const run of [{tile:{x:7,y:7}}, {delver3d:{x:-2,z:4,yaw:0}}, {delver3d:{...pose,yaw:Infinity}}]) {
    assert.deepEqual(restorePose(floor, run), floor.spawn);
  }
});
