import { SERVICES, UPKEEP, EMPTY_STOCK, serviceMap, market } from './city-economy.mjs';

export const SIZE = 512;
const START_SIZE = 128;
export const START_OFFSET = (SIZE - START_SIZE) / 2;
export const CENTER = (SIZE / 2) * (SIZE + 1);
export const ROAD_CAPACITY = { road: 18, avenue: 48, bridge: 30 };
export const SAVE_KEY = 'tloves-city-v3';
export const LEGACY_SAVE_KEY = 'tloves-city-v2';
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
  school: { label: 'School', cost: 155, tier: 1 },
  bus: { label: 'Bus stop', cost: 95, tier: 2 },
  depot: { label: 'Freight depot', cost: 180, tier: 2 },
  mine: { label: 'Ore mine', cost: 115, tier: 1, terrain: 3 },
  lumber: { label: 'Sawmill', cost: 90, tier: 1, terrain: 2 },
  bridge: { label: 'Bridge', cost: 45, tier: 1, terrain: 0 },
  fire: { label: 'Fire station', cost: 210, tier: 3 },
  clear: { label: 'Bulldoze', cost: 5 },
};

export const MILESTONES = [
  { population: 24, reward: 200, label: 'Village', unlock: 'Clinic, School, Sawmill, Ore mine and Bridge' },
  { population: 64, reward: 350, label: 'Town', unlock: 'Avenue, Bus stop, Freight depot and 256 × 256 territory' },
  { population: 128, reward: 500, label: 'City', unlock: 'Fire station and 512 × 512 territory' },
  { population: 256, reward: 800, label: 'Metro', unlock: '' },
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
    const x = i % SIZE - START_OFFSET;
    const y = Math.floor(i / SIZE) - START_OFFSET;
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
    seed, size: START_SIZE, stock: { ...EMPTY_STOCK }, month: 1, cash: 850, tax: 10, tier: 0, balance: null,
    plots: {
      [CENTER - 2]: { type: 'road' },
      [CENTER - 1]: { type: 'road' },
      [CENTER]: { type: 'hall' },
      [CENTER + 1]: { type: 'road' },
      [CENTER + 2]: { type: 'road' },
    },
  };
}

function validate(city, legacy = false) {
  const stride = legacy ? START_SIZE : SIZE;
  const center = legacy ? (START_SIZE / 2) * (START_SIZE + 1) : CENTER;
  const whole = (value, min, max = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(value) && value >= min && value <= max;
  if (!city || !whole(city.seed, 0, 0xffffffff) || !whole(city.month, 1) ||
      !whole(city.cash, -Number.MAX_SAFE_INTEGER) || !whole(city.tax, 5, 20) ||
      !whole(city.tier, 0, (legacy ? 3 : MILESTONES.length)) || !city.plots || Array.isArray(city.plots) ||
      city.plots[center]?.type !== 'hall' || (!legacy && !DISTRICTS.some(d => d.size === city.size && d.tier <= city.tier))) return false;
  if (!legacy && !Object.keys(EMPTY_STOCK).every(key => whole(city.stock?.[key], 0, SIZE ** 2 * 48))) return false;
  if (city.balance !== null && !['taxes', 'upkeep', 'grant'].every(key => whole(city.balance?.[key], 0))) return false;
  if (!legacy && city.balance && !['imports', 'exports'].every(key => whole(city.balance[key] ?? 0, 0))) return false;
  return Object.entries(city.plots).every(([key, plot]) => {
    const i = Number(key);
    if (!whole(i, 0, stride ** 2 - 1) || String(i) !== key || (!legacy && !owns(city, i))) return false;
    if (i === center) return true;
    const type = plot?.type;
    return Object.hasOwn(TOOLS, type) && (!legacy || palette.indexOf(type) < 10) && type !== 'inspect' && type !== 'clear' &&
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

const isRoad = plot => Object.hasOwn(ROAD_CAPACITY, plot?.type);
const isZone = type => ['home', 'shop', 'factory'].includes(type);

export function build(city, terrain, i, tool) {
  const spec = Object.hasOwn(TOOLS, tool) ? TOOLS[tool] : undefined;
  if (!Number.isInteger(i) || i < 0 || i >= SIZE ** 2 || i >= terrain.length || !spec || tool === 'inspect') return 'Choose a buildable plot.';
  if (!owns(city, i)) return 'Purchase this territory before building.';
  if ((spec.tier ?? 0) > city.tier) return 'Reach the required milestone first.';
  const old = city.plots[i];
  if (old?.type === 'hall') return 'City Hall is the road network’s connection point.';
  if (tool === 'clear' && !old) return 'This plot is already empty.';
  if (tool !== 'clear' && old && !(tool === 'avenue' && old.type === 'road')) return 'This plot is occupied.';
  if (spec.terrain !== undefined && terrain[i] !== spec.terrain) return spec.label + ' requires ' + TERRAIN[spec.terrain].toLowerCase() + '.';
  if (tool !== 'clear' && spec.terrain === undefined && (terrain[i] === 0 || terrain[i] === 3)) return 'Build on grass or forest.';
  const cost = spec.cost + (tool !== 'clear' && !old && terrain[i] === 2 && tool !== 'lumber' ? 6 : 0);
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
  const routeCost = new Map([[CENTER, 0]]);
  const depth = new Map([[CENTER, 0]]);
  for (const i of roads) {
    for (const next of adjacent(i)) {
      if (!isRoad(plots[next])) continue;
      const hops = depth.get(i) + 1;
      const cost = routeCost.get(i) + (plots[next].type === 'avenue' ? 1 : 2);
      if (!path.has(next)) {
        depth.set(next, hops);
        roads.push(next);
      } else if (depth.get(next) !== hops || routeCost.get(next) <= cost) continue;
      path.set(next, i);
      routeCost.set(next, cost);
    }
  }

  const zones = [];
  const services = [];
  const supply = { mine: 0, lumber: 0, depot: 0 };
  const lots = new Map();
  let power = 0;
  let water = 0;
  let upkeep = 0;
  for (const [key, plot] of Object.entries(plots)) {
    const i = Number(key);
    const { type } = plot;
    if (type === 'hall') continue;
    if (isRoad(plot)) {
      upkeep += type === 'road' ? 1 : 2;
      continue;
    }
    let access;
    for (const cell of adjacent(i)) {
      if (cell !== CENTER && path.has(cell) && (access === undefined || routeCost.get(cell) < routeCost.get(access))) access = cell;
    }
    lots.set(i, access);
    if (isZone(type)) zones.push(i);
    else {
      upkeep += UPKEEP[type];
      if (access === undefined) continue;
      if (type === 'power') power += TOOLS.power.capacity;
      if (type === 'water') water += TOOLS.water.capacity;
      if (Object.hasOwn(SERVICES, type)) services.push([i, type]);
      if (Object.hasOwn(supply, type)) supply[type]++;
    }
  }

  const traffic = new Map();
  const serviceCoverage = new Set();
  const coverage = serviceMap(services, SIZE);
  const landValue = new Map();
  let educated = 0;
  let households = 0;
  let factoryLevels = 0;
  let shopLevels = 0;
  let skilledJobs = 0;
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
    const served = coverage.park.has(i) || coverage.clinic.has(i) || coverage.school.has(i) || coverage.fire.has(i);
    if (served) serviceCoverage.add(i);
    const industrialNeighbors = adjacent(i).filter(cell => plots[cell]?.type === 'factory' && plots[cell].level).length;
    const value = Math.max(0, Math.min(100, 52 + (coverage.park.has(i) ? 22 : 0) +
      (coverage.clinic.has(i) ? 15 : 0) + (coverage.school.has(i) ? 15 : 0) +
      (coverage.fire.has(i) ? 12 : 0) + (coverage.bus.has(i) ? 9 : 0) - industrialNeighbors * 12));
    landValue.set(i, value);
    if (!level) continue;
    if (type === 'home') {
      households += level;
      population += level * 4;
      if (coverage.school.has(i)) educated += level * 3;
    } else if (type === 'shop') {
      shopLevels += level;
      jobs += level * 4;
      if (level === 3 && coverage.school.has(i)) skilledJobs += 2;
    } else {
      factoryLevels += level;
      jobs += level * 6;
    }
    revenue += level * (type === 'home' ? 9 : type === 'shop' ? 12 : 15);
    if (value >= 70) revenue += level * 2;
    occupied++;
    const trips = type === 'factory' ? 3 : coverage.bus.has(i) ? 1 : 2;
    traffic.set(access, (traffic.get(access) ?? 0) + level * trips);
  }
  // Freight facilities contribute truck trips on the connected road network.
  for (const [i, access] of lots) {
    if (access !== undefined && Object.hasOwn(supply, plots[i].type)) {
      const trips = plots[i].type === 'depot' ? 4 : 2;
      traffic.set(access, (traffic.get(access) ?? 0) + trips);
    }
  }
  const congested = new Set();
  const delayed = new Set();
  for (let n = roads.length - 1; n > 0; n--) {
    const i = roads[n];
    const load = traffic.get(i) ?? 0;
    if (load > ROAD_CAPACITY[plots[i].type]) congested.add(i);
    const parent = path.get(i);
    traffic.set(parent, (traffic.get(parent) ?? 0) + load);
  }
  for (const i of roads) {
    if (congested.has(i) || delayed.has(path.get(i))) delayed.add(i);
  }
  const operatingSupply = { mine: 0, lumber: 0, depot: 0 };
  for (const [i, access] of lots) {
    const type = plots[i].type;
    if (access !== undefined && !delayed.has(access) && Object.hasOwn(operatingSupply, type)) operatingSupply[type]++;
  }
  const trade = market(city.stock, operatingSupply, factoryLevels, shopLevels);
  const workers = Math.floor(population * .75);
  const filledSkilled = Math.min(skilledJobs, educated, workers);
  const employed = filledSkilled + Math.min(workers - filledSkilled, jobs);
  const taxes = Math.floor((revenue + filledSkilled * 3) * city.tax / 10);
  const demand = {
    home: Math.max(0, Math.min(100, 50 + (jobs + 12 - population * .65) * 2 - (city.tax - 10) * 5)),
    shop: Math.max(0, Math.min(100, 50 + (population * .85 + 16 - jobs) * 2 + Math.min(10, educated) - (city.tax - 10) * 5)),
    factory: Math.max(0, Math.min(100, 50 + (population * .85 + 16 - jobs) * 2 + Math.min(20, (operatingSupply.mine + operatingSupply.lumber) * 4 + trade.capacity / 3) - (city.tax - 10) * 5)),
  };
  return { operatingSupply, coverage, landValue, households, educated, workers, employed, skilledJobs, demand, trade, supply, path, roads, lots, zones, power, water, utilityDemand, population, jobs, occupied,
    serviceCoverage, traffic, congested, delayed, taxes, upkeep, net: taxes - upkeep + trade.revenue - trade.cost };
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
    const max = serviceCoverage.has(i) && (plot.type === 'factory' || before.landValue.get(i) >= 55) ? 3 : 2;
    if (plot.level > max) {
      plot.level--;
      spare += 4;
    } else if (demand && before.demand[plot.type] >= 30 && !delayed.has(access) && city.tax <= 14 && plot.level < max && spare >= 4) {
      plot.level++;
      spare -= 4;
    }
  }

  const developed = survey(city);
  city.balance = { taxes: developed.taxes, upkeep: developed.upkeep, grant: 0,
    imports: developed.trade.cost, exports: developed.trade.revenue };
  city.stock = developed.trade.stock;
  city.cash += developed.net;
  while (city.tier < MILESTONES.length && developed.population >= MILESTONES[city.tier].population) {
    const { reward } = MILESTONES[city.tier++];
    city.cash += reward;
    city.balance.grant += reward;
  }
  city.month++;
  return survey(city);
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
  if (report.congested.size && city.tier >= 2) tips.push('Cover residential and shopping streets with bus stops to reduce passenger traffic. Industry still needs road capacity.');
  if (Object.keys(report.supply).some(type => report.operatingSupply[type] < report.supply[type])) tips.push('Congestion is stopping industrial shipments. Upgrade the delayed freight approaches.');
  if (report.workers > report.employed + 12) tips.push('Available workers exceed filled jobs. Zone employment near transit and housing.');
  if (report.skilledJobs > report.educated) tips.push('Build a school near homes to train workers for skilled commercial jobs.');
  if (city.tier >= 1 && report.trade.imports.ore + report.trade.imports.timber > 0) tips.push('Factories buy missing inputs. Connect a sawmill on forest and a mine on hills to cut import costs.');
  if (city.tier >= 2 && !report.supply.depot && report.trade.stock.goods > 6) tips.push('Connect a freight depot to sell extra goods. Check the Traffic map for truck routes.');
  if (city.tier >= 3 && report.congested.size && report.trade.capacity === 0 && report.supply.depot) tips.push('A depot needs an uncongested route to City Hall to export.');
  if (report.net < 0) tips.push('Monthly upkeep exceeds tax income. Develop more connected zones.');
  return tips.length ? tips : ['Your city is operating. Add connected zones and watch the utility and traffic maps as it grows.'];
}

export const DISTRICTS = [{ size: START_SIZE, tier: 0, cost: 0 }, { size: 256, tier: 2, cost: 350 }, { size: 512, tier: 3, cost: 900 }];
export function owns(city, i) {
  const start = (SIZE - city.size) / 2;
  const x = i % SIZE;
  const y = Math.floor(i / SIZE);
  return x >= start && x < SIZE - start && y >= start && y < SIZE - start;
}

export function expand(city) {
  const next = DISTRICTS.find(district => district.size > city.size);
  if (!next) return 'All territory is open.';
  if (city.tier < next.tier) return 'Reach ' + MILESTONES[next.tier - 1].label + ' to expand.';
  if (city.cash < next.cost) return 'The treasury cannot cover the land purchase.';
  city.cash -= next.cost;
  city.size = next.size;
  return '';
}

export const validCity = city => validate(city);
export function migrateCity(city) {
  if (!validate(city, true)) throw new Error('Invalid 2.0 city save');
  const { seed, month, cash, tax, tier, balance } = city;
  const plots = Object.fromEntries(Object.entries(city.plots).map(([key, { type, level }]) => {
    const i = Number(key);
    const row = Math.floor(i / START_SIZE) + START_OFFSET;
    const column = i % START_SIZE + START_OFFSET;
    return [row * SIZE + column, isZone(type) ? { type, level } : { type }];
  }));
  return { seed, month, cash, tax, tier, balance, size: START_SIZE, stock: { ...EMPTY_STOCK }, plots };
}

// Keep this palette append-only. One printable character per tile fits the shared save limit.
const palette = ['hall', 'road', 'home', 'shop', 'factory', 'power', 'water', 'park', 'clinic', 'avenue', 'school', 'bus', 'depot', 'mine', 'lumber', 'bridge', 'fire'];
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-¡¢£¤';
export function packCity(city) {
  const indexes = Object.keys(city.plots);
  const tiles = Array(Number(indexes.at(-1)) + 1).fill('.');
  for (const i of indexes) {
    const plot = city.plots[i];
    tiles[i] = alphabet[palette.indexOf(plot.type) * 4 + (plot.level ?? 0)];
  }
  return { ...city, plots: tiles.join('') };
}

export function unpackCity(data) {
  if (typeof data?.plots !== 'string' || data.plots.length > SIZE ** 2) throw new Error('Invalid city tiles');
  const plots = {};
  for (let i = 0; i < data.plots.length; i++) {
    if (data.plots[i] === '.') continue;
    const code = alphabet.indexOf(data.plots[i]);
    const type = palette[code >> 2];
    const level = code & 3;
    if (!type || (!isZone(type) && level)) throw new Error('Invalid city tile');
    plots[i] = isZone(type) ? { type, level } : { type };
  }
  const city = { ...data, plots };
  if (!validCity(city)) throw new Error('Invalid city save');
  return city;
}
