import assert from 'node:assert/strict';
import test from 'node:test';
import { createGameState, loadGame, saveGame } from '../shared/game-kit.mjs';
import { CENTER, SIZE, SAVE_KEY, terrainFor, newCity, validCity, build, survey, advance, advice } from './city-model.mjs';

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
  assert.equal(terrain.length, 128 ** 2);
  assert.deepEqual(terrainFor(seed), terrain);
  assert.notDeepEqual(terrainFor(seed + 1), terrain);
  assert.equal(new Set(terrain).size, 4);
  assert.equal(terrain[CENTER], 1);
  const city = newCity(seed);
  assert.equal(build(city, terrain, terrain.indexOf(0), 'road'), 'Build on grass or forest.');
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
  saveGame(storage, SAVE_KEY, createGameState({ name: 'TLoves City Builder', version: 2, initial: city }));
  assert.deepEqual(loadGame(storage, SAVE_KEY).data, city);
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
