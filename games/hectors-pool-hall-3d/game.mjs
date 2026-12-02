import {DIFFICULTIES} from '../hectors-pool-hall/opponent.mjs';
import {BALL_RADIUS, TABLE} from '../hectors-pool-hall/pool.mjs';
import {cutthroatGroup} from '../hectors-pool-hall/arcade-rules.mjs';
import {MODES, PLAYERS, OPPONENTS, SAVE, TICK, newMatch, readSave, place, startShot, computerShot, tick} from './model.mjs';
import {renderer, trajectory} from './renderer.mjs';

const $=id=>document.getElementById(id);
const table=$('table'), camera=$('camera'), power=$('power'), call=$('call');
const mode=$('mode'), opponent=$('opponent'), difficulty=$('difficulty');
for (const [value,name] of Object.entries(MODES)) mode.add(new Option(name,value));
OPPONENTS.forEach((name,i)=>opponent.add(new Option(name,i)));
DIFFICULTIES.forEach(({name},i)=>difficulty.add(new Option(name,i)));
let saved;
try { saved=readSave(localStorage.getItem(SAVE)); } catch {}
let match=saved?.match ?? newMatch('8-ball');
mode.value=match.mode;
opponent.value=match.opponent;
difficulty.value=match.difficulty;
camera.value=saved?.camera ?? 'hall';
power.value=saved?.power ?? 85;
call.value=saved?.calledPocket ?? 0;
let angle=0, dirty=true, pointer=null, aiAt=null;
const cue=()=>match.balls[0];
const view=renderer($('scene'),table,fallback=>{
  $('fallback').hidden=!fallback;
  camera.disabled=fallback;
  $('stage').dataset.renderer=fallback?'2d':'webgl';
  dirty=true;
});
new ResizeObserver(()=>{dirty=true;}).observe(table);

function save() {
  try {
    localStorage.setItem(SAVE,JSON.stringify({version:1,match,camera:camera.value,
      power:Number(power.value),calledPocket:Number(call.value)}));
  } catch {}
}
const canAim=()=>match.turn==='player' && !match.shot && !match.hand;
const playerName=player=>player==='player'?'You':player==='computer2'?'Opponent 2':OPPONENTS[match.opponent];

function update() {
  $('match-label').textContent=MODES[match.mode]+(match.mode==='practice'?'':' / '+OPPONENTS[match.opponent]);
  $('turn').textContent=match.shot?'Balls moving':match.turn==='over'?'Rack complete':
    match.hand && match.turn==='player'?'Ball in hand':match.turn==='player'?'Your shot':playerName(match.turn)+' to shoot';
  $('score').textContent=match.mode==='cutthroat'?
    PLAYERS.map(p=>playerName(p)+' '+match.balls.filter(b=>b.active && cutthroatGroup(b.number)===p).length).join(' / '):
    PLAYERS.slice(0,match.mode==='practice'?1:2).map(p=>playerName(p)+' '+match.scores[p]+(match.groups[p]?' ('+match.groups[p]+')':'')).join(' / ');
  $('status').textContent=match.hand && match.turn==='player'?match.message+' Tap a clear spot to place the cue ball.':match.message;
  $('call-wrap').hidden=match.mode!=='10-ball';
  for (const control of [$('shoot'),$('left'),$('right'),power,call]) control.disabled=!canAim();
  $('power-value').value=power.value+'%';
  dirty=true;
}

function fire() {
  if (!canAim()) return;
  const ball=cue();
  const aim={x:ball.x+Math.cos(angle)*100,y:ball.y+Math.sin(angle)*100};
  if (startShot(match,aim,Number(power.value)/100,Number(call.value))) {
    pointer=null;
    update();
    save();
  }
}
function aimAt(event) {
  const p=view.pick(event,camera.value,BALL_RADIUS);
  const x=p.x-cue().x,y=p.y-cue().y;
  if (Math.hypot(x,y)>8) angle=Math.atan2(y,x);
  dirty=true;
}
function placeAt(point) {
  if (place(match,point)) {
    update();
    save();
  } else $('status').textContent='Choose a clear spot on the felt.';
}
table.addEventListener('pointerdown',event=>{
  if (event.button!==0 || pointer!==null || match.turn!=='player' || match.shot) return;
  if (match.hand) {
    const p=view.pick(event,camera.value,0);
    if (p.x>=TABLE.left && p.x<=TABLE.right && p.y>=TABLE.top && p.y<=TABLE.bottom) placeAt(p);
    return;
  }
  table.setPointerCapture(event.pointerId);
  pointer=event.pointerId;
  aimAt(event);
});
table.addEventListener('pointermove',event=>{if (canAim() && pointer===event.pointerId) aimAt(event);});
for (const type of ['pointerup','pointercancel','lostpointercapture'])
  table.addEventListener(type,event=>{if (pointer===event.pointerId) pointer=null;});

function nudge(direction) {
  if (canAim()) {angle+=direction*.012;dirty=true;}
}
table.addEventListener('keydown',event=>{
  if (event.code==='Space') {event.preventDefault();fire();}
  if (['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(event.key)) {
    event.preventDefault();
    nudge(['ArrowRight','ArrowDown'].includes(event.key)?1:-1);
  }
  if (event.key==='Enter' && match.turn==='player' && match.hand) {
    event.preventDefault();
    const spots=[{x:250,y:280}];
    for (let y=TABLE.top+BALL_RADIUS;y<=TABLE.bottom-BALL_RADIUS;y+=24)
      for (let x=TABLE.left+BALL_RADIUS;x<=TABLE.right-BALL_RADIUS;x+=24) spots.push({x,y});
    const point=spots.find(spot=>place(match,spot));
    if (point) {update();save();}
  }
});
$('shoot').onclick=fire;
$('left').onclick=()=>nudge(-1);
$('right').onclick=()=>nudge(1);
for (const item of [camera,power,call]) item.addEventListener('input',()=>{update();save();});
$('rack').addEventListener('submit',event=>{
  event.preventDefault();
  match=newMatch(mode.value,Number(opponent.value),Number(difficulty.value));
  pointer=null;
  aiAt=null;
  angle=0;
  call.value=0;
  update();
  save();
});
window.addEventListener('pagehide',save);
document.addEventListener('visibilitychange',()=>{if (document.hidden) save();});

let previous, elapsed=0;
function frame(now) {
  elapsed+=Math.min(100,now-(previous ?? now));
  previous=now;
  while (elapsed>=TICK) {
    elapsed-=TICK;
    if (match.shot) {
      dirty=true;
      if (tick(match)) {update();save();}
    }
  }
  if (!match.shot && PLAYERS.slice(1).includes(match.turn)) {
    aiAt ??= now+650;
    if (now>=aiAt) {
      computerShot(match);
      aiAt=null;
      update();
      save();
    }
  } else aiAt=null;
  if (dirty) {
    view.draw(camera.value,match.balls.filter(b=>b.active),canAim()?trajectory(cue(),angle,match.balls):null,
      Number(power.value),match.mode==='10-ball'?(match.shot?.calledPocket ?? Number(call.value)):null);
    dirty=false;
  }
  requestAnimationFrame(frame);
}
update();
save();
requestAnimationFrame(frame);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
