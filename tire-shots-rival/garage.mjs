import { TICK, createRun, migrate, settle, step, stick } from './arena.mjs';
import { upgrade, upgradeCost } from './combat.mjs';
import { createPainter } from './garage-art.mjs';
import { drawMotion, motionFrame, motions } from './motion.mjs';

const get = id => document.getElementById(id);
const key = 'tireShotsRival';
const arena = get('arena');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const paint = createPainter(arena);
const held = new Set();
const pointers = new Map();
const buttons = [...document.querySelectorAll('[data-action]')];
const stats = new Map();
const directions = {KeyW:[0,-1],ArrowUp:[0,-1],KeyS:[0,1],ArrowDown:[0,1],
  KeyA:[-1,0],ArrowLeft:[-1,0],KeyD:[1,0],ArrowRight:[1,0]};
const actions = {KeyJ:'strike',Space:'strike',KeyK:'guard',KeyL:'dodge',ShiftLeft:'dodge',ShiftRight:'dodge'};
const statNames = {strength:'Power',speed:'Speed',accuracy:'Reach'};
let roster, profile, run, mode='loading', joystick=null, dodgeQueued=false, strikeQueued=false;
let axis={x:0,y:0}, previous, elapsed=0, audio, motionImage, motionAt=0, guardTicks=0;

function save() {
  try { SohStxStorage.write(localStorage,key,profile); }
  catch { get('storage').textContent='Device storage is unavailable. Progress lasts for this session.'; }
}

function resetInput() {
  held.clear();
  pointers.clear();
  joystick=null;
  dodgeQueued=false;
  strikeQueued=false;
  guardTicks=0;
  axis={x:0,y:0};
  get('stick').firstElementChild.style.transform='';
  for(const button of buttons) button.dataset.held='false';
}

function input() {
  let x=axis.x, y=axis.y;
  const state={dodge:dodgeQueued,guard:guardTicks>0};
  guardTicks=Math.max(0,guardTicks-1);
  dodgeQueued=false;
  for(const code of held) {
    const vector=directions[code];
    if(vector) { x+=vector[0]; y+=vector[1]; }
    if(actions[code]) state[actions[code]]=true;
  }
  for(const action of pointers.values()) state[action]=true;
  return {...state,x,y};
}

function activateAudio() {
  if(profile.muted || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    audio.resume().catch(()=>{});
  } catch { /* Sound is optional. */ }
}

function sound(type) {
  if(profile.muted || audio?.state!=='running') return;
  const notes={hit:[190,70],ko:[380,110],block:[530,230],hurt:[100,42],dash:[260,130],warning:[310,540]};
  const [high,low]=notes[type];
  const oscillator=audio.createOscillator();
  const gain=audio.createGain();
  const now=audio.currentTime;
  oscillator.type=type==='block'?'triangle':'sine';
  oscillator.frequency.setValueAtTime(high,now);
  oscillator.frequency.exponentialRampToValueAtTime(low,now+.12);
  gain.gain.setValueAtTime(.105,now);
  gain.gain.exponentialRampToValueAtTime(.001,now+.15);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now+.16);
}

function readout() {
  const health=Math.ceil(run.player.hp), stamina=Math.floor(run.player.stamina);
  get('health').value=health;
  get('health-number').textContent=health;
  get('stamina').value=stamina;
  get('wave').textContent=(run.wave%5===0?'Boss ':'Wave ')+String(run.wave).padStart(2,'0');
  get('score').textContent=String(run.score).padStart(5,'0');
  get('combo').hidden=run.combo<2;
  get('combo').textContent=run.combo+'× combo';
}

function locker() {
  get('record').textContent=profile.points+' parts · '+profile.wins+' W / '+profile.losses+' L · Best '+profile.best;
  get('sound').textContent=profile.muted?'Sound off':'Sound on';
  get('sound').setAttribute('aria-pressed',String(!profile.muted));
  for(const [stat,{label,button}] of stats) {
    const cost=upgradeCost(profile,stat);
    label.textContent=statNames[stat]+' Lv '+profile[stat];
    button.textContent=cost===null?'Max level':cost+' parts';
    button.setAttribute('aria-label',cost===null?statNames[stat]+' at max level':'Upgrade '+statNames[stat]+' for '+cost+' parts');
    button.disabled=cost===null||profile.points<cost;
  }
}

function poseFrom(id,hueOffset) {
  let hue=hueOffset;
  for(const char of id) hue=(hue*31+char.codePointAt(0))%360;
  return 'hsl('+hue+' 58% 65%)';
}

function makeRun() {
  run=createRun(profile);
  run.player.trim=poseFrom(profile.me,47);
  run.enemies[0].trim=poseFrom(profile.enemy,107);
  readout();
}

function overlay(tag,title,copy,action,focus=false) {
  get('tag').textContent=tag;
  get('headline').textContent=title;
  get('brief').textContent=copy;
  get('start').textContent=action;
  get('overlay').hidden=false;
  get('announce').textContent=title+' '+copy;
  if(focus) get('start').focus({preventScroll:true});
}

function ready() {
  mode='ready';
  get('pause').disabled=true;
  makeRun();
  overlay('SHIFT BRIEFING','Clock in.','Clear the bay. Orange warnings mark incoming attacks. Guard, dodge or interrupt the swing.','Start wave '+profile.wave);
}

function pause(focus=true) {
  if(mode!=='playing') return;
  mode='paused';
  resetInput();
  get('pause').disabled=true;
  overlay('BREAK TIME','Shift paused.','Resume when you’re ready.','Resume',focus);
}

function startFight() {
  if(!profile) return;
  if(mode!=='paused') makeRun();
  resetInput();
  activateAudio();
  mode='playing';
  elapsed=0;
  get('pause').disabled=false;
  get('overlay').hidden=true;
  arena.focus({preventScroll:true});
  const boss=run.enemies[0].title;
  get('announce').textContent=boss?'Boss wave '+run.wave+'. '+boss+' enters the bay.':'Wave '+run.wave+' started.';
}

function finish() {
  mode='result';
  resetInput();
  get('pause').disabled=true;
  const before=profile.points;
  settle(profile,run);
  save();
  locker();
  const victory=run.result==='win';
  overlay('SHIFT REPORT',victory?'Bay cleared.':'Down for the count.',
    'Score '+run.score+' · +'+(profile.points-before)+' parts',
    victory?'Start wave '+profile.wave:'Retry wave '+profile.wave,true);
}

function bindArena() {
  get('start').addEventListener('click',startFight);
  get('pause').addEventListener('click',()=>pause());
  get('sound').addEventListener('click',()=>{
    profile.muted=!profile.muted;
    activateAudio();
    locker();
    save();
  });
  document.addEventListener('keydown',event=>{
    if(event.code==='Escape' && mode==='playing') { pause(); return; }
    if(mode!=='playing'||event.altKey||event.metaKey||event.ctrlKey
      ||event.target.closest?.('button,select,input,a,summary')) return;
    if(!directions[event.code]&&!actions[event.code]) return;
    event.preventDefault();
    if(actions[event.code]==='dodge'&&!event.repeat) dodgeQueued=true;
    if(actions[event.code]==='strike'&&!event.repeat) strikeQueued=true;
    held.add(event.code);
  });
  document.addEventListener('keyup',event=>held.delete(event.code));
  addEventListener('blur',()=>pause(false));
  document.addEventListener('visibilitychange',()=>{ if(document.hidden) pause(false); });
  const pad=get('stick');
  function steer(event) {
    if(event.pointerId!==joystick) return;
    const box=pad.getBoundingClientRect();
    axis=stick(event.clientX-box.x-box.width/2,event.clientY-box.y-box.height/2,box.width/2);
    pad.firstElementChild.style.transform='translate('+axis.x*23+'px,'+axis.y*23+'px)';
  }
  pad.addEventListener('pointerdown',event=>{
    if(mode!=='playing'||joystick!==null) return;
    joystick=event.pointerId;
    pad.setPointerCapture(joystick);
    steer(event);
    event.preventDefault();
  });
  pad.addEventListener('pointermove',steer);
  const endSteer=event=>{
    if(joystick!==event.pointerId) return;
    joystick=null;
    axis={x:0,y:0};
    pad.firstElementChild.style.transform='';
  };
  for(const name of ['pointerup','pointercancel','lostpointercapture']) pad.addEventListener(name,endSteer);
  for(const button of buttons) {
    button.addEventListener('pointerdown',event=>{
      if(mode!=='playing') return;
      const action=button.dataset.action;
      pointers.set(event.pointerId,action);
      if(action==='dodge') dodgeQueued=true;
      if(action==='strike') strikeQueued=true;
      button.dataset.held='true';
      button.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    for(const name of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(name,event=>{
      pointers.delete(event.pointerId);
      button.dataset.held=String([...pointers.values()].includes(button.dataset.action));
    });
    button.addEventListener('click',event=>{
      if(event.detail===0 && mode==='playing') {
        if(button.dataset.action==='dodge') dodgeQueued=true;
        if(button.dataset.action==='strike') strikeQueued=true;
        if(button.dataset.action==='guard') guardTicks=18;
      }
    });
  }
}

function frame(time) {
  elapsed+=Math.min(100,time-(previous??time));
  previous=time;
  while(elapsed>=TICK) {
    elapsed-=TICK;
    if(mode==='playing') {
      const current=input();
      current.strike ||= strikeQueued;
      strikeQueued=false;
      step(run,current);
      if(run.events.length) {
        paint.addEffects(run);
        sound(run.events[0].type);
      }
      if(run.result) finish();
    }
  }
  readout();
  paint(run,reduced.matches);
  if(get('motion-panel').open && motionImage?.naturalWidth) {
    const action=get('motion-action').value;
    drawMotion(get('motion-preview'),motionImage,action,motionFrame(action,reduced.matches?0:time-motionAt));
  }
  requestAnimationFrame(frame);
}

function workshop() {
  const panel=get('motion-panel');
  const canvas=get('motion-preview');
  canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  motionImage=null;
  if(!panel.open) return;
  motionImage=new Image();
  motionImage.src='./roster/motion/'+encodeURIComponent(profile.me)+'.png';
  motionAt=performance.now();
  get('motion-download').href=motionImage.src;
  get('motion-download').download=profile.me+'-motions.png';
}

function loadout() {
  const makeOptions=entries=>entries.map(({id,label})=>new Option(label,id));
  get('fighter').replaceChildren(...makeOptions(roster));
  get('fighter').value=profile.me;
  get('rival').replaceChildren(...makeOptions(roster.filter(entry=>entry.id!==profile.me)));
  get('rival').value=profile.enemy;
  workshop();
}

function bindLocker() {
  for(const [stat,name] of Object.entries(statNames)) {
    const panel=document.createElement('div');
    const label=document.createElement('strong');
    const button=document.createElement('button');
    panel.className='stat';
    label.textContent=name;
    button.type='button';
    button.addEventListener('click',()=>{
      if(upgrade(profile,stat)) { save(); locker(); }
    });
    panel.append(label,button);
    get('stats').append(panel);
    stats.set(stat,{label,button});
  }
  for(const [id,stat] of [['fighter','me'],['rival','enemy']]) {
    get(id).disabled=false;
    get(id).addEventListener('change',event=>{
      const other=stat==='me'?'enemy':'me';
      if(event.target.value===profile[other]) profile[other]=profile[stat];
      profile[stat]=event.target.value;
      loadout();
      save();
      if(mode==='ready') makeRun();
    });
  }
  get('motion-action').replaceChildren(...Object.keys(motions).map(action=>new Option(action,action)));
  get('motion-action').value='walk';
  get('motion-action').addEventListener('change',()=>{ motionAt=performance.now(); });
  get('motion-replay').addEventListener('click',()=>{ motionAt=performance.now(); });
  get('motion-panel').addEventListener('toggle',workshop);
  if(location.hash==='#motion-panel') get('motion-panel').open=true;
  get('reset').addEventListener('click',()=>{
    if(!confirm('Reset all wins, losses, parts, upgrades and waves?')) return;
    resetInput();
    profile=migrate(null,roster);
    loadout();
    save();
    locker();
    ready();
  });
  get('reset').disabled=false;
  loadout();
}

async function boot() {
  try {
    const response=await fetch('./roster/index.json');
    if(!response.ok) throw Error('Roster unavailable');
    ({fighters:roster}=await response.json());
  } catch {
    overlay('CONNECTION','Garage unavailable.','The roster could not load.','Retry');
    get('start').disabled=false;
    get('start').onclick=()=>location.reload();
    return;
  }
  let saved;
  try { saved=SohStxStorage.read(localStorage,key); } catch { /* Invalid data uses defaults. */ }
  profile=migrate(saved,roster);
  bindArena();
  bindLocker();
  locker();
  ready();
  get('start').disabled=false;
  requestAnimationFrame(frame);
}

if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{
  get('storage').textContent='Offline setup is unavailable. Progress still saves when device storage is available.';
});
boot();
