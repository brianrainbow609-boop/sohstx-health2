import assert from 'node:assert/strict';
import test from 'node:test';
import * as arena from './arena.mjs';

const roster = [{id:'hector'}, {id:'erasmo'}];
const profile = () => arena.migrate({me:1, enemy:0, round:12, wins:7, points:44}, roster);
const tick = (run, count, input = {}) => {
  for (let i = 0; i < count; i++) arena.step(run, input);
};

test('legacy migration preserves fighter identities, balance, and record', () => {
  const saved = profile();
  assert.equal(saved.me, 'erasmo');
  assert.equal(saved.enemy, 'hector');
  assert.equal(saved.round, 12);
  assert.equal(saved.points, 44);
  assert.equal(saved.wins, 7);
  assert.equal(saved.wave, 1);
  assert.deepEqual(arena.migrate(saved, roster), saved);
});

test('joystick stays neutral near center and clamps diagonals', () => {
  assert.deepEqual(arena.stick(2, 3, 40), {x:0,y:0});
  const aim = arena.stick(100, -100, 40);
  assert.ok(Math.abs(Math.hypot(aim.x, aim.y) - 1) < 1e-9);
  assert.ok(aim.x > 0 && aim.y < 0);
});

test('fixed ticks are deterministic and keep fighters within arena collision bounds', () => {
  const a = arena.createRun(profile());
  const b = arena.createRun(profile());
  tick(a, 105, {x:-1,y:-1});
  tick(b, 105, {x:-1,y:-1});
  assert.deepEqual(a,b);
  assert.ok(a.player.x >= 40 && a.player.y >= 52);
  assert.ok(a.player.x < 120);
});

test('combos reward each connected strike, and whiffs do not score', () => {
  const run = arena.createRun(profile());
  const enemy = run.enemies[0];
  tick(run, 25, {strike:true});
  assert.equal(run.hits, 0);
  enemy.x = run.player.x + 34;
  enemy.y = run.player.y;
  enemy.hp = 500;
  enemy.stun = 120;
  tick(run, 64, {strike:true});
  assert.ok(run.combo >= 2);
  assert.ok(run.score > 0);
  assert.ok(enemy.hp < 500);
});

test('guard softens frontal hits and a dodge avoids damage', () => {
  function setup() {
    const run = arena.createRun(profile());
    const enemy = run.enemies[0];
    enemy.x = run.player.x + 32;
    enemy.y = run.player.y;
    enemy.tell = 1;
    enemy.angle = Math.PI;
    return run;
  }
  const open = setup(), guard = setup(), dodge = setup();
  tick(open, 1);
  tick(guard, 1, {guard:true});
  tick(dodge, 1, {dodge:true});
  assert.ok(open.player.hp < guard.player.hp);
  assert.ok(open.player.stun > guard.player.stun);
  assert.equal(dodge.player.hp, 100);
});

test('every fifth wave introduces a boss and settlement is idempotent', () => {
  const saved = {...profile(), wave:5};
  const run = arena.createRun(saved);
  assert.ok(run.enemies.some(enemy => enemy.kind === 'boss'));
  run.result = 'win';
  arena.settle(saved, run);
  arena.settle(saved, run);
  assert.equal(saved.wave, 6);
  assert.equal(saved.wins, 8);
  assert.ok(saved.points > 44);
});

test('the Tire Demon follows its directional warning with a close-range stomp', () => {
  const run = arena.createRun({...profile(),wave:10});
  const boss = run.enemies[0];
  assert.equal(boss.title,'Tire Demon');
  boss.x=run.player.x+49;
  boss.y=run.player.y;
  boss.swings=1;
  boss.cooldown=0;
  tick(run,1);
  assert.equal(boss.move,'stomp');
  assert.ok(boss.tell>30);
  boss.angle=0;
  boss.tell=1;
  tick(run,1);
  assert.ok(run.player.hp<100,'stomp hits even behind the boss');
});

test('movement cannot enter a tire stack collision radius', () => {
  const run = arena.createRun(profile());
  const stack = arena.obstacles[0];
  run.player.x=stack.x;
  run.player.y=stack.y+90;
  tick(run,25,{y:-1});
  assert.ok(Math.hypot(run.player.x-stack.x,run.player.y-stack.y)>=stack.r+run.player.r-1e-8);
});
