export const SEED = 739041;
const STEP = 1 / 60;
const LIMIT = 6000;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function random(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function generateSpace(seed) {
  const roll = random(seed);
  return [
    { id: 'home', name: 'Lantern Station', x: 0, y: 0, price: 12 },
    ...['Kepler', 'Vesper', 'Thule', 'Mirage', 'Cinder'].flatMap((name, index) => {
      const angle = (index + roll() * 0.35) * Math.PI * 2 / 5;
      const radius = 1500 + roll() * 2050;
      const x = Math.round(radius * Math.cos(angle));
      const y = Math.round(radius * Math.sin(angle));
      return [
        { id: 'planet-' + index, name, x, y, radius: 90 + roll() * 65, hue: Math.floor(roll() * 360) },
        { id: 'port-' + index, name: name + ' Exchange', x: x + 330, y: y - 140, price: 7 + Math.floor(roll() * 19) }
      ];
    })
  ];
}

export function newFlight(seed = SEED) {
  return {
    seed, x: 0, y: 0, vx: 0, vy: 0, heading: -Math.PI / 2,
    hull: 100, fuel: 100, credits: 100, cargo: 0, engine: 0,
    docked: 'home', target: null, auto: false, rate: 1,
    threat: null, encounters: 0, flightTime: 0, shotTime: 0
  };
}

export function validFlight(data) {
  if (!data || typeof data !== 'object') return false;
  const bounded = (key, min, max) => Number.isFinite(data[key]) && data[key] >= min && data[key] <= max;
  const integer = (key, min, max) => Number.isInteger(data[key]) && bounded(key, min, max);
  if (!integer('seed', 0, 4294967295) || !bounded('x', -LIMIT, LIMIT) || !bounded('y', -LIMIT, LIMIT) ||
      !bounded('vx', -240, 240) || !bounded('vy', -240, 240) || !bounded('heading', -Math.PI, Math.PI) ||
      !bounded('fuel', 0, 100) || !bounded('hull', 0, 100) || !integer('credits', 0, Number.MAX_SAFE_INTEGER) ||
      !integer('cargo', 0, 8) || !integer('engine', 0, 3) || !integer('encounters', 0, Number.MAX_SAFE_INTEGER) ||
      !bounded('flightTime', 0, 30) || !bounded('shotTime', 0, 1)) return false;
  const space = generateSpace(data.seed);
  const port = space.find(body => body.price && body.id === data.docked);
  const threat = data.threat;
  return (data.docked === null || Boolean(port && distance(port, data) < 1 && !data.vx && !data.vy && !threat)) &&
    (data.target === null || space.some(body => body.id === data.target)) &&
    typeof data.auto === 'boolean' && (!data.auto || Boolean(data.target && !data.docked && !threat)) &&
    [1, 4, 10].includes(data.rate) && (data.rate === 1 || data.auto) &&
    (threat === null || (Number.isFinite(threat.x) && Number.isFinite(threat.y) &&
      Math.abs(threat.x) <= LIMIT + 300 && Math.abs(threat.y) <= LIMIT + 300 &&
      Number.isInteger(threat.hp) && threat.hp >= 1 && threat.hp <= 3));
}

export function disengage(ship) {
  ship.auto = false;
  ship.rate = 1;
}

export function dock(ship, space) {
  if (ship.docked) {
    ship.docked = null;
    return 'Launched';
  }
  if (ship.threat || Math.hypot(ship.vx, ship.vy) > 24) return 'Clear hostiles and slow below 24 to dock';
  const port = space.find(body => body.price && distance(body, ship) < 64);
  if (!port) return 'Move within 64 units of a station to dock';
  Object.assign(ship, { docked: port.id, x: port.x, y: port.y, vx: 0, vy: 0 });
  disengage(ship);
  return 'Docked at ' + port.name;
}

export function market(ship, space, action) {
  const port = space.find(body => body.price && ship.docked === body.id);
  if (!port) return 'Dock at a station first';
  if (action === 'sell' && ship.cargo) {
    ship.cargo--;
    ship.credits += port.price;
    return 'Sold one unit of ore';
  }
  if (action === 'buy' && ship.cargo < 8 && ship.credits >= port.price) {
    ship.cargo++;
    ship.credits -= port.price;
    return 'Bought one unit of ore';
  }
  if (action === 'fuel' && ship.fuel < 100) {
    const cost = Math.ceil((100 - ship.fuel) / 5);
    if (ship.credits < cost) return 'Insufficient credits';
    ship.credits -= cost;
    ship.fuel = 100;
    return 'Fuel tanks full';
  }
  if (action === 'repair' && ship.hull < 100 && ship.credits >= 20) {
    ship.credits -= 20;
    ship.hull = 100;
    return 'Hull repaired';
  }
  if (action === 'upgrade' && ship.engine < 3 && ship.credits >= upgradeCost(ship)) {
    ship.credits -= upgradeCost(ship);
    ship.engine++;
    return 'Thrusters upgraded';
  }
  return 'Transaction unavailable';
}

export const upgradeCost = ship => 70 * (ship.engine + 1);

function tick(ship, space, input) {
  if (ship.docked || !ship.hull) return;
  const thrust = 85 + ship.engine * 20;
  let { x = 0, y = 0 } = input;
  let message;
  if (x || y || input.brake || input.fire) disengage(ship);
  const target = ship.auto && space.find(body => body.id === ship.target);
  if (target) {
    let dx = target.x - ship.x;
    let dy = target.y - ship.y;
    const range = Math.hypot(dx, dy);
    const remaining = range - (target.radius ? target.radius + 50 : 15);
    if (remaining < 8 && Math.hypot(ship.vx, ship.vy) < 16) {
      disengage(ship);
      return target.price ? dock(ship, space) : 'Arrived at ' + target.name;
    }
    for (const planet of space) {
      if (!planet.radius || planet === target) continue;
      const rx = planet.x - ship.x;
      const ry = planet.y - ship.y;
      const projection = (rx * dx + ry * dy) / Math.max(1, range);
      const offset = (dx * ry - dy * rx) / Math.max(1, range);
      if (projection <= 0 || projection >= Math.min(range, planet.radius + 290) ||
          Math.abs(offset) >= planet.radius + 90) continue;
      const side = offset >= 0 ? 1 : -1;
      [dx, dy] = [dx + dy * side * 1.5, dy - dx * side * 1.5];
      break;
    }
    const bearing = Math.max(1, Math.hypot(dx, dy));
    const speed = Math.min(160, Math.sqrt(Math.max(0, remaining) * thrust));
    x = ((dx / bearing) * speed - ship.vx) * 2 / thrust;
    y = ((dy / bearing) * speed - ship.vy) * 2 / thrust;
  }
  if (input.brake) {
    x = -ship.vx * 4 / thrust;
    y = -ship.vy * 4 / thrust;
  }
  const effort = Math.hypot(x, y);
  if (effort && ship.fuel > 0) {
    ship.vx += x / Math.max(1, effort) * thrust * STEP;
    ship.vy += y / Math.max(1, effort) * thrust * STEP;
    if (!input.brake) ship.heading = Math.atan2(y, x);
    ship.fuel = Math.max(0, ship.fuel - Math.min(1, effort) * 0.38 * STEP);
  }
  if (!ship.fuel && ship.auto) {
    disengage(ship);
    message = 'Fuel exhausted · use emergency tow';
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 240) {
    ship.vx *= 240 / speed;
    ship.vy *= 240 / speed;
  }
  ship.x += ship.vx * STEP;
  ship.y += ship.vy * STEP;
  for (const axis of ['x', 'y']) {
    if (Math.abs(ship[axis]) <= LIMIT) continue;
    ship[axis] = Math.sign(ship[axis]) * LIMIT;
    ship['v' + axis] = 0;
  }
  for (const planet of space) {
    if (!planet.radius) continue;
    const range = distance(planet, ship);
    if (range >= planet.radius + 12) continue;
    const angle = Math.atan2(ship.y - planet.y, ship.x - planet.x);
    ship.x = planet.x + Math.cos(angle) * (planet.radius + 13);
    ship.y = planet.y + Math.sin(angle) * (planet.radius + 13);
    ship.vx = 0;
    ship.vy = 0;
    ship.hull = Math.max(0, ship.hull - 12);
    disengage(ship);
    message = 'Planet impact';
  }

  ship.shotTime = Math.max(0, ship.shotTime - STEP);
  if (ship.threat) {
    const foe = ship.threat;
    const range = distance(foe, ship);
    if (range > 480) {
      ship.threat = null;
      return 'Escaped the raider';
    }
    if (range > 65) {
      foe.x += (ship.x - foe.x) / range * 92 * STEP;
      foe.y += (ship.y - foe.y) / range * 92 * STEP;
    }
    if (range < 110) ship.hull = Math.max(0, ship.hull - 8 * STEP);
  } else if (distance(ship, space[0]) > 240 && speed > 20) {
    ship.flightTime += STEP;
    if (ship.flightTime >= 8 + random(ship.seed + ship.encounters)() * 7) {
      ship.flightTime = 0;
      ship.encounters++;
      const angle = random(ship.seed ^ (ship.encounters * 7919))() * Math.PI * 2;
      ship.threat = { x: ship.x + Math.cos(angle) * 245, y: ship.y + Math.sin(angle) * 245, hp: 3 };
      disengage(ship);
      return 'Raider contact · autopilot and acceleration disengaged';
    }
  }
  if (input.fire && !ship.shotTime && ship.hull) {
    ship.shotTime = 0.35;
    const foe = ship.threat;
    if (foe && distance(foe, ship) < 290 && --foe.hp === 0) {
      ship.threat = null;
      ship.credits += 45;
      return 'Raider defeated · 45 credits recovered';
    }
  }
  return message;
}

export function advance(ship, space, input) {
  const rate = ship.rate;
  for (let step = 0; step < rate; step++) {
    const message = tick(ship, space, input);
    if (message || ship.rate !== rate || !ship.hull) return message;
  }
}
