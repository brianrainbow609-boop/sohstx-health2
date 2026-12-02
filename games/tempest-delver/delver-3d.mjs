import { bindTouchControls } from '../shared/touch-controls.mjs';
import { floorPlan, findPath, move, restorePose } from './delver-model.mjs';
import { createRenderer } from './delver-renderer.mjs';

const keys = new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE','Enter','Digit1','Digit2','Digit3','Digit4','Digit5']);
const attacks = ['strike','blade','feed','guard','potion'];
const captions = {fight:'Monster den',cache:'Treasure vault',altar:'Spirit spring',shop:'Forge',boss:'Guardian gate'};
const get = id => document.getElementById(id);
const yawTo = (dx,dz) => Math.atan2(dx,-dz);

export function dungeon3D(api) {
  const canvas=get('first-person'), controls=get('delver-3d-touch'), hint=get('delver-hint');
  const down=new Set();
  let renderer, active=false, floor, pose, run, stamp, path=[], travel, hit, frame, last, drag, dirty=false;
  let savedAt=0, paintedAt=0, caption='';
  const roaming=()=>run?.mode==='route';
  const combat=()=>['fight','boss'].includes(run?.mode);
  const enabled=()=>active && !document.hidden && !document.querySelector('dialog[open]');
  const touch=bindTouchControls(controls,{
    enabled,
    onAction(action) {
      if (action==='use') interact();
      if (action==='strike') attack('strike');
      if (action==='left' || action==='right') turn(action==='left'?-.11:.11);
    }
  });

  function persist() {
    if (!dirty || !roaming()) return;
    run.delver3d={...pose};
    dirty=false;
    savedAt=performance.now();
    api.persist();
  }
  function resetTouch() {
    down.clear();
    touch.reset();
    drag=null;
    persist();
  }
  function nearby(radius=.86) {
    return floor?.doors.find(d=>Math.hypot(d.x+.5-pose.x,d.z+.5-pose.z)<radius);
  }
  function interact() {
    if (!enabled() || !roaming()) return;
    const door=nearby();
    if (door) enter(door);
  }
  function enter(door) {
    path=[];
    travel=null;
    dirty=false;
    api.enter(door.kind);
  }
  function turn(angle) {
    if (!roaming()) return;
    path=[];
    travel=null;
    pose.yaw=(pose.yaw+angle)%(Math.PI*2);
    dirty=true;
  }
  function go(kind) {
    if (!roaming()) return;
    travel=floor.doors.find(d=>d.kind===kind);
    path=travel ? findPath(floor,pose,travel) || [] : [];
  }
  function attack(move) {
    if (hit || !enabled() || !combat() || !api.canFight(move)) return;
    hit={move,elapsed:0};
    canvas.dataset.effect=move;
    get('actions').inert=true;
  }

  function sync(next) {
    run=next;
    if (!active) return;
    const id=[run?.mode,run?.zone,run?.step,run?.seed].join('/');
    if (id!==stamp) {
      dirty=false;
      resetTouch();
      stamp=id;
      path=[];
      travel=null;
      hit=null;
      delete canvas.dataset.effect;
      floor=floorPlan(run);
      pose=roaming()?restorePose(floor,run):{...floor.spawn};
      renderer.load(floor,run?.zone);
      controls.hidden=!roaming() && !combat();
      for (const element of controls.querySelectorAll('[data-roam]')) element.hidden=!roaming();
      controls.querySelector('[data-action="strike"]').hidden=!combat();
    }
  }

  function updatePose(dt) {
    const axis=(positive,negative)=>Number(positive.some(k=>down.has(k)))-Number(negative.some(k=>down.has(k)));
    const stick=touch.movement;
    const yaw=axis(['ArrowRight','KeyE'],['ArrowLeft','KeyQ'])+Number(touch.isHeld('right'))-Number(touch.isHeld('left'));
    if (yaw) turn(yaw*dt*1.95);
    let side=axis(['KeyD'],['KeyA'])+stick.x;
    let forward=axis(['KeyW','ArrowUp'],['KeyS','ArrowDown'])-stick.y;
    if (side || forward) {
      path=[];
      travel=null;
      const length=Math.max(1,Math.hypot(side,forward));
      side/=length;
      forward/=length;
      const sin=Math.sin(pose.yaw), cos=Math.cos(pose.yaw);
      const next=move(floor,pose,(side*cos+forward*sin)*dt*3.5,(side*sin-forward*cos)*dt*3.5);
      dirty ||= next.x!==pose.x || next.z!==pose.z;
      pose=next;
      const door=nearby(.42);
      if (door) enter(door);
    } else if (path.length) {
      const point=path[0], dx=point.x-pose.x, dz=point.z-pose.z;
      const distance=Math.hypot(dx,dz), speed=dt*6;
      if (distance>.02) pose.yaw=yawTo(dx,dz);
      if (distance<=speed) {
        pose={...pose,...point};
        path.shift();
      } else pose=move(floor,pose,dx/distance*speed,dz/distance*speed);
      dirty=true;
      if (!path.length && travel) enter(travel);
    }
  }
  function paint(now) {
    if (!active) return;
    try {
      const dt=Math.min(.10,(now-last)/1000);
      last=now;
      if (enabled() && roaming()) updatePose(dt);
      if (dirty && now-savedAt>750) persist();
      if (hit && enabled()) {
        hit.elapsed+=dt;
        if (hit.elapsed>=.56) {
          const {move}=hit;
          hit=null;
          delete canvas.dataset.effect;
          get('actions').inert=false;
          api.fight(move);
        }
      }
      if (!active) return;
      if (!document.hidden && now-paintedAt>=1000/32) {
        paintedAt=now;
        renderer.paint(pose,run,now/1000,hit,path[0]);
        const door=roaming() && nearby();
        const text=travel ? 'Walking to '+captions[travel.kind] : door ? captions[door.kind] :
          roaming() ? 'Explore or choose a passage below' : combat() ? 'Choose a combat action' : '';
        if (text!==caption) {
          caption=text;
          hint.textContent=text;
        }
      }
      frame=requestAnimationFrame(paint);
    } catch {
      api.fallback();
    }
  }
  function activate(next) {
    renderer ??= createRenderer(canvas);
    active=true;
    stamp=null;
    sync(next);
    renderer.paint(pose,run,0,null,null);
    renderer.verify();
    last=performance.now();
    frame=requestAnimationFrame(paint);
  }
  function deactivate() {
    resetTouch();
    active=false;
    controls.hidden=true;
    cancelAnimationFrame(frame);
    hit=null;
    delete canvas.dataset.effect;
    get('actions').inert=false;
  }

  canvas.addEventListener('webglcontextlost', event=>{
    event.preventDefault();
    renderer=null;
    if (active) api.fallback();
  });
  canvas.addEventListener('webglcontextrestored',()=>api.retry());
  canvas.addEventListener('pointerdown', event=>{
    if (!enabled() || !roaming() || event.button!==0) return;
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    drag={id:event.pointerId,x:event.clientX};
  });
  canvas.addEventListener('pointermove', event=>{
    if (drag?.id!==event.pointerId) return;
    turn((event.clientX-drag.x)*.007);
    drag.x=event.clientX;
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(type, event=>{if (drag?.id===event.pointerId) drag=null;});
  }
  canvas.addEventListener('keydown',event=>{
    if (!enabled() || !keys.has(event.code) || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!roaming() && !combat()) return;
    event.preventDefault();
    down.add(event.code);
    if (event.repeat) return;
    if (event.code==='Enter') interact();
    if (combat() && event.code.startsWith('Digit')) attack(attacks[Number(event.code.at(-1))-1]);
  });
  window.addEventListener('keyup',event=>down.delete(event.code));
  window.addEventListener('blur',resetTouch);
  window.addEventListener('pagehide',resetTouch);
  canvas.addEventListener('blur',resetTouch);
  document.addEventListener('visibilitychange',resetTouch);
  return {activate,deactivate,sync,go,attack,resetTouch};
}
