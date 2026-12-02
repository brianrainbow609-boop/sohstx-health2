import { bindTouchControls } from '/games/shared/touch-controls.mjs';
import { sites, regionAt, regions } from './world.mjs';
import { SAVE_KEY, GOODS, PHASES, SPELLS, newGame, migrate, day, phase, lowTide, squall,
  cast, step, describe, interact, objective, nearSite } from './model.mjs';
import { makeRenderer, drawChart } from './renderer.mjs';
import { makeSound } from './sound.mjs';

const $=id=>document.getElementById(id);
const scene=$('scene'), chart=$('chart-dialog');
const keys=new Set();
const motions={
  arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0],
  arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1]
};
const statKeys=['food','water','shelter','vitality'];
const goodLabels=['Breadfruit','Spring water','Driftwood','Basalt','Reef fish','Brass lens','Tideglass'];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const render=makeRenderer(scene,()=>reduced.matches);
const playSound=makeSound();
let state=newGame(), sprint=false, toastTimer, journalSignature;
try { state=migrate(SohStxStorage.read(localStorage,SAVE_KEY)); } catch {}
const save=()=>{ try { SohStxStorage.write(localStorage,SAVE_KEY,state); } catch {} };
const canMove=()=>state.mode==='expedition'&&!state.paused&&!state.ended&&!chart.open;

const touch=bindTouchControls($('controls'),{
  enabled:canMove,
  onAction(action) {
    if(action==='interact') useSite();
    else { sprint=!sprint; update(); }
  }
});
function clearInput() { keys.clear(); touch.reset(); sprint=false; }
function announce(message) {
  clearTimeout(toastTimer);
  $('toast').textContent=message;
  toastTimer=setTimeout(()=>$('toast').textContent='',4200);
}
function useSite() {
  if(!canMove()) return;
  const previous=state.beacon, site=nearSite(state);
  const message=interact(state);
  if(!message){announce(describe(state).detail);return;}
  const building=['lodge','ford'].includes(site.id);
  playSound(!previous&&state.beacon?'beacon':building?'build':'gather',state.mute);
  announce(message);
  save();
  update();
}
function changeMode(mode) {
  state.mode=mode;
  clearInput();
  save();
  update();
}
function togglePause() {
  state.paused=!state.paused;
  clearInput();
  save();
  update();
}

for(const key of statKeys){
  const item=document.createElement('div');
  item.className='stat';
  const name=document.createElement('label'), number=document.createElement('strong'), meter=document.createElement('meter');
  name.textContent=key[0].toUpperCase()+key.slice(1);name.htmlFor=key+'-meter';
  number.id=key;
  meter.id=key+'-meter';meter.min=0;meter.max=100;meter.low=25;meter.optimum=100;
  item.append(name,number,meter);
  $('stats').append(item);
}
GOODS.forEach((key,index)=>{
  const item=document.createElement('div'),label=document.createElement('span'),amount=document.createElement('b');
  item.className='good';label.textContent=goodLabels[index];amount.id='pack-'+key;
  item.append(label,amount);$('pack').append(item);
});
SPELLS.forEach((spell,index)=>{
  const b=document.createElement('button'),detail=document.createElement('small');
  b.type='button'; b.textContent=spell.icon+' '+spell.name;
  detail.textContent=spell.cost+' energy · '+spell.detail;
  b.append(detail);
  b.onclick=()=>{
    if(!cast(state,index))return;
    playSound('power',state.mute);announce(spell.name+' reaches the island.');save();update();
  };
  $('powers').append(b);
});

function update(){
  const camp=state.mode==='camp';
  document.body.dataset.mode=state.mode;
  $('camp').setAttribute('aria-pressed',String(camp));
  $('expedition').setAttribute('aria-pressed',String(!camp));
  $('controls').hidden=camp||state.ended;
  $('pack-panel').hidden=camp;
  $('goal-label').textContent=camp?'Camp objective':'Expedition objective';
  [$('goal').textContent,$('goal-detail').textContent]=objective(state);
  $('day').textContent='Day '+day(state);
  $('phase').textContent=PHASES[phase(state)];
  $('tide').textContent=lowTide(state)?'Low tide':'High tide';
  const forecast=squall(state)?'Reef squall':day(state)%3===2&&phase(state)>=2&&!state.won?'Squall at dawn':'';
  const power=state.effect<0?'':SPELLS[state.effect].name+' · '+Math.ceil(state.until-state.time)+'s';
  $('weather').textContent=[forecast,power].filter(Boolean).join(' / ')||'Clear skies';
  $('region').textContent=camp?'Island overview':regionAt(state.player.x,state.player.y);
  $('discovery').textContent=state.discovered.length+' / '+regions.length+' charted';
  $('charge').textContent=Math.floor(state.energy)+' / 6 energy';
  $('stamina').textContent=Math.round(state.player.stamina)+'% stamina';
  $('crew').textContent=state.ended?'Camp dispersed':'15 islanders · 2 dogs';
  for(const k of statKeys){$(k).textContent=Math.round(state[k]);$(k+'-meter').value=state[k];}
  for(const k of GOODS) $('pack-'+k).textContent=state.pack[k];
  const action=describe(state);
  $('interact').textContent=action.label;
  $('interact').setAttribute('aria-disabled',String(!!action.locked||!canMove()));
  $('action-detail').textContent=action.detail;
  $('sprint').setAttribute('aria-pressed',String(sprint));
  $('paused-banner').hidden=!state.paused;
  $('pause').textContent=state.paused?'Resume':'Pause';
  $('pause').setAttribute('aria-pressed',String(state.paused));
  $('pause').disabled=state.ended;
  $('speed').textContent=(camp?state.speed:1)+'×';
  $('speed').title=camp?'Change camp speed':'Switch to Camp for simulation speeds';
  $('speed').disabled=state.ended||!camp;
  $('sound').textContent=state.mute?'Sound off':'Sound on';
  $('sound').setAttribute('aria-pressed',String(!state.mute));
  $('restart').hidden=!state.ended;
  for(const b of document.querySelectorAll('[data-step],#guide-action')) b.disabled=!canMove();
  [...$('powers').children].forEach((button,i)=>{
    button.disabled=state.ended||state.paused||state.energy<SPELLS[i].cost;
  });
  const signature=state.logs.join('\n');
  if(signature!==journalSignature){
    $('journal').replaceChildren(...state.logs.map(text=>Object.assign(document.createElement('li'),{textContent:text})));
    journalSignature=signature;
  }
}
$('expedition').onclick=()=>changeMode('expedition');
$('camp').onclick=()=>changeMode('camp');
$('pause').onclick=togglePause;
$('speed').onclick=()=>{state.speed=state.speed===4?1:state.speed*2;save();update();};
$('sound').onclick=()=>{state.mute=!state.mute;playSound('gather',state.mute);save();update();};
$('restart').onclick=()=>{state=newGame();clearInput();save();update();scene.focus();};
$('chart').onclick=()=>{
  clearInput();
  drawChart($('chart-map'),state);
  $('chart-list').replaceChildren(...sites.map(site=>{
    const distance=Math.round(Math.hypot(state.player.x-site.x,state.player.y-site.y)/10);
    return Object.assign(document.createElement('li'),{textContent:site.name+' · '+distance+' m'});
  }));
  chart.showModal();
  update();
};
chart.addEventListener('close',()=>{update();$('chart').focus();});
$('guide-action').onclick=()=>{
  useSite();
  $('position').textContent=state.logs[0]+' '+describe(state).detail;
};
for(const button of document.querySelectorAll('[data-step]')) button.onclick=()=>{
  if(!canMove())return;
  const [x,y]=button.dataset.step.split(',').map(Number);
  for(let i=0;i<12;i++) step(state,1/60,{x,y});
  const [nearest]=sites.map(site=>{
    const dx=site.x-state.player.x,dy=site.y-state.player.y;
    return {site,distance:Math.hypot(dx,dy),heading:Math.abs(dx)>Math.abs(dy)?dx>0?'east':'west':dy>0?'south':'north'};
  }).sort((a,b)=>a.distance-b.distance);
  $('position').textContent=regionAt(state.player.x,state.player.y)+'. '+nearest.site.name+' '+Math.round(nearest.distance/10)+' m '+nearest.heading+'. '+describe(state).detail;
  save();update();
};
window.addEventListener('keydown',event=>{
  if(chart.open||event.ctrlKey||event.metaKey||event.altKey) return;
  const k=event.key.toLowerCase();
  if(k==='escape'&&!state.ended){event.preventDefault();if(!event.repeat)togglePause();return;}
  if(!canMove()||event.target.closest?.('button,a,summary,input,select,textarea')) return;
  if(Object.hasOwn(motions,k)||k==='shift'||k==='e'){
    event.preventDefault();
    if(k==='e'){if(!event.repeat)useSite();}
    else keys.add(k);
  }
});
window.addEventListener('keyup',event=>keys.delete(event.key.toLowerCase()));
scene.addEventListener('pointerdown',()=>scene.focus({preventScroll:true}));
document.addEventListener('focusin',event=>{
  if(event.target!==scene) keys.clear();
});
window.addEventListener('blur',clearInput);
window.addEventListener('pagehide',save);
document.addEventListener('visibilitychange',()=>{
  accumulated=0;
  if(document.hidden){clearInput();save();}
});
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});

let last=performance.now(), accumulated=0, sinceUi=0, sinceSave=0, sincePaint=0;
let lastPaint='';
const fixed=1/60;
function loop(now){
  const real=Math.min(.1,(now-last)/1000);
  last=now;
  if(!document.hidden){
    const input={...touch.movement};
    if(!input.x&&!input.y) for(const k of keys){
      const direction=motions[k];
      if(direction){input.x+=direction[0];input.y+=direction[1];}
    }
    accumulated+=chart.open?0:real*(state.mode==='camp'?state.speed:1);
    while(accumulated>=fixed){
      const active=!state.ended;
      step(state,fixed,input,sprint||keys.has('shift'));
      if(active&&state.ended){clearInput();save();update();}
      accumulated-=fixed;
    }
    sincePaint+=real;
    const paint=[state.time,state.mode,scene.width,scene.height,reduced.matches].join('/');
    if(paint!==lastPaint&&sincePaint>=1/31){
      render(state,reduced.matches?0:state.time,canMove()&&Math.hypot(input.x,input.y)>.06);
      sincePaint=0;
      lastPaint=paint;
    }
    sinceUi+=real;
    if(sinceUi>=.16){update();sinceUi=0;}
    sinceSave+=real;
    if(sinceSave>=3){save();sinceSave=0;}
  }
  requestAnimationFrame(loop);
}
update();
requestAnimationFrame(loop);
