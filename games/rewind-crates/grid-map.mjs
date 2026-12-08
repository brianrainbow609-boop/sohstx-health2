export function createGridMap(rows) {
  if (!Array.isArray(rows) || rows.length < 3 || typeof rows[0] !== 'string') {
    throw new TypeError('Expected at least three map rows');
  }

  const width = rows[0].length;
  let spawn;
  const cells = rows.map((row, y) => {
    if (typeof row !== 'string' || row.length !== width || width < 3 || !/^[.#S]+$/.test(row)) {
      throw new TypeError('Map must be rectangular and use only ., # and S');
    }
    if (row[0] !== '#' || row.at(-1) !== '#' ||
        ((y === 0 || y === rows.length - 1) && /[^#]/.test(row))) {
      throw new TypeError('Map requires a solid perimeter');
    }
    const x = row.indexOf('S');
    if (x >= 0) {
      if (spawn || x !== row.lastIndexOf('S')) throw new TypeError('Map requires exactly one spawn');
      spawn = Object.freeze({ x: x + 0.5, y: y + 0.5 });
    }
    return row.replace('S', '.');
  });
  if (!spawn) throw new TypeError('Map requires exactly one spawn');
  return Object.freeze({ cells: Object.freeze(cells), width, height: cells.length, spawn });
}

// Traverse grid boundaries in distance order. The parameter is camera depth
// when the direction is the forward vector plus a camera-plane offset.
export function castGridRay(map, origin, direction) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  const { x: dx, y: dy } = direction;
  if (![origin.x, origin.y, dx, dy].every(Number.isFinite) ||
      (dx === 0 && dy === 0) || map.cells[y]?.[x] !== '.') {
    throw new RangeError('Ray requires a walkable origin and a finite nonzero direction');
  }

  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const deltaX = dx ? 1 / Math.abs(dx) : Infinity;
  const deltaY = dy ? 1 / Math.abs(dy) : Infinity;
  let nextX = dx ? (dx > 0 ? x + 1 - origin.x : origin.x - x) / Math.abs(dx) : Infinity;
  let nextY = dy ? (dy > 0 ? y + 1 - origin.y : origin.y - y) / Math.abs(dy) : Infinity;

  while (true) {
    const side = stepX && (!stepY || nextX <= nextY) ? 'x' : 'y';
    const depth = side === 'x' ? nextX : nextY;
    if (side === 'x') {
      x += stepX;
      nextX += deltaX;
    } else {
      y += stepY;
      nextY += deltaY;
    }
    if (map.cells[y]?.[x] !== '.') return { x, y, depth, side };
  }
}
