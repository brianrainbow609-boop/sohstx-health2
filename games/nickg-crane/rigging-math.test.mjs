import test from 'node:test';
import assert from 'node:assert/strict';
import { convert, fromVolume, sling, centerOfGravity, reactions, reach, pressure } from './rigging-math.mjs';

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected)), `${actual} != ${expected}`);
}

test('converts mass, length and angle using exact defining factors', () => {
  assert.equal(convert(1, 'lb', 'kg'), 0.45359237);
  assert.equal(convert(1, 'ft', 'm'), 0.3048);
  near(convert(Math.PI, 'rad', 'deg'), 180);
  near(convert(100, 'kg', 'lb'), 220.4622621848776);
  near(convert(1, 'm', 'ft'), 3.280839895013123);
  near(convert(90, 'deg', 'rad'), Math.PI / 2);
  assert.throws(() => convert(1, 'lb', 'm'), RangeError);
  assert.throws(() => convert(1, 'constructor', 'constructor'), RangeError);
});

test('uses supplied density and standard gravity', () => {
  const result = fromVolume(2, 7850);
  assert.equal(result.mass, 15700);
  near(result.weight, 153964.405);
  assert.deepEqual(fromVolume(0, 1), { mass: 0, weight: 0 });
});

test('symmetric sling angle is measured above the horizontal', () => {
  near(sling(10000, convert(30, 'deg', 'rad')), 10000);
  near(sling(10000, Math.PI / 2), 5000);
  near(sling(10000, Math.PI / 4), 7071.067811865475);
  assert.ok(sling(10000, 1e-9) > 1e12);
  for (const angle of [0, -1, Math.PI, Infinity, NaN]) {
    assert.throws(() => sling(10000, angle), RangeError);
  }
});

test('CG is a three-axis weighted average with a shared origin', () => {
  const expected = [1, 4, 1];
  centerOfGravity([[2, -2, 1, 4], [6, 2, 5, 0], [0, 999, 0, 0]])
    .forEach((value, axis) => near(value, expected[axis]));
  assert.deepEqual(centerOfGravity([[1, -3, 2, 7]]), [-3, 2, 7]);
  assert.deepEqual(centerOfGravity([[1e308, 9, 2, 7], [1e308, 9, 2, 7]]), [9, 2, 7]);
  for (const rows of [[], [[0, 1, 2, 3]], [[1, 1, 2]], [[-1, 1, 2, 3]]]) {
    assert.throws(() => centerOfGravity(rows), RangeError);
  }
});

test('simply supported beam balances force and moment including end loads', () => {
  assert.deepEqual(reactions(10, [[1000, 2], [2000, 7]]), [1400, 1600]);
  assert.deepEqual(reactions(10, [[6, 0], [9, 10]]), [6, 9]);
  assert.deepEqual(reactions(10, [[0, 0]]), [0, 0]);
  assert.throws(() => reactions(10, [[1, 11]]), RangeError);
  assert.throws(() => reactions(0, [[1, 0]]), RangeError);
});

test('boom radius and tip height use a specified pivot and horizontal angle', () => {
  const result = reach(10, convert(30, 'deg', 'rad'), 2, 1);
  near(result.radius, 9.660254037844387);
  near(result.height, 7);
  assert.deepEqual(reach(10, Math.PI / 2, 2), { radius: 0, height: 12 });
  assert.deepEqual(reach(10, 0, 2), { radius: 10, height: 2 });
  assert.throws(() => reach(10, -1, 2), RangeError);
});

test('ground pressure is average normal force per contact area', () => {
  assert.equal(pressure(25000, 0.5), 50000);
  assert.equal(pressure(0, 1), 0);
  assert.throws(() => pressure(1, 0), RangeError);
});

test('rejects invalid quantities and unrepresentable results', () => {
  for (const invalid of [-1, '1', NaN, Infinity, undefined]) {
    assert.throws(() => fromVolume(invalid, 1), RangeError);
    assert.throws(() => sling(invalid, 1), RangeError);
    assert.throws(() => pressure(invalid, 1), RangeError);
  }
  assert.throws(() => fromVolume(1, 0), RangeError);
  assert.throws(() => fromVolume(1e308, 2), RangeError);
  assert.throws(() => pressure(1e308, 1e-308), RangeError);
  assert.throws(() => pressure(Number.MIN_VALUE, 10), RangeError);
  assert.throws(() => convert(Number.MIN_VALUE, 'deg', 'rad'), RangeError);
});
