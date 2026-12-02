import assert from 'node:assert/strict';
import {test} from 'node:test';
import {convert, solidMass, centerOfMass, supportReactions, slingTension, boomGeometry, bearingPressure, UNITS} from './math.mjs';

function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected)), actual + ' ≠ ' + expected);
}

const conversions = [
  ['mass', 'lb', 'kg', 0.45359237], ['force', 'kN', 'N', 1000],
  ['force', 'lbf', 'N', 4.4482216152605], ['force', 'lbf', 'kN', 0.0044482216152605],
  ['length', 'ft', 'm', 0.3048], ['pressure', 'kPa', 'Pa', 1000],
  ['pressure', 'psi', 'Pa', 6894.757293168], ['pressure', 'psi', 'kPa', 6.894757293168],
];
for (const [group, from, to, expected] of conversions) {
  test(group + ' conversion ' + from + ' ↔ ' + to, () => {
    near(convert(1, group, from, to), expected);
    near(convert(expected, group, to, from), 1);
    near(convert(-2, group, from, to), -2 * expected);
  });
}

test('identity, zero, reciprocal and signed bounds across all dimensions', () => {
  for (const [group, units] of Object.entries(UNITS)) {
    for (const from of Object.keys(units)) {
      assert.equal(convert(1e9, group, from, from), 1e9);
      near(convert(-1e9, group, from, from), -1e9);
      for (const to of Object.keys(units)) {
        assert.equal(convert(0, group, from, to), 0);
        near(convert(convert(6.25, group, from, to), group, to, from), 6.25);
      }
    }
  }
});

test('conversion rejects crossed dimensions, unknown and inherited keys, nonnumbers and overflow', () => {
  for (const input of [[1, 'mass', 'lb', 'lbf'], [1, 'volume', 'm', 'ft'], [1, '__proto__', 'm', 'ft'], [1, 'length', 'toString', 'ft']]) {
    assert.throws(() => convert(...input), RangeError);
  }
  for (const value of [NaN, Infinity, -Infinity, '1', null, undefined, 1e9 + 1, -1e9 - 1]) {
    assert.throws(() => convert(value, 'pressure', 'Pa', 'psi'), RangeError);
  }
});

test('box mass, cylinder mass and cubic scale', () => {
  assert.deepEqual(solidMass({shape:'box', a:2, b:3, c:4, density:5}), {volume:24, mass:120});
  const cylinder = solidMass({shape:'cylinder', a:2, b:3, density:7});
  near(cylinder.volume, 9.42477796076938);
  near(cylinder.mass, 65.97344572538566);
  assert.equal(solidMass({shape:'box', a:4, b:6, c:8, density:5}).mass, 960);
});

test('center of mass handles signed coordinates, coincident points and shifted origin', () => {
  const base = {massA:2, massB:6, positionA:-3, positionB:5};
  assert.deepEqual(centerOfMass(base), {totalMass:8, position:3});
  assert.equal(centerOfMass({...base, positionA:9, positionB:9}).position, 9);
  assert.equal(centerOfMass({...base, positionA:7, positionB:15}).position, 13);
  assert.equal(centerOfMass({massA:6, massB:2, positionA:5, positionB:-3}).position, 3);
});

test('support reactions satisfy force and moment balance including endpoints', () => {
  const known = supportReactions({force:30, span:6, offset:2});
  near(known.reactionA, 20);
  near(known.reactionB, 10);
  for (let offset = 0; offset <= 20; offset++) {
    const {reactionA, reactionB} = supportReactions({force:80, span:20, offset});
    near(reactionA + reactionB, 80);
    near(reactionB * 20, 80 * offset);
    const reflected = supportReactions({force:80, span:20, offset:20-offset});
    near(reactionA, reflected.reactionB);
  }
});

test('sling angle convention, boundary, monotonicity and proportionality', () => {
  for (const [angle, known] of [[0.1, 28647.904300956768], [30, 100], [45, 70.71067811865476], [60, 57.73502691896258], [90, 50]]) {
    near(slingTension({force:100, angle}).perLeg, known);
    near(slingTension({force:200, angle}).perLeg, known * 2);
  }
  let previous = Infinity;
  for (let angle = 1; angle <= 90; angle++) {
    const {perLeg} = slingTension({force:100, angle});
    assert.ok(perLeg < previous);
    previous = perLeg;
  }
});

test('boom projections honor angle convention and reconstruct length', () => {
  assert.deepEqual(boomGeometry({length:20, angle:0}), {horizontal:20, vertical:0});
  assert.deepEqual(boomGeometry({length:20, angle:90}), {horizontal:0, vertical:20});
  const {horizontal, vertical} = boomGeometry({length:20, angle:30});
  near(horizontal, 17.32050807568877);
  near(vertical, 10);
  for (let angle = 0; angle <= 90; angle++) {
    const point = boomGeometry({length:20, angle});
    near(Math.hypot(point.horizontal, point.vertical), 20);
  }
});

test('pressure is kPa and agrees across SI and US customary conversion paths', () => {
  assert.deepEqual(bearingPressure({force:120, area:3}), {pressure:40});
  const pressure = bearingPressure({force:convert(144, 'force', 'lbf', 'kN'), area:convert(1, 'length', 'ft', 'm') ** 2}).pressure;
  near(convert(pressure, 'pressure', 'kPa', 'psi'), 1);
  assert.equal(bearingPressure({force:1e9, area:1e-9}).pressure, 1e18);
  assert.equal(bearingPressure({force:1e-9, area:1e9}).pressure, 1e-18);
});

const inputs = [
  [solidMass, {shape:'box', a:1, b:2, c:3, density:4}, ['a','b','c','density']],
  [centerOfMass, {massA:1,massB:2,positionA:0,positionB:1}, ['massA','massB']],
  [supportReactions, {force:1,span:2,offset:0}, ['force','span']],
  [slingTension, {force:1,angle:30}, ['force']],
  [boomGeometry, {length:1,angle:30}, ['length']],
  [bearingPressure, {force:1,area:2}, ['force','area']],
];
for (const [model, input, keys] of inputs) {
  test(model.name + ' rejects invalid values for every positive input', () => {
    for (const key of keys) {
      for (const value of [0, -1, 1e-10, 1e9 + 1, NaN, Infinity, -Infinity, undefined, null, '1']) {
        assert.throws(() => model({...input, [key]:value}), RangeError);
      }
      for (const value of [1e-9, 1e9]) assert.doesNotThrow(() => model({...input, [key]:value}));
    }
  });
}

test('reject invalid shapes, axes, offsets and angle domains', () => {
  assert.throws(() => solidMass({shape:'cone', a:1, b:2,density:3}), RangeError);
  for (const value of [undefined, null, NaN, Infinity, -Infinity, '0', -1e9-1, 1e9+1]) {
    for (const key of ['positionA', 'positionB']) {
      assert.throws(() => centerOfMass({massA:1,massB:2,positionA:0,positionB:0,[key]:value}), RangeError);
    }
  }
  for (const value of [undefined, null, NaN, Infinity, -Infinity, '1', -1, 6.01]) {
    assert.throws(() => supportReactions({force:30, span:6, offset:value}), RangeError);
  }
  for (const angle of [undefined, null, NaN, Infinity, -Infinity, '45', -1, 90.01, 180]) {
    assert.throws(() => slingTension({force:1,angle}), RangeError);
    assert.throws(() => boomGeometry({length:1,angle}), RangeError);
  }
  for (const angle of [0, 0.099]) assert.throws(() => slingTension({force:1,angle}), RangeError);
});
