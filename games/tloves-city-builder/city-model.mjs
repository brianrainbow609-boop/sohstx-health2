export const SIZE = 128;
export const CENTER = 64 * SIZE + 64;
export const SAVE_KEY = 'tloves-city-v2';
export const TERRAIN = ['Water', 'Grass', 'Forest', 'Hill'];

export const TOOLS = {
  inspect: { label: 'Inspect', cost: 0 },
  road: { label: 'Road', cost: 12 },
  home: { label: 'Residential', cost: 24 },
  shop: { label: 'Commercial', cost: 32 },
  factory: { label: 'Industrial', cost: 38 },
  power: { label: 'Power plant', cost: 170, capacity: 160 },
  water: { label: 'Water tower', cost: 130, capacity: 160 },
  park: { label: 'Park', cost: 70 },
  clinic: { label: 'Clinic', cost: 125, tier: 1 },
  avenue: { label: 'Avenue', cost: 30, tier: 2 },
  clear: { label: 'Bulldoze', cost: 5 },
};

export const MILESTONES = [
  { population: 24, reward: 200, label: 'Village', unlock: 'Clinic' },
  { population: 64, reward: 350, label: 'Town', unlock: 'Avenue' },
  { population: 128, reward: 500, label: 'City', unlock: '' },
];

function noise(seed, x, y) {
  let h = Math.imul(x ^ seed, 374761393) + Math.imul(y ^ (seed >>> 8), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function field(seed, x, y, scale) {
  const left = Math.floor(x / scale);
  const top = Math.floor(y / scale);
  const smooth = t => t * t * (3 - 2 * t);
  const u = smooth(x / scale - left);
  const v = smooth(y / scale - top);
  const a = noise(seed, left, top) * (1 - u) + noise(seed, left + 1, top) * u;
  const b = noise(seed, left, top + 1) * (1 - u) + noise(seed, left + 1, top + 1) * u;
  return a * (1 - v) + b * v;
}

export function terrainFor(seed) {
  return Uint8Array.from({ length: SIZE ** 2 }, (_, i) => {
    const x = i % SIZE;
    const y = i >> 7;
    if (Math.abs(x - 64) <= 7 && Math.abs(y - 64) <= 7) return 1;
    const elevation = field(seed, x, y, 20) * .75 + field(seed, x, y, 6) * .25;
    const river = 30 + (seed % 67) + 15 * Math.sin(y / 22 + seed % 6);
    if (Math.abs(x - river) < 2 || elevation < .25) return 0;
    if (elevation > .75) return 3;
    return field(seed ^ 0x7310, x, y, 10) > .54 ? 2 : 1;
  });
}

export function newCity(seed) {
  return {
    seed, month: 1, cash: 850, tax: 10, tier: 0, balance: null,
    plots: {
      [CENTER - 2]: { type: 'road' },
      [CENTER - 1]: { type: 'road' },
      [CENTER]: { type: 'hall' },
      [CENTER + 1]: { type: 'road' },
      [CENTER + 2]: { type: 'road' },
    },
  };
}

export function validCity(city) {
  const whole = (value, min, max = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(value) && value >= min && value <= max;
  if (!city || !whole(city.seed, 0, 0xffffffff) || !whole(city.month, 1) ||
      !whole(city.cash, -Number.MAX_SAFE_INTEGER) || !whole(city.tax, 5, 20) ||
      !whole(city.tier, 0, MILESTONES.length) || !city.plots || Array.isArray(city.plots) ||
      city.plots[CENTER]?.type !== 'hall') return false;
  if (city.balance !== null && !['taxes', 'upkeep', 'grant'].every(key => whole(city.balance?.[key], 0))) return false;
  return Object.entries(city.plots).every(([key, plot]) => {
    const i = Number(key);
    if (!whole(i, 0, SIZE ** 2 - 1) || String(i) !== key) return false;
    if (i === CENTER) return true;
    const type = plot?.type;
    return Object.hasOwn(TOOLS, type) && type !== 'inspect' && type !== 'clear' &&
      (isZone(type) ? whole(plot.level, 0, 3) : plot.level === undefined);
  });
}

function adjacent(i) {
  const cells = [];
  if (i % SIZE > 0) cells.push(i - 1);
  if (i % SIZE < SIZE - 1) cells.push(i + 1);
  if (i >= SIZE) cells.push(i - SIZE);
  if (i < SIZE ** 2 - SIZE) cells.push(i + SIZE);
  return cells;
}

const isRoad = plot => plot?.type === 'road' || plot?.type === 'avenue';
const isZone = type => ['home', 'shop', 'factory'].includes(type);
const distance = (a, b) => Math.abs(a % SIZE - b % SIZE) + Math.abs((a >> 7) - (b >> 7));

export function build(city, terrain, i, tool) {
  const spec = TOOLS[tool];
  if (!Number.isInteger(i) || i < 0 || i >= terrain.length || !spec || tool === 'inspect') return 'Choose a buildable plot.';
  if ((spec.tier ?? 0) > city.tier) return 'Reach the required milestone first.';
  const old = city.plots[i];
  if (old?.type === 'hall') return 'City Hall is the road network’s connection point.';
  if (tool === 'clear' && !old) return 'This plot is already empty.';
  if (tool !== 'clear' && old && !(tool === 'avenue' && old.type === 'road')) return 'This plot is occupied.';
  if (tool !== 'clear' && (terrain[i] === 0 || terrain[i] === 3)) return 'Build on grass or forest.';
  const cost = spec.cost + (tool !== 'clear' && !old && terrain[i] === 2 ? 6 : 0);
  if (city.cash < cost) return 'The treasury cannot cover this cost.';
  city.cash -= cost;
  if (tool === 'clear') delete city.plots[i];
  else city.plots[i] = { type: tool, ...(isZone(tool) ? { level: 0 } : {}) };
  return '';
}

export function survey(city) {
  const { plots } = city;
  const path = new Map([[CENTER, null]]);
  const roads = [CENTER];
  for (const i of roads) {
    for (const next of adjacent(i)) {
      if (isRoad(plots[next]) && !path.has(next)) {
        path.set(next, i);
        roads.push(next);
      }
    }
  }

  const zones = [];
  const services = [];
  const lots = new Map();
  let power = 0;
  let water = 0;
  let upkeep = 0;
  for (const [key, plot] of Object.entries(plots)) {
    const i = Number(key);
    const { type } = plot;
    if (type === 'hall') continue;
    if (isRoad(plot)) {
      upkeep += type === 'avenue' ? 2 : 1;
      continue;
    }
    const access = adjacent(i).find(cell => path.has(cell) && cell !== CENTER);
    lots.set(i, access);
    if (isZone(type)) zones.push(i);
    else {
      upkeep += { power: 8, water: 6, park: 3, clinic: 7 }[type];
      if (access === undefined) continue;
      if (type === 'power') power += TOOLS.power.capacity;
      if (type === 'water') water += TOOLS.water.capacity;
      if (type === 'park' || type === 'clinic') services.push(i);
    }
  }

  const traffic = new Map();
  const serviceCoverage = new Set();
  let population = 0;
  let jobs = 0;
  let occupied = 0;
  let utilityDemand = 0;
  let revenue = 0;
  for (const i of zones) {
    const { type, level } = plots[i];
    const access = lots.get(i);
    if (access === undefined) continue;
    utilityDemand += 4 + level * 4;
    if (services.some(service => distance(i, service) <= (plots[service].type === 'clinic' ? 9 : 5))) serviceCoverage.add(i);
    if (!level) continue;
    if (type === 'home') population += level * 4;
    else jobs += level * (type === 'shop' ? 4 : 6);
    revenue += level * (type === 'home' ? 9 : type === 'shop' ? 12 : 15);
    occupied++;
    traffic.set(access, (traffic.get(access) ?? 0) + level * (type === 'factory' ? 3 : 2));
  }
  const congested = new Set();
  const delayed = new Set();
  for (let n = roads.length - 1; n > 0; n--) {
    const i = roads[n];
    const load = traffic.get(i) ?? 0;
    if (load > (plots[i].type === 'avenue' ? 48 : 18)) congested.add(i);
    const parent = path.get(i);
    traffic.set(parent, (traffic.get(parent) ?? 0) + load);
  }
  for (const i of roads) {
    if (congested.has(i) || delayed.has(path.get(i))) delayed.add(i);
  }
  const taxes = Math.floor(revenue * city.tax / 10);
  return { path, roads, lots, zones, power, water, utilityDemand, population, jobs, occupied,
    serviceCoverage, traffic, congested, delayed, taxes, upkeep, net: taxes - upkeep };
}

export function advance(city) {
  const before = survey(city);
  const { population, jobs, power, water, zones, lots, utilityDemand, delayed, serviceCoverage } = before;
  let spare = Math.min(power, water) - utilityDemand;
  const connectedZones = zones.filter(i => lots.get(i) !== undefined);
  const hasHomes = connectedZones.some(i => city.plots[i].type === 'home');
  const hasJobs = connectedZones.some(i => city.plots[i].type !== 'home');
  for (const i of zones) {
    const plot = city.plots[i];
    const access = lots.get(i);
    if (access === undefined || !power || !water || spare < 0) {
      if (plot.level > 0) {
        plot.level--;
        if (access !== undefined) spare += 4;
      }
      continue;
    }
    const demand = plot.type === 'home' ? hasJobs && jobs + 12 >= population * .65 :
      hasHomes && population * .85 + 16 >= jobs;
    const max = serviceCoverage.has(i) ? 3 : 2;
    if (plot.level > max) {
      plot.level--;
      spare += 4;
    } else if (demand && !delayed.has(access) && city.tax <= 14 && plot.level < max && spare >= 4) {
      plot.level++;
      spare -= 4;
    }
  }

  const developed = survey(city);
  city.balance = { taxes: developed.taxes, upkeep: developed.upkeep, grant: 0 };
  city.cash += developed.net;
  while (city.tier < MILESTONES.length && developed.population >= MILESTONES[city.tier].population) {
    const { reward } = MILESTONES[city.tier++];
    city.cash += reward;
    city.balance.grant += reward;
  }
  city.month++;
  return developed;
}

export function advice(city, report) {
  const tips = [];
  if (![...report.lots.values()].some(road => road !== undefined)) tips.push('Extend a road from City Hall, then build beside it.');
  if (!report.power || !report.water) tips.push('Place a power plant and water tower beside roads connected to City Hall.');
  else if (Math.min(report.power, report.water) <= report.utilityDemand + 12) tips.push('Add a connected utility of the type with the lower capacity.');
  if (report.zones.some(i => report.lots.get(i) === undefined)) tips.push('Connect isolated zones to the City Hall road network.');
  if (!report.zones.some(i => city.plots[i].type === 'home') ||
      !report.zones.some(i => city.plots[i].type !== 'home')) tips.push('Zone residential land and commercial or industrial land. Advance a month to develop.');
  else if (report.jobs + 12 < report.population * .65) tips.push('Zone more commercial or industrial land to provide jobs.');
  else if (report.population * .85 + 16 < report.jobs) tips.push('Zone more residential land to supply workers.');
  if (report.congested.size) tips.push(city.tier >= 2 ? 'Use the Traffic view to upgrade congested roads to avenues.' : 'Extend branches from different sides of City Hall to spread traffic.');
  if (city.tax > 14) tips.push('Lower taxes to 14% or less to resume development.');
  if (report.occupied && !report.serviceCoverage.size) tips.push('Place a connected park near developed zones to unlock level 3 growth.');
  if (report.net < 0) tips.push('Monthly upkeep exceeds tax income. Develop more connected zones.');
  return tips.length ? tips : ['Your city is operating. Add connected zones and watch the utility and traffic maps as it grows.'];
}
