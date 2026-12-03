export const STANDARD_GRAVITY = 9.80665;
const vertical = Math.PI / 2;
const units = new Map([
  ['kg', ['mass', 1]], ['lb', ['mass', 0.45359237]],
  ['m', ['length', 1]], ['ft', ['length', 0.3048]],
  ['rad', ['angle', 1]], ['deg', ['angle', Math.PI / 180]]
]);

function quantity(value, label, min = -Infinity, max = Infinity) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(label + ' is outside its valid range.');
  }
  return value;
}

function positive(value, label) {
  return quantity(value, label, Number.MIN_VALUE);
}

function result(value, nonzero = false) {
  if (!Number.isFinite(value) || (nonzero && value === 0)) {
    throw new RangeError('The result is outside the representable numeric range.');
  }
  return value;
}

export function convert(value, from, to) {
  quantity(value, 'Value');
  const source = units.get(from);
  const target = units.get(to);
  if (!source || !target || source[0] !== target[0]) {
    throw new RangeError('Choose compatible units of the same dimension.');
  }
  return result(value * (source[1] / target[1]), value !== 0);
}

export function fromVolume(volume, density) {
  quantity(volume, 'Volume', 0);
  positive(density, 'Density');
  const mass = result(volume * density, volume > 0);
  return { mass, weight: result(mass * STANDARD_GRAVITY) };
}

// angle is in radians above horizontal and weight is a force in newtons.
export function sling(weight, angle) {
  quantity(weight, 'Weight force', 0);
  quantity(angle, 'Angle above horizontal', Number.MIN_VALUE, vertical);
  return result(weight / (2 * Math.sin(angle)), weight > 0);
}

function validateRows(rows, width) {
  if (!Array.isArray(rows) || rows.length === 0) throw new RangeError('Enter at least one row.');
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== width) {
      throw new RangeError('Each row needs exactly ' + width + ' values.');
    }
  }
}

export function centerOfGravity(rows) {
  validateRows(rows, 4);
  let largestMass = 0;
  for (const [mass, x, y, z] of rows) {
    largestMass = Math.max(largestMass, quantity(mass, 'Mass', 0));
    quantity(x, 'X coordinate');
    quantity(y, 'Y coordinate');
    quantity(z, 'Z coordinate');
  }
  positive(largestMass, 'Total mass');
  const weights = rows.map(([mass]) => mass / largestMass);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return [1, 2, 3].map(axis => {
    let scale = 0;
    for (const row of rows) if (row[0] > 0) scale = Math.max(scale, Math.abs(row[axis]));
    if (scale === 0) return 0;
    const normalized = rows.reduce((sum, row, index) =>
      row[0] > 0 ? sum + weights[index] * (row[axis] / scale) : sum, 0) / total;
    return Math.max(-1, Math.min(1, normalized)) * scale;
  });
}

export function reactions(span, rows) {
  positive(span, 'Span');
  validateRows(rows, 2);
  let left = 0;
  let right = 0;
  for (const [force, position] of rows) {
    quantity(force, 'Downward force', 0);
    quantity(position, 'Load position', 0, span);
    left += force * ((span - position) / span);
    right += force * (position / span);
  }
  return [result(left), result(right)];
}

export function reach(length, angle, pivotHeight, pivotOffset = 0) {
  positive(length, 'Boom length');
  quantity(angle, 'Angle above horizontal', 0, vertical);
  quantity(pivotHeight, 'Pivot height', 0);
  quantity(pivotOffset, 'Pivot offset', 0);
  const horizontal = angle === vertical ? 0 : length * Math.cos(angle);
  return {
    radius: result(pivotOffset + horizontal),
    height: result(pivotHeight + length * Math.sin(angle))
  };
}

export function pressure(force, area) {
  quantity(force, 'Normal force', 0);
  positive(area, 'Contact area');
  return result(force / area, force > 0);
}
