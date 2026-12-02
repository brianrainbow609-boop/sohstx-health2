export const VERSION = '1.0.0';
export const UNITS = Object.freeze({
  mass: Object.freeze({kg: 1, lb: 0.45359237}),
  force: Object.freeze({N: 1, kN: 1000, lbf: 4.4482216152605}),
  length: Object.freeze({m: 1, ft: 0.3048}),
  pressure: Object.freeze({Pa: 1, kPa: 1000, psi: 6894.757293168}),
});

function number(value, name, min, max) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} must be between ${min} and ${max}.`);
  }
  return value;
}

const positive = (value, name) => number(value, name, 1e-9, 1e9);
const trig = angle => angle * Math.PI / 180;

export function convert(value, group, from, to) {
  const units = Object.hasOwn(UNITS, group) ? UNITS[group] : {};
  if (!Object.hasOwn(units, from) || !Object.hasOwn(units, to)) throw new RangeError('Select units of the same dimension.');
  return number(value, 'Quantity', -1e9, 1e9) * (units[from] / units[to]);
}

export function solidMass({shape, a, b, c, density}) {
  const first = positive(a, 'Length or diameter (m)');
  const second = positive(b, 'Width or cylinder length (m)');
  const volume = shape === 'box' ? first * second * positive(c, 'Height (m)')
    : shape === 'cylinder' ? Math.PI * (first / 2) ** 2 * second : null;
  if (volume === null) throw new RangeError('Select a supported shape.');
  return {volume, mass: volume * positive(density, 'Density (kg/m³)')};
}

export function centerOfMass({massA, massB, positionA, positionB}) {
  const totalMass = positive(massA, 'Mass A (kg)') + positive(massB, 'Mass B (kg)');
  const a = number(positionA, 'Position A (m)', -1e9, 1e9);
  const b = number(positionB, 'Position B (m)', -1e9, 1e9);
  return {totalMass, position: (massA * a + massB * b) / totalMass};
}

export function supportReactions({force, span, offset}) {
  const load = positive(force, 'Vertical load (kN)');
  const length = positive(span, 'Support span (m)');
  const fraction = number(offset, 'Offset from support A (m)', 0, length) / length;
  return {reactionA: load * (1 - fraction), reactionB: load * fraction};
}

export function slingTension({force, angle}) {
  const load = positive(force, 'Vertical load (kN)');
  const radians = trig(number(angle, 'Angle above horizontal (degrees)', 0.1, 90));
  return {perLeg: load / (2 * Math.sin(radians))};
}

export function boomGeometry({length, angle}) {
  const boom = positive(length, 'Boom length (m)');
  const radians = trig(number(angle, 'Angle above horizontal (degrees)', 0, 90));
  return {horizontal: angle === 90 ? 0 : boom * Math.cos(radians), vertical: boom * Math.sin(radians)};
}

export function bearingPressure({force, area}) {
  return {pressure: positive(force, 'Entered reaction (kN)') / positive(area, 'Entered area (m²)')};
}
