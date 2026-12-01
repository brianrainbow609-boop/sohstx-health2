import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advance, dock, generateSpace, market, newFlight, validFlight } from './flight.mjs';
import { createGameState, loadGame, saveGame } from '../shared/game-kit.mjs';

const shipAndMap = () => {
  const ship = newFlight();
  return [ship, generateSpace(ship.seed)];
};

test('seed fixes stations, prices, and planets', () => {
  const [ship, map] = shipAndMap();
  assert.deepEqual(map, generateSpace(ship.seed));
  assert.notDeepEqual(map, generateSpace(ship.seed + 1));
  assert.equal(map.filter(body => body.price).length, 6);
  assert.equal(map.filter(body => body.radius).length, 5);
});

test('manual thrust preserves inertia and braking permits redocking', () => {
  const [ship, map] = shipAndMap();
  dock(ship, map);
  advance(ship, map, { x: 1 });
  const { vx, x, fuel } = ship;
  advance(ship, map, {});
  assert.equal(ship.vx, vx);
  assert.ok(ship.x > x && fuel < 100);
  advance(ship, map, { brake: true });
  assert.ok(ship.vx < vx);
  assert.match(dock(ship, map), /Docked/);
});

test('autopilot docks and fuel exhaustion exits accelerated mode', () => {
  const [ship, map] = shipAndMap();
  const port = map.find(body => body.id === 'port-0');
  Object.assign(ship, { docked: null, x: port.x + 190, y: port.y, target: port.id, auto: true, rate: 10 });
  for (let frame = 0; frame < 240 && ship.auto; frame++) advance(ship, map, {});
  assert.equal(ship.docked, port.id);
  assert.equal(ship.rate, 1);
  Object.assign(ship, { docked: null, target: 'home', auto: true, rate: 4, fuel: 0 });
  assert.match(advance(ship, map, {}), /Fuel exhausted/);
  assert.equal(ship.rate, 1);
});

test('raider contact interrupts the accelerated tick and combat pays once', () => {
  const [ship, map] = shipAndMap();
  Object.assign(ship, { docked: null, x: 300, vx: 120, target: 'port-0', auto: true, rate: 10, flightTime: 15 });
  assert.match(advance(ship, map, {}), /Raider contact/);
  assert.ok(ship.x < 303);
  assert.equal(ship.auto, false);
  assert.equal(ship.rate, 1);
  for (let frame = 0; frame < 120; frame++) advance(ship, map, { fire: true, brake: true });
  assert.equal(ship.threat, null);
  assert.equal(ship.credits, 145);
});

test('all default destinations can be reached from Lantern without an impact', () => {
  const [, map] = shipAndMap();
  for (const destination of map) {
    const ship = newFlight();
    dock(ship, map);
    Object.assign(ship, { target: destination.id, auto: true, rate: 10 });
    let message;
    for (let frame = 0; frame < 500 && ship.auto; frame++) {
      ship.flightTime = 0;
      message = advance(ship, map, {});
    }
    assert.equal(message, (destination.price ? 'Docked at ' : 'Arrived at ') + destination.name);
    assert.equal(ship.hull, 100);
  }
});

test('station economy and isolated save preserve progress and reject corrupt state', () => {
  const [ship, map] = shipAndMap();
  assert.match(market(ship, map, 'buy'), /Bought/);
  assert.equal(ship.credits, 88);
  const other = map.find(body => body.id === 'port-0');
  Object.assign(ship, { x: other.x, y: other.y, docked: other.id, fuel: 80 });
  market(ship, map, 'sell');
  market(ship, map, 'fuel');
  market(ship, map, 'upgrade');
  assert.equal(ship.credits, 88 + other.price - 4 - 70);
  assert.equal(ship.engine, 1);
  const records = new Map([['other-game', 'keep']]);
  const storage = { setItem: records.set.bind(records), getItem: records.get.bind(records) };
  saveGame(storage, 'sohlar-alpha', createGameState({ name: 'SohLar', initial: ship }));
  const saved = loadGame(storage, 'sohlar-alpha');
  assert.deepEqual(saved.data, ship);
  assert.equal(validFlight(saved.data), true);
  assert.equal(validFlight({ ...saved.data, docked: 'invalid' }), false);
  assert.equal(records.get('other-game'), 'keep');
});
