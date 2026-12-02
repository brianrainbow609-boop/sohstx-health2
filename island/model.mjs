import { HOME, stations, sites, regions, regionAt, walkable } from './world.mjs';

export const SAVE_KEY = 'sohstx-driftwood-1';
export const DAY_LENGTH = 48;
export const PHASES = ['Dawn','Midday','Dusk','Night'];
export const SPELLS = [
  {name:'Spring rain', icon:'☂', detail:'Refills the spring', food:1, water:2.8, wear:1.2, cost:2},
  {name:'Fruit bloom', icon:'✿', detail:'Ripens the orchard', food:2.8, water:.8, wear:1, cost:2},
  {name:'Heat wave', icon:'☀', detail:'Exposes tideglass, dries the spring', food:.5, water:.28, wear:1.4, cost:1},
  {name:'Gale', icon:'≋', detail:'Washes up wood, damages shelter', food:.45, water:.75, wear:4, cost:1},
];
export const GOODS = ['fruit','water','wood','stone','fish','brass','glass'];
export const day = s => 1+Math.floor(s.time/DAY_LENGTH);
export const phase = s => Math.floor(s.time%DAY_LENGTH/12);
export const lowTide = s => phase(s)<2 || s.effect===2;
export const squall = s => !s.won && day(s)%3===0 && s.time%DAY_LENGTH<17;
const clamp=(n,min=0,max=100)=>Math.min(max,Math.max(min,n));
const number=(n,fallback,min,max)=>Number.isFinite(n)?clamp(n,min,max):fallback;
const count=(n,max=99)=>Math.floor(number(n,0,0,max));
const keys=['food','water','shelter','vitality','energy'];
const COSTS = {
  expedition:{wood:1,stone:1},
  bridge:{wood:3},
  cistern:{wood:2,stone:2},
  beacon:{wood:3,stone:2,brass:1,glass:1}
};
const RESOURCES = {
  fruit:{label:'Pick breadfruit',good:'fruit',cooldown:11},
  spring:{label:'Fill water flask',good:'water',cooldown:8},
  wood:{label:'Gather driftwood',good:'wood',cooldown:7},
  stone:{label:'Chip basalt',good:'stone',cooldown:9},
  fish:{label:'Catch reef fish',good:'fish',cooldown:12}
};

export function newGame() {
  return {
    version:2, time:0, food:64, water:65, shelter:72, vitality:92, energy:4,
    effect:-1, until:0, won:false, ended:false, paused:false, speed:1, mode:'expedition', mute:true,
    rng:21610816, logs:['Day 1 · The crew and both dogs make camp.'],
    people:Array.from({length:17},(_,i)=>({
      x:624+(i%6)*27,y:463+Math.floor(i/6)*29,job:i%4,work:0,dx:0,dy:0,face:1
    })),
    player:{...HOME,face:1,stamina:100},
    pack:Object.fromEntries(GOODS.map(k=>[k,0])),
    ready:{}, discovered:['Shelter Bay'], kit:false, bridge:false, cistern:false, beacon:false,
    deliveries:0, rescues:0
  };
}

export function migrate(raw) {
  const fresh=newGame();
  if (!raw || !Number.isFinite(raw.time)) return fresh;
  const legacy=raw.version!==2;
  const s={...fresh};
  s.time=number(raw.time,0,0,1e9);
  for (const k of keys) s[k]=number(raw[k],fresh[k],0,k==='energy'?6:100);
  s.effect=Number.isInteger(raw.effect)&&raw.effect>=0&&raw.effect<SPELLS.length ? raw.effect : -1;
  s.until=number(raw.until,0,0,1e9);
  if (s.until<=s.time) s.effect=-1;
  for (const k of ['won','ended','paused']) s[k]=raw[k]===true;
  s.ended ||= s.vitality===0;
  s.won ||= day(s)>=11;
  s.speed=[1,2,4].includes(raw.speed)?raw.speed:1;
  s.mode=legacy || raw.mode==='camp'?'camp':'expedition';
  if (Array.isArray(raw.logs)) s.logs=raw.logs.filter(x=>typeof x==='string').slice(0,8).map(x=>x.slice(0,280));
  if (raw.people?.length===17) s.people=fresh.people.map((p,i)=>{
    const old=raw.people[i] || {};
    return {
      x:number(legacy?720+(old.x-450)*1.23:old.x,p.x,80,1350),
      y:number(legacy?468+(old.y-290)*1.27:old.y,p.y,90,870),
      job:count(old.job,3),work:number(old.work,0,0,12),dx:0,dy:0,face:old.face===-1?-1:1
    };
  });
  if (legacy) return s;
  s.mute=raw.mute!==false;
  s.rng=count(raw.rng,0xffffffff);
  for (const k of GOODS) s.pack[k]=count(raw.pack?.[k],k==='brass'||k==='glass'?1:99);
  for (const site of sites) s.ready[site.id]=number(raw.ready?.[site.id],0,0,1e9);
  for (const k of ['kit','bridge','cistern','beacon']) s[k]=raw[k]===true;
  for (const k of ['deliveries','rescues']) s[k]=count(raw[k],1e8);
  const discovered=Array.isArray(raw.discovered)?raw.discovered:[];
  s.discovered=regions.filter(r=>r.name==='Shelter Bay'||discovered.includes(r.name)).map(r=>r.name);
  const x=number(raw.player?.x,HOME.x,0,1440), y=number(raw.player?.y,HOME.y,0,960);
  if (walkable(x,y,s.bridge)) Object.assign(s.player,{x,y});
  s.player.face=raw.player?.face===-1?-1:1;
  s.player.stamina=number(raw.player?.stamina,100,0,100);
  return s;
}

export function note(s,message) {
  s.logs.unshift('Day '+day(s)+' · '+message);
  s.logs.length=Math.min(s.logs.length,8);
}

function roll(s) {
  s.rng=(Math.imul(1664525,s.rng)+1013904223)>>>0;
  return s.rng/4294967296;
}

export function cast(s,index) {
  const spell=SPELLS[index];
  if (!spell || s.paused || s.ended || s.energy<spell.cost) return false;
  s.energy-=spell.cost;
  s.effect=index;
  s.until=s.time+16;
  note(s,spell.name+' reaches the whole island.');
  return true;
}

function simulateCamp(s,dt) {
  const rates=[0,0,0,0];
  s.people.forEach((p,i)=>{
    const [x,y]=stations[p.job];
    const dx=x+(i%5-2)*17-p.x, dy=y+(Math.floor(i/5)-1)*12-p.y;
    const distance=Math.hypot(dx,dy);
    p.dx=0;
    if (distance>2) {
      const step=Math.min(distance,dt*(i===10||i===11?58:46));
      p.x+=dx/distance*step;
      p.y+=dy/distance*step;
      if (Math.abs(dx)>2) p.face=Math.sign(dx);
      p.dx=step;
      return;
    }
    rates[p.job]++;
    p.work+=dt;
    if (p.work<=5+i%4) return;
    const needs=[82-s.food,82-s.water,80-s.shelter,phase(s)===3?58:12];
    if (i===10||i===11) { needs[0]+=20; needs[2]=-99; }
    needs[p.job]-=9;
    const scores=needs.map(n=>n+roll(s)*38);
    p.job=scores.indexOf(Math.max(...scores));
    p.work=0;
  });

  const weather=SPELLS[s.effect] || {food:1,water:1,wear:1};
  const storm=squall(s);
  s.food=clamp(s.food+dt*(rates[0]*.34*weather.food-.74-(storm?.55:0)));
  s.water=clamp(s.water+dt*(rates[1]*.38*weather.water-(s.effect===2?1.28:.78)+(s.cistern?.36:0)));
  s.shelter=clamp(s.shelter+dt*(rates[2]*.32-.40*weather.wear-(storm?(s.cistern?.62:2.15):0)));
  const poor=Math.min(s.food,s.water,s.shelter)<1;
  s.vitality=clamp(s.vitality+dt*(poor?-1.25:.035+rates[3]*.028));
  s.energy=Math.min(6,s.energy+dt/(s.beacon?7:11));
  if (!s.vitality) {
    s.ended=true;
    note(s,'The camp disperses. Its empty lodges fall quiet.');
  }
}

export function step(s,dt,input={x:0,y:0},sprint=false) {
  if (s.paused || s.ended) return;
  const previous=day(s);
  s.time+=dt;
  if (s.effect>=0&&s.time>=s.until) {
    s.effect=-1;
    note(s,'Clear skies return.');
  }
  if (day(s)!==previous) {
    if (!s.won&&day(s)>=11) {
      s.won=true;
      note(s,'Ten days survived! The island continues in free play.');
    } else if (squall(s)) {
      note(s,'A reef squall hits the camp. Shelter is taking damage.');
    } else if (s.effect<0&&roll(s)<.36) {
      s.effect=roll(s)<.5?2:3;
      s.until=s.time+12;
      note(s,SPELLS[s.effect].name+' rolls across camp.');
    } else note(s,'Dawn breaks. The crew checks the stores.');
  }
  simulateCamp(s,dt);
  if (s.mode!=='expedition'||s.ended) return;
  const p=s.player;
  const magnitude=Math.hypot(input.x,input.y);
  const running=sprint&&p.stamina>12&&magnitude>.15;
  const speed=(running?184:p.stamina<10?80:112)*(s.kit?1.13:1)*(s.effect===3||squall(s)?.82:1);
  const divisor=Math.max(1,magnitude);
  const x=p.x+speed*dt*input.x/divisor, y=p.y+speed*dt*input.y/divisor;
  if (walkable(x,p.y,s.bridge)) p.x=x;
  if (walkable(p.x,y,s.bridge)) p.y=y;
  if (Math.abs(input.x)>.12) p.face=Math.sign(input.x);
  const inCamp=Math.hypot(p.x-HOME.x,p.y-HOME.y)<95;
  p.stamina=clamp(p.stamina+dt*(running?-18:magnitude>.15?-.85:inCamp?16:5));
  const region=regionAt(p.x,p.y);
  if (region!=='Island trails'&&!s.discovered.includes(region)) {
    s.discovered.push(region);
    note(s,'Charted '+region+'.');
  }
}

export function nearSite(s) {
  let best=null, range=61;
  for (const site of sites) {
    const distance=Math.hypot(site.x-s.player.x,site.y-s.player.y);
    if (distance<range) { best=site; range=distance; }
  }
  return best;
}

const has=(s,cost)=>Object.entries(cost).every(([k,n])=>s.pack[k]>=n);
const spend=(s,cost)=>Object.entries(cost).forEach(([k,n])=>{s.pack[k]-=n;});
const cargo=s=>s.pack.fruit+s.pack.water+s.pack.fish;

export function describe(s,site=nearSite(s)) {
  if (!site) return {label:'Interact', detail:'Approach a marked landmark.', locked:true};
  const wait=Math.ceil((s.ready[site.id]||0)-s.time);
  if (wait>0) return {label:'Replenishing',detail:site.name+' replenishes in '+wait+'s.',locked:true};
  switch(site.id) {
    case 'camp': return {label:cargo(s)?'Deliver provisions':'Rest at the fire',detail:'Rest and share gathered food and water.'};
    case 'lodge': return s.kit
      ? s.cistern?{label:'Repair shelter',detail:'Uses 1 driftwood.',locked:s.pack.wood<1||s.shelter>=98}
        : {label:'Build cistern',detail:'2 driftwood + 2 basalt. Protects water and shelter.',locked:!has(s,COSTS.cistern)}
      : {label:'Make trail kit',detail:'1 driftwood + 1 basalt. Improves travel and harvesting.',locked:!has(s,COSTS.expedition)};
    case 'ford': return s.bridge
      ? {label:'Footbridge repaired',detail:'Follow the bridge east to Tideglass Cave.',locked:true}
      : {label:'Repair footbridge',detail:'Uses 3 driftwood. Opens the route to East Reef.',locked:!has(s,COSTS.bridge)};
    case 'cave': return {label:s.pack.glass||s.beacon?'Tideglass recovered':'Recover tideglass',
      detail:lowTide(s)?'The cave opens at low tide.':'High tide. Return at dawn or use Heat wave.',
      locked:!lowTide(s)||!!s.pack.glass||s.beacon};
    case 'wreck': return {label:s.pack.brass||s.beacon?'Wreck searched':'Search the wreck',
      detail:'A brass lens lies inside the cutter.',locked:!!s.pack.brass||s.beacon};
    case 'beacon': return s.beacon
      ? {label:'Signal burning',detail:'The beacon restores island energy faster.',locked:true}
      : {label:'Light the beacon',detail:'3 driftwood + 2 basalt + brass lens + tideglass.',locked:!has(s,COSTS.beacon)};
    case 'fish': return {label:'Catch reef fish',detail:lowTide(s)?'Bring the catch back to camp.':'The pools are covered at high tide.',locked:!lowTide(s)||s.pack.fish>=99};
    default: {
      const {label,good}=RESOURCES[site.id];
      return {label,detail:site.name,locked:s.pack[good]>=99};
    }
  }
}

export function interact(s) {
  if (s.paused||s.ended||s.mode!=='expedition') return null;
  const site=nearSite(s);
  const action=describe(s,site);
  if (action.locked) return null;
  let message;
  switch(site.id) {
    case 'camp':
      if (cargo(s)) {
        s.food=clamp(s.food+s.pack.fruit*9+s.pack.fish*13);
        s.water=clamp(s.water+s.pack.water*11);
        s.pack.fruit=s.pack.fish=s.pack.water=0;
        s.deliveries++;
        s.vitality=clamp(s.vitality+3);
        message='Provisions delivered. The crew shares a meal.';
      } else message='Rested beside the campfire.';
      s.player.stamina=100;
      break;
    case 'lodge':
      if (!s.kit) {
        spend(s,COSTS.expedition);
        s.kit=true;
        message='Trail kit made. Travel and harvesting improve.';
      } else if (!s.cistern) {
        spend(s,COSTS.cistern);
        s.cistern=true;
        message='Cistern built. Camp keeps more of its water.';
      } else {
        s.pack.wood--;
        s.shelter=clamp(s.shelter+24);
        message='The crew patches the shelter.';
      }
      break;
    case 'ford':
      spend(s,COSTS.bridge);
      s.bridge=true;
      message='Footbridge repaired. East Reef is open.';
      break;
    case 'cave': s.pack.glass=1; message='Recovered tideglass from the cave.'; break;
    case 'wreck': s.pack.brass=1; message='Salvaged the brass lens from the grounded cutter.'; break;
    case 'beacon':
      spend(s,COSTS.beacon);
      s.beacon=true;
      s.rescues++;
      s.energy=6;
      s.vitality=clamp(s.vitality+24);
      message='The Crown beacon is lit! A ship answers from beyond the reef.';
      break;
    default: {
      const {good,cooldown}=RESOURCES[site.id];
      const previous=s.pack[good];
      s.pack[good]=count(previous+2+Number(s.kit)+Number(site.id==='wood'&&s.effect===3));
      s.ready[site.id]=s.time+cooldown;
      message=action.label+' · +'+(s.pack[good]-previous)+' in pack.';
    }
  }
  note(s,message);
  return message;
}

export function objective(s) {
  if (s.ended) return ['Camp abandoned','Start a new island to try again.'];
  if (s.mode==='camp') return s.won ? ['Free play','Keep the island thriving.'] : ['Survive ten days','Balance food, water, shelter and vitality.'];
  if (s.beacon) return ['Signal received',s.won?'Explore the island in free play.':'Keep the camp thriving through day ten.'];
  if (!s.kit) return ['Make a trail kit','Gather driftwood and basalt. Craft at the Longhouse.'];
  if (!s.bridge) return ['Open East Reef','Bring 3 driftwood to the broken footbridge.'];
  if (!s.pack.brass || !s.pack.glass) return ['Recover the signal pieces','Search the west wreck and enter Tideglass Cave at low tide.'];
  return ['Light the Crown beacon','Carry the lens, tideglass, 3 driftwood and 2 basalt to Crown Ridge.'];
}
