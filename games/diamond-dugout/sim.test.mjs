import assert from 'node:assert/strict';
import { test } from 'node:test';
import { advanceDay, createSeason, rankedStandings, restoreSeason, schedule, seasonLength, signPlayer } from './sim.mjs';

function seeded() {
  let seed = 74;
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

test('each club plays every other club twice at home and twice away', () => {
  const fixtures = Array.from({ length: seasonLength }, (_, day) => schedule(day)).flat();
  for (let away = 0; away < 6; away++) for (let home = 0; home < 6; home++) {
    assert.equal(fixtures.filter(([a, h]) => a === away && h === home).length, away === home ? 0 : 2);
  }
});

test('season scores balance, rotation advances, standings rank and saves round trip', () => {
  const random = seeded();
  const state = createSeason(random);
  for (let day = 0; day < seasonLength; day++) {
    const game = advanceDay(state, random);
    assert.notEqual(game.visitor, game.host);
    assert.equal(game.starter, day % 4);
    assert.equal(game.visitor, game.innings.reduce((sum, inning) => sum + inning[0], 0));
    assert.equal(game.host, game.innings.reduce((sum, inning) => sum + (inning[1] ?? 0), 0));
    assert.equal(state.standings.reduce((sum, r) => sum + r.scored - r.allowed, 0), 0);
    assert.equal(state.standings.reduce((sum, r) => sum + r.wins, 0), (day + 1) * 3);
  }
  assert.equal(advanceDay(state, random), null);
  assert.deepEqual(restoreSeason(JSON.stringify(state)), state);
  assert.ok(rankedStandings(state).every((team, i, list) => i === 0 || list[i - 1].wins >= team.wins));
});

test('development charges only for eligible bench players and broken saves are rejected', () => {
  const state = createSeason(seeded());
  assert.equal(signPlayer(state, 0), false);
  const player = state.hitters[9];
  const contact = player.contact;
  assert.equal(signPlayer(state, 9), true);
  assert.equal(player.contact, contact + 6);
  assert.equal(state.budget, 850);
  state.budget = 349;
  assert.equal(signPlayer(state, 10), false);
  state.lineup[0] = state.lineup[1];
  assert.throws(() => restoreSeason(JSON.stringify(state)), /Invalid/);
});
