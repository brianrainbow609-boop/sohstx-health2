export const SERVICES = { park: 5, clinic: 9, school: 10, bus: 8, fire: 10 };
export const UPKEEP = { power: 8, water: 6, park: 3, clinic: 7, school: 11, bus: 9, depot: 8, mine: 5, lumber: 4, fire: 10 };
export const EMPTY_STOCK = { timber: 0, ore: 0, goods: 0 };

export function serviceMap(services, size) {
  const coverage = Object.fromEntries(Object.keys(SERVICES).map(type => [type, new Set()]));
  for (const [i, type] of services) {
    const radius = SERVICES[type];
    const x = i % size;
    const y = Math.floor(i / size);
    for (let dy = -radius; dy <= radius; dy++) {
      if (y + dy < 0 || y + dy >= size) continue;
      const reach = radius - Math.abs(dy);
      for (let column = Math.max(0, x - reach); column <= Math.min(size - 1, x + reach); column++) {
        coverage[type].add((y + dy) * size + column);
      }
    }
  }
  return coverage;
}

export function market(stock, supply, factoryLevels, shopLevels) {
  const next = { ...EMPTY_STOCK, ...stock };
  const imports = { ...EMPTY_STOCK };
  const exports = { ...EMPTY_STOCK };
  const limit = supply.depot * 18;
  const storage = 12 + supply.depot * 48;
  for (const [type, local] of [['timber', supply.lumber * 5], ['ore', supply.mine * 5]]) {
    const available = next[type] + local;
    imports[type] = Math.max(0, factoryLevels - available);
    next[type] = Math.max(0, available - factoryLevels);
  }
  const produced = factoryLevels * 3;
  next.goods += produced;
  imports.goods = Math.max(0, shopLevels * 2 - next.goods);
  next.goods = Math.max(0, next.goods - shopLevels * 2);
  let freight = limit;
  for (const type of ['goods', 'ore', 'timber']) {
    exports[type] = Math.min(freight, Math.max(0, next[type] - 6));
    freight -= exports[type];
    next[type] = Math.min(storage, next[type] - exports[type]);
  }
  return { stock: next, imports, exports, produced, capacity: limit, storage,
    cost: imports.timber + imports.ore + imports.goods * 2,
    revenue: exports.timber * 2 + exports.ore * 3 + exports.goods * 4 };
}
