import { advanceRound, restoreProgress } from './combat.mjs';

export const WIDTH = 720;
export const HEIGHT = 440;
export const TICK = 1000 / 60;
export const bounds = {left:40, right:680, top:52, bottom:396};
export const obstacles = [{x:180,y:135,r:31}, {x:540,y:305,r:31}];
const cap = 1_000_000;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const angleTo = (a,b) => Math.atan2(b.y-a.y,b.x-a.x);
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const facing = (angle, target, arc) => Math.cos(angle-target) >= Math.cos(arc);

export function migrate(saved, roster) {
  const read = (key, fallback) => Number.isSafeInteger(saved?.[key])
    && saved[key] >= fallback && saved[key] <= cap ? saved[key] : fallback;
  return {...restoreProgress(saved, roster), wave:read('wave',1), best:read('best',0),
    muted:saved?.muted === true};
}

export function stick(dx, dy, radius) {
  const magnitude = Math.hypot(dx,dy);
  if (magnitude <= radius * .16) return {x:0,y:0};
  const scale = Math.min(1,(magnitude/radius-.16)/.84)/magnitude;
  return {x:dx*scale,y:dy*scale};
}

export function createRun(profile) {
  const wave = profile.wave;
  const boss = wave % 5 === 0;
  const count = Math.min(5, 1 + Math.floor((wave-1)/2));
  const tier = Math.min(wave-1, 26);
  const enemies = Array.from({length:count}, (_, index) => {
    const kind = index === 0 && boss ? 'boss' : ['crew','runner','heavy'][(index+wave-1)%3];
    const [x,y] = [[530,220],[570,100],[444,345],[320,105],[640,210]][index];
    const hp = ({boss:125,crew:38,runner:31,heavy:58})[kind] + tier*3;
    const title = kind==='boss' ? (wave%10===0 ? 'Tire Demon' : 'The Foreman') : null;
    return {x,y,kind,title,hp,maxHp:hp,r:kind==='boss'?24:15,angle:Math.PI,tell:0,move:'swing',swings:0,
      stun:0, flash:0, cooldown:15+index*22, orbit:index%2?1:-1};
  });
  return {
    wave, enemies, tick:0, score:0, hits:0, combo:0, comboUntil:0, events:[],
    result:null, settled:false, dodged:false, tier, strength:profile.strength,
    speed:profile.speed, accuracy:profile.accuracy,
    player:{x:231,y:240,r:14,angle:0,hp:100, stamina:100, stun:0,flash:0,
      dash:0,dashAngle:0,attack:0,attackLength:0,guard:false, moving:false}
  };
}

export function attackRange(enemy) {
  if (enemy.move==='stomp') return 76;
  return enemy.kind==='boss'?86:enemy.kind==='heavy'?57:49;
}

function confine(actor) {
  actor.x = clamp(actor.x,bounds.left+actor.r,bounds.right-actor.r);
  actor.y = clamp(actor.y,bounds.top+actor.r,bounds.bottom-actor.r);
}

function move(actor, x, y) {
  actor.x += x;
  actor.y += y;
  for (const obstacle of obstacles) {
    const gap = distance(actor, obstacle);
    const radius = actor.r+obstacle.r;
    if (gap < radius) {
      const direction = gap ? angleTo(obstacle,actor) : 0;
      actor.x = obstacle.x + Math.cos(direction)*radius;
      actor.y = obstacle.y + Math.sin(direction)*radius;
    }
  }
  confine(actor);
}

function pushes(actor, angle, force) {
  move(actor, Math.cos(angle)*force, Math.sin(angle)*force);
}

function strike(run) {
  const p = run.player;
  for (const e of run.enemies) {
    if (e.hp <= 0 || distance(p,e) > 43 + e.r + Math.min(14, run.accuracy)
      || !facing(p.angle,angleTo(p,e),.96)) continue;
    run.hits++;
    run.combo++;
    run.comboUntil = run.tick+74;
    const finisher = run.combo % 3 === 0;
    const damage = Math.round(13 + 5*Math.sqrt(run.strength) + (finisher?10:0));
    e.hp = Math.max(0,e.hp-damage);
    e.flash = 8;
    e.stun = e.kind==='boss' ? 4 : finisher ? 20 : 12;
    if (e.kind !== 'boss') e.tell = 0;
    pushes(e,angleTo(p,e),finisher?18:6);
    run.score += 10 + run.combo*3 + (e.hp===0?65:0);
    run.events.push({type:e.hp===0?'ko':'hit',x:e.x,y:e.y,label:e.hp===0?'KO':String(damage)});
  }
}

function rival(run,e,index) {
  const p = run.player;
  if (e.flash) e.flash--;
  if (e.stun) { e.stun--; return; }
  const reach = attackRange(e);
  const gap = distance(e,p);
  if (e.tell) {
    if (--e.tell) return;
    e.cooldown = Math.max(22, 49-run.tier);
    const stomp = e.move==='stomp';
    e.move='swing';
    if (gap > reach || (!stomp && !facing(e.angle,angleTo(e,p),1.03)) || p.dash) return;
    const guarded = p.guard && p.stamina >= 8 && facing(p.angle,angleTo(p,e),1.22);
    const base = ({boss:23,heavy:17,crew:12,runner:9})[e.kind]+Math.floor(run.tier*.45);
    const damage = guarded ? Math.ceil(base*.16) : base+(stomp?7:0);
    p.hp = Math.max(0,p.hp-damage);
    p.stun = guarded?3:17;
    p.flash = 10;
    if (guarded) p.stamina = Math.max(0,p.stamina-15);
    else {
      p.attack = 0;
      run.combo = 0;
    }
    pushes(p,angleTo(e,p),guarded?5:14);
    run.events.push({type:guarded?'block':'hurt',x:p.x,y:p.y,label:guarded?'GUARD':String(damage)});
    return;
  }
  if (e.cooldown) e.cooldown--;
  e.angle = angleTo(e,p);
  if (gap < reach-5 && !e.cooldown && !run.enemies.some(other => other !== e && other.hp > 0 && other.tell > 5)) {
    const stomp = e.title==='Tire Demon' && e.swings%2===1;
    if (!stomp || gap < 70) {
      e.swings++;
      e.move=stomp?'stomp':'swing';
      e.tell = Math.max(15, (stomp?48:e.kind==='boss'?38:e.kind==='heavy'?34:27)-Math.floor(run.tier/2));
      run.events.push({type:'warning',x:e.x,y:e.y,label:''});
      return;
    }
  }
  const speed = ({boss:1.35,heavy:1.2,runner:2.65,crew:1.95})[e.kind]+run.tier*.029;
  const ob = obstacles.find(o => distance(e,o)<o.r+e.r+19 && facing(e.angle,angleTo(e,o),1.22));
  if (ob) pushes(e,angleTo(ob,e)+(index%2?1:-1)*1.2,speed);
  else if (gap > (e.title==='Tire Demon' && e.swings%2===1 ? 61 : reach-10)) pushes(e,e.angle,speed);
  else if (gap > e.r+p.r) pushes(e,e.angle+e.orbit*1.65,speed*.52);
}

function separate(a,b) {
  const overlap = a.r+b.r-distance(a,b);
  if (overlap <= 0) return;
  const direction = angleTo(a,b);
  pushes(a,direction+Math.PI,overlap*.5);
  pushes(b,direction,overlap*.5);
}

export function step(run, input = {}) {
  if (run.result) return;
  run.tick++;
  run.events = [];
  const p = run.player;
  if (run.tick > run.comboUntil) run.combo = 0;
  if (p.flash) p.flash--;
  if (p.stun) p.stun--;
  const x = input.x || 0, y = input.y || 0;
  const magnitude = Math.hypot(x,y);
  const nearest = run.enemies.filter(e=>e.hp>0).sort((a,b)=>distance(p,a)-distance(p,b))[0];
  const aim = magnitude > .08 ? Math.atan2(y,x) : nearest ? angleTo(p,nearest) : p.angle;
  if (input.dodge && !run.dodged && !p.dash && !p.stun && p.stamina >= 30) {
    p.dash = 14;
    p.dashAngle = magnitude>.08 ? aim : aim+Math.PI;
    p.stamina -= 30;
    p.attack = 0;
    run.events.push({type:'dash',x:p.x,y:p.y,label:''});
  }
  run.dodged = Boolean(input.dodge);
  p.guard = Boolean(input.guard && !p.attack && !p.dash && !p.stun && p.stamina >= 8);
  if (!p.attack && !p.dash && !p.stun) p.angle = aim;
  if (input.strike && !p.attack && !p.guard && !p.dash && !p.stun) {
    p.attack = p.attackLength = Math.max(13,26-Math.floor(3*Math.sqrt(run.speed)));
  }
  p.moving = !p.stun && (p.dash > 0 || magnitude > .08);
  if (p.dash) pushes(p,p.dashAngle,7.4);
  else if (!p.stun) {
    const speed = (3.75 + .23*Math.sqrt(run.speed))*(p.guard?.5:p.attack?.62:1);
    move(p,x*speed/Math.max(1,magnitude),y*speed/Math.max(1,magnitude));
  }
  if (p.attack && --p.attack === p.attackLength-6) strike(run);
  if (!p.guard && !p.dash) p.stamina = Math.min(100,p.stamina+.77);
  run.enemies.forEach((e,i) => { if (e.hp>0 && p.hp>0) rival(run,e,i); });
  for (const [index,e] of run.enemies.entries()) {
    if (!e.hp) continue;
    separate(p,e);
    for (const other of run.enemies.slice(index+1)) if (other.hp) separate(e,other);
  }
  if (p.dash) p.dash--;
  if (p.hp <= 0) run.result = 'loss';
  else if (run.enemies.every(e=>!e.hp)) run.result = 'win';
}

export function settle(profile, run) {
  if (!run.result || run.settled) return false;
  run.settled = true;
  const win = run.result === 'win';
  profile[win?'wins':'losses'] = Math.min(cap, profile[win?'wins':'losses']+1);
  profile.best = Math.min(cap, Math.max(profile.best, run.score));
  profile.points = Math.min(cap, profile.points + run.hits*2 + (win ? 15 + run.wave*2 : 0));
  if (win) profile.wave = Math.min(cap, profile.wave+1);
  advanceRound(profile);
  return true;
}
