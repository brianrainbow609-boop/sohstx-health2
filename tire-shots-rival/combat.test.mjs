import assert from 'node:assert/strict';
import {test} from 'node:test';
import {advanceRound,cooldown,opponentBuild,newFight,resolvePunch,restoreProgress,upgrade,upgradeCost} from './combat.mjs';
test('level and allocation',()=>{const b=opponentBuild({wins:10,losses:3},()=>0);assert.equal(b.level,8);assert.equal(b.strength,8);assert.equal(b.speed+b.accuracy,2)});
test('level bounds',()=>{assert.equal(opponentBuild({wins:0,losses:50}).level,1);assert.equal(opponentBuild({wins:500}).level,100)});
test('legacy save',()=>{const p=restoreProgress({wins:4},[{id:'hector'},{id:'erasmo'}]);assert.equal(p.losses,0);assert.equal(p.wins,4)});
test('loss counted once',()=>{const p={wins:0,losses:0,points:0,strength:1,speed:1,accuracy:1};const f=newFight(p,()=>0);f.health=1;resolvePunch(p,f,0,()=>0);assert.equal(f.result,'loss');assert.equal(p.losses,1);resolvePunch(p,f,1000,()=>0);assert.equal(p.losses,1)});
test('win counted once',()=>{const p={wins:0,losses:0,points:0,strength:1,speed:1,accuracy:1};const f=newFight(p,()=>0);f.opponentHealth=1;resolvePunch(p,f,0,()=>0);assert.equal(p.wins,1);assert.equal(p.losses,0);resolvePunch(p,f,1000,()=>0);assert.equal(p.wins,1)});
test('upgrade budget',()=>{const p={points:5,strength:1};assert.equal(upgrade(p,'strength'),true);assert.equal(p.points,0);assert.equal(upgrade(p,'strength'),false)});
test('opponent strength increases damage',()=>{const p={wins:10,losses:0,points:0,strength:1,speed:1,accuracy:1};const f=newFight(p,()=>0);assert.equal(resolvePunch(p,f,0,()=>0).counter,23)});


test('speed reduces cooldown with a hard lower bound',()=>{assert.equal(cooldown(1),645);assert.ok(cooldown(5)<cooldown(1));assert.equal(cooldown(100),120)});
test('power increases successful punch damage',()=>{const make=strength=>({points:0,wins:0,losses:0,strength,speed:1,accuracy:1});const low=make(1),high=make(4);const a=newFight(low,()=>0),b=newFight(high,()=>0);resolvePunch(low,a,0,()=>0);resolvePunch(high,b,0,()=>0);assert.equal(a.opponentHealth,93);assert.equal(b.opponentHealth,87)});
test('accuracy improves hit probability at the same random roll',()=>{const make=accuracy=>({points:0,wins:0,losses:0,strength:1,speed:1,accuracy});const low=make(1),high=make(5);const a=newFight(low,()=>0),b=newFight(high,()=>0);resolvePunch(low,a,0,()=>0.7);resolvePunch(high,b,0,()=>0.7);assert.equal(a.opponentHealth,100);assert.equal(b.opponentHealth,90)});
test('invalid saved stats reset safely and duplicate fighters are separated',()=>{const p=restoreProgress({points:-1,wins:-4,round:0,strength:-9,speed:1.5,accuracy:999,me:'hector',enemy:'hector'},[{id:'hector'},{id:'erasmo'}]);assert.equal(p.points,0);assert.equal(p.wins,0);assert.equal(p.round,1);assert.equal(p.strength,1);assert.equal(p.speed,1);assert.equal(p.accuracy,1);assert.equal(p.enemy,'erasmo')});

test('max-level upgrades preserve points and survive a save round trip', () => {
  const roster = [{id:'hector'}, {id:'erasmo'}];
  for (const stat of ['strength', 'speed', 'accuracy']) {
    const progress = restoreProgress({points: 1000, [stat]: 99}, roster);
    assert.equal(upgradeCost(progress, stat), 495);
    assert.equal(upgrade(progress, stat), true);
    assert.equal(upgradeCost(progress, stat), null);
    assert.equal(upgrade(progress, stat), false);
    assert.equal(progress.points, 505);
    assert.equal(restoreProgress(JSON.parse(JSON.stringify(progress)), roster)[stat], 100);
  }
});

test('fight rewards and tallies remain valid at the saved progress limit', () => {
  const roster = [{id:'hector'}, {id:'erasmo'}];
  const limit = 1_000_000;
  const winning = restoreProgress({points:limit-1,wins:limit,round:limit-1}, roster);
  const winningFight = newFight(winning, () => 0);
  winningFight.opponentHealth = 1;
  resolvePunch(winning, winningFight, 0, () => 0);
  assert.equal(winningFight.result, 'win');
  assert.equal(winning.points, limit);
  assert.equal(winning.wins, limit);
  advanceRound(winning);
  advanceRound(winning);
  assert.equal(winning.round, limit);
  assert.deepEqual(restoreProgress(winning, roster), winning);

  const losing = restoreProgress({losses:limit}, roster);
  const losingFight = newFight(losing, () => 0);
  losingFight.health = 1;
  resolvePunch(losing, losingFight, 0, () => 0);
  assert.equal(losingFight.result, 'loss');
  assert.equal(losing.losses, limit);
  assert.deepEqual(restoreProgress(losing, roster), losing);
});
