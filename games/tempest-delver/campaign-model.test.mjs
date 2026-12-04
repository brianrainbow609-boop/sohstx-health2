import assert from 'node:assert/strict';
import { test } from 'node:test';
import { awakeningAction, createLeader } from './campaign-model.mjs';

function campaign(classId = 'guardian') {
  return { checkpointId: 'awakening-start', party: [createLeader(classId)] };
}

test('old campaign saves can start Awakening and victory advances XP once', () => {
  const original = campaign();
  let next = awakeningAction(original, 'enter');
  assert.equal(original.checkpointId, 'awakening-start');
  assert.equal(next.encounter.enemyHp, 21);
  next = awakeningAction(awakeningAction(next, 'ability'), 'ability');
  assert.equal(awakeningAction(next, 'ability'), next);
  next = awakeningAction(awakeningAction(next, 'strike'), 'strike');
  assert.equal(next.checkpointId, 'awakening-cleared');
  assert.equal(next.party[0].level, 2);
  assert.equal(next.party[0].xp, 20);
  assert.equal(next.party[0].hp, 35);
  assert.equal(awakeningAction(next, 'ability'), next);
  assert.equal(awakeningAction(next, 'enter'), next);
});

test('defeat awards no XP and retry restores the starting encounter', () => {
  let next = awakeningAction(campaign('mage'), 'enter');
  next.party[0].hp = 1;
  next = awakeningAction(next, 'strike');
  assert.equal(next.checkpointId, 'awakening-defeated');
  assert.equal(next.party[0].xp, 0);
  assert.equal(awakeningAction(next, 'strike'), next);
  next = awakeningAction(next, 'retry');
  assert.equal(next.party[0].hp, 20);
  assert.equal(next.encounter.enemyHp, 21);
  assert.equal(next.checkpointId, 'awakening-encounter');
});

test('each class can clear the first encounter with its ability', () => {
  for (const classId of ['warrior', 'guardian', 'mage']) {
    let next = awakeningAction(campaign(classId), 'enter');
    next = awakeningAction(awakeningAction(next, 'ability'), 'ability');
    for (let turn = 0; turn < 3; turn++) next = awakeningAction(next, 'strike');
    assert.equal(next.checkpointId, 'awakening-cleared', classId);
  }
});
