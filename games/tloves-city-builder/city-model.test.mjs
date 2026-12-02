import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameState, loadGame, saveGame } from '../shared/game-kit.mjs';
import { CENTER, SIZE, SAVE_KEY, owns, packCity, unpackCity, migrateCity, expand, terrainFor, newCity, validCity, build, survey, advance, advice } from './city-model.mjs';

const seed = 701;
const terrain = terrainFor(seed);
const at = (x, y) => CENTER + x + y * SIZE;
function place(city, tool, coords) {
  for (const [x, y] of coords) assert.equal(build(city, terrain, at(x, y), tool), '', tool + ' at ' + [x, y]);
}

function starter() {
  const city = newCity(seed);
  place(city, 'power', [[-2, -1]]);
  place(city, 'water', [[2, -1]]);
  place(city, 'home', [[-1, -1], [-2, 1], [1, 1]]);
  place(city, 'shop', [[1, -1]]);
  place(city, 'factory', [[2, 1]]);
  return city;
}

test('terrain is reproducible, varied and starts with an open construction area', () => {
  assert.equal(terrain.length, 512 ** 2);
  assert.deepEqual(terrainFor(seed), terrain);
  assert.notDeepEqual(terrainFor(seed + 1), terrain);
  assert.equal(new Set(terrain).size, 4);
  assert.equal(terrain[CENTER], 1);
  const city = newCity(seed);
  assert.equal(build(city, terrain, terrain.findIndex((tile, i) => tile === 0 && owns(city, i)), 'road'), 'Build on grass or forest.');
  assert.equal(build(city, terrain, CENTER, 'clear'), 'City Hall is the road network’s connection point.');
  assert.match(build(city, terrain, CENTER + 1, 'avenue'), /milestone/);
  assert.equal(city.cash, 850);
});

test('a starter city makes money, unlocks clinics and persists a versioned save', () => {
  const city = starter();
  advance(city);
  assert.equal(survey(city).population, 12);
  assert.equal(survey(city).jobs, 10);
  const cash = city.cash;
  advance(city);
  assert.equal(survey(city).population, 24);
  assert.equal(city.tier, 1);
  assert.equal(city.balance.grant, 200);
  assert.ok(city.cash > cash);
  assert.ok(survey(city).net > 0);
  place(city, 'clinic', [[-1, 1]]);
  advance(city);
  assert.equal(survey(city).population, 36);
  assert.equal(city.balance.grant, 0);
  const data = new Map();
  const storage = { setItem: (k, v) => data.set(k, v), getItem: k => data.get(k) };
  saveGame(storage, SAVE_KEY, createGameState({ name: 'TLoves City Builder', version: 3, initial: packCity(city) }));
  assert.deepEqual(unpackCity(loadGame(storage, SAVE_KEY).data), city);
  assert.equal(validCity(city), true);
  assert.equal(validCity({ ...city, plots: { ...city.plots, '-1': { type: 'home' } } }), false);
});

test('roads, utility outages, service coverage and high tax affect development', () => {
  const city = starter();
  city.tax = 15;
  advance(city);
  assert.equal(survey(city).population, 0);
  assert.ok(advice(city, survey(city)).some(tip => tip.includes('14%')));
  city.tax = 10;
  advance(city);
  assert.equal(survey(city).population, 12);
  place(city, 'clear', [[1, 0]]);
  assert.equal(survey(city).water, 0);
  assert.equal(survey(city).lots.get(at(2, 1)), undefined);
  advance(city);
  assert.equal(survey(city).population, 0);
  place(city, 'road', [[1, 0]]);
  advance(city);
  assert.equal(survey(city).population, 12);
});

test('a connected town can reach City and upgrade bottlenecks', () => {
  const city = starter();
  for (let month = 0; month < 7; month++) advance(city);
  place(city, 'road', [[0,-1],[0,-2],[0,-3],[0,-4],[0,-5],[0,1],[0,2],[0,3],[0,4],[0,5]]);
  place(city, 'home', [[-1,-2],[-1,-3],[-1,-4],[-1,2],[-1,3],[-1,4]]);
  place(city, 'shop', [[1,-2],[1,-3],[1,2],[1,3]]);
  place(city, 'park', [[-1,-5],[-1,5]]);
  place(city, 'water', [[1,4]]);
  place(city, 'power', [[1,5]]);
  for (let month = 0; month < 4; month++) advance(city);
  assert.equal(city.tier, 2);
  const before = survey(city);
  assert.ok(before.congested.size);
  for (const i of before.congested) assert.equal(build(city, terrain, i, 'avenue'), '');
  assert.ok(survey(city).congested.size < before.congested.size);
  place(city, 'home', [[-2,-2],[-2,2]]);
  place(city, 'road', [[-2,-3],[-2,3],[-3,-3],[-3,3],[-3,-2],[-3,2],[-3,-1],[-3,1],[-3,0]]);
  place(city, 'road', [[1,-4],[1,-5]]);
  place(city, 'home', [[2,-4],[2,-5],[0,-6]]);
  for (let month = 0; month < 5; month++) {
    for (const i of survey(city).congested) {
      if (city.plots[i].type === 'road') assert.equal(build(city, terrain, i, 'avenue'), '');
    }
    advance(city);
  }
  assert.equal(city.tier, 3);
});

test('2.0 migration and land purchases preserve the starter district', () => {
  const { size, ...legacy } = starter();
  legacy.plots = Object.fromEntries(Object.entries(legacy.plots).map(([i, plot]) =>
    [(Math.floor(i / SIZE) - 192) * 128 + i % SIZE - 192, plot]));
  const city = migrateCity(legacy);
  assert.deepEqual(city, starter());
  assert.match(build(city, terrain, CENTER + 65, 'road'), /Purchase/);
  assert.match(expand(city), /Town/);
  city.tier = 3;
  city.cash = 5000;
  assert.equal(expand(city), '');
  assert.equal(city.size, 256);
  assert.equal(expand(city), '');
  assert.equal(city.size, 512);
  assert.equal(city.cash, 3750);
  assert.deepEqual(unpackCity(packCity(city)), city);
  assert.equal(owns(city, SIZE ** 2 - 1), true);
  assert.throws(() => migrateCity({ ...legacy, plots: {} }));
});

test('education raises land value and skilled employment, and transit relieves traffic', () => {
  const city = starter();
  city.tier = 2;
  city.cash = 1500;
  advance(city);
  place(city, 'school', [[-1, 1]]);
  advance(city);
  advance(city);
  const before = survey(city);
  assert.ok(before.educated > 0);
  assert.ok(before.skilledJobs > 0);
  assert.ok(before.landValue.get(at(-1, -1)) > 52);
  assert.equal(before.households * 4, before.population);
  place(city, 'road', [[3, 0]]);
  place(city, 'bus', [[3, -1]]);
  const after = survey(city);
  assert.ok(after.traffic.get(CENTER) < before.traffic.get(CENTER));
  assert.equal(after.coverage.bus.has(at(-1, -1)), true);
  place(city, 'clear', [[3, 0]]);
  assert.equal(survey(city).coverage.bus.size, 0);
});

test('connected extraction supplies factories, depots export surplus, and congestion stops shipments', () => {
  const city = starter();
  city.tier = 3;
  city.cash = 5000;
  const maps = terrain.slice();
  maps[at(3, -1)] = 3;
  maps[at(3, 1)] = 2;
  maps[at(4, 0)] = 0;
  for (const [tool, x, y] of [
    ['avenue', 1, 0], ['avenue', 2, 0], ['road', 3, 0], ['mine', 3, -1],
    ['lumber', 3, 1], ['bridge', 4, 0], ['road', 5, 0], ['depot', 5, 1],
  ]) assert.equal(build(city, maps, at(x, y), tool), '');
  advance(city);
  advance(city);
  assert.equal(survey(city).trade.imports.ore, 0);
  assert.equal(survey(city).trade.imports.timber, 0);
  assert.equal(survey(city).trade.capacity, 18);
  assert.ok(city.balance.exports > 0);
  const cash = city.cash;
  const forecast = survey(city).trade;
  advance(city);
  assert.deepEqual(city.stock, forecast.stock);
  assert.equal(city.cash - cash, city.balance.taxes - city.balance.upkeep - city.balance.imports + city.balance.exports);
  assert.deepEqual(unpackCity(packCity(city)), city);
  place(city, 'clear', [[1, 0]]);
  place(city, 'road', [[1, 0]]);
  assert.ok(survey(city).congested.has(at(1, 0)));
  assert.equal(survey(city).trade.capacity, 0);
  place(city, 'avenue', [[1, 0]]);
  assert.equal(survey(city).trade.capacity, 18);
  assert.equal(build(city, maps, at(4, 0), "clear"), "");
  assert.equal(survey(city).supply.depot, 0);
});

test('a densely developed max map fits the shared storage envelope', () => {
  const city = newCity(seed);
  city.tier = 4;
  city.size = SIZE;
  for (let i = 0; i < SIZE ** 2; i++) {
    if (!city.plots[i]) city.plots[i] = { type: 'home', level: i % 4 };
  }
  const packed = packCity(city);
  assert.equal(packed.plots.length, SIZE ** 2);
  assert.ok(JSON.stringify(packed).length < 1_000_000);
  const restored = unpackCity(packed);
  assert.equal(Object.keys(restored.plots).length, SIZE ** 2);
  assert.deepEqual(restored.plots[SIZE ** 2 - 1], city.plots[SIZE ** 2 - 1]);
});
