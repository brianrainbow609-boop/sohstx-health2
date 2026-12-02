const directions = [[1,0],[-1,0],[0,1],[0,-1]];
const key = (x,z) => z * 32 + x;
const indexes = new WeakMap();
function index(floor) {
  if (!indexes.has(floor)) indexes.set(floor, new Set(floor.cells.map(({x,z}) => key(x,z))));
  return indexes.get(floor);
}
export function hasCell(floor, x, z) {
  return x >= 0 && x < 32 && z >= 0 && z < 32 && index(floor).has(key(x,z));
}

export function floorPlan(run) {
  let seed = ((run?.seed ?? 0) ^ Math.imul((run?.zone ?? 0) * 5 + (run?.step ?? 0) + 1, 0x9e3779b9)) >>> 0;
  seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0;
  function roll(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * n);
  }
  const cells = new Map();
  function room(left, top, right, bottom) {
    for (let z = top; z <= bottom; z++) for (let x = left; x <= right; x++) cells.set(key(x,z), {x,z});
  }
  const route = run?.mode === 'route';
  const junction = 5 + roll(5);
  const spawn = {x:route ? junction+.5 : 7.5,z:12.5,yaw:0};
  room(5,10,9,13);
  room(4,5,10,8);
  room(junction,8,junction,10);
  const wings = [2 + roll(2), 11 + roll(2)];
  const branches = [5 + roll(4), 5 + roll(4)];
  const options = route ? [...new Set(run.map[run.step])] : [];
  const doors = options.map((kind,i) => {
    const x = options.length === 1 ? 7 : wings[i % 2];
    const z = 2 + Math.floor(i / 2);
    room(x-1,2,x+1,4);
    room(x,4,x,branches[i % 2]);
    room(Math.min(7,x),branches[i % 2],Math.max(7,x),branches[i % 2]);
    return {kind,x,z};
  });
  if (!route) {
    room(6,7,8,10);
    room(4,4,10,7);
  }
  return {cells:[...cells.values()], spawn, doors};
}

export function findPath(floor, from, to) {
  const start = {x:Math.floor(from.x), z:Math.floor(from.z)};
  if (!hasCell(floor,start.x,start.z) || !hasCell(floor,to.x,to.z)) return null;
  const queue = [start];
  const visited = new Set([key(start.x,start.z)]);
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i];
    if (cell.x === to.x && cell.z === to.z) {
      const path = [];
      for (let at = cell; at; at = at.previous) path.unshift({x:at.x+.5,z:at.z+.5});
      return path;
    }
    for (const [dx,dz] of directions) {
      const x = cell.x + dx, z = cell.z + dz;
      if (hasCell(floor,x,z) && !visited.has(key(x,z))) {
        visited.add(key(x,z));
        queue.push({x,z,previous:cell});
      }
    }
  }
  return null;
}

export function walkable(floor, x, z) {
  const radius = .18;
  return [-radius,radius].every(dx => [-radius,radius].every(dz =>
    hasCell(floor,Math.floor(x+dx),Math.floor(z+dz))));
}

export function move(floor, pose, dx, dz) {
  let {x,z} = pose;
  const steps = Math.max(1,Math.ceil(Math.hypot(dx,dz)/.1));
  dx /= steps;
  dz /= steps;
  for (let i = 0; i < steps; i++) {
    if (walkable(floor,x+dx,z)) x += dx;
    if (walkable(floor,x,z+dz)) z += dz;
  }
  return {...pose,x,z};
}

export function restorePose(floor, run) {
  const pose = run?.delver3d;
  if (pose && [pose.x,pose.z,pose.yaw].every(Number.isFinite) && walkable(floor,pose.x,pose.z)) {
    return {x:pose.x,z:pose.z,yaw:pose.yaw};
  }
  return {...floor.spawn};
}

