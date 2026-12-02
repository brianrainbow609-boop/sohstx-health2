import { HEIGHT, WIDTH, attackRange, obstacles } from './arena.mjs';

const colors = {crew:'#e68b48',runner:'#df6480',heavy:'#b79ce9',boss:'#fa4e58'};
const ellipse = (ctx,x,y,rx,ry,fill) => {
  ctx.fillStyle=fill;
  ctx.beginPath();
  ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  ctx.fill();
};
const box = (c,x,y,w,h,fill) => { c.fillStyle=fill; c.fillRect(x,y,w,h); };

function tire(c,x,y,r) {
  ellipse(c,x+5,y+9,r+3,r,'#080d0fa8');
  ellipse(c,x,y,r,r,'#10161a');
  ellipse(c,x,y-3,r-3,r-3,'#344046');
  ellipse(c,x,y-3,r*.61,r*.61,'#171e22');
  ellipse(c,x,y-3,r*.37,r*.37,'#899299');
  ellipse(c,x,y-3,r*.19,r*.19,'#282f33');
  for(let i=0;i<12;i++) {
    c.save(); c.translate(x,y-3); c.rotate(i*Math.PI/6);
    box(c,r*.72,-1,r*.2,2,'#11191c'); c.restore();
  }
}

function shutter(c,x,w) {
  box(c,x,9,w,41,'#111b21');
  for(let y=13;y<47;y+=6) {
    box(c,x+4,y,w-8,4,'#435056');
    box(c,x+4,y+4,w-8,1,'#80838240');
  }
  box(c,x+7,7,w-14,3,'#f2ba69');
  box(c,x,49,w,4,'#080d10');
}

function hazard(c,x,y,w) {
  c.save(); c.beginPath(); c.rect(x,y,w,6); c.clip();
  box(c,x,y,w,6,'#daa855');
  for(let i=-8;i<w;i+=14) {
    c.beginPath(); c.moveTo(x+i,y); c.lineTo(x+i+6,y);
    c.lineTo(x+i+12,y+6); c.lineTo(x+i+6,y+6); c.fillStyle='#20272a'; c.fill();
  }
  c.restore();
}

function floor(c) {
  box(c,0,0,WIDTH,HEIGHT,'#0b1317');
  const fill=c.createLinearGradient(0,50,0,410);
  fill.addColorStop(0,'#344248'); fill.addColorStop(.55,'#263238'); fill.addColorStop(1,'#1b262c');
  box(c,25,46,670,358,fill);
  let seed=251;
  const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<3300;i++) {
    box(c,26+noise()*667,47+noise()*355,1+noise()*4,1,noise()<.5?'#d9e6dc0b':'#00000023');
  }
  for(const x of [29,191,359,527,690]) {
    box(c,x,52,2,346,'#151f25');
    box(c,x+2,52,1,346,'#7f8d902c');
  }
  for(const y of [105,220,335]) box(c,30,y,659,2,'#111b215e');
  c.strokeStyle='#bbc8c43b'; c.lineWidth=2; c.setLineDash([15,10]);
  c.strokeRect(57,73,606,301); c.setLineDash([]);
  ellipse(c,310,317,79,27,'#12191b55'); ellipse(c,620,158,42,18,'#11181960');
  c.save(); c.translate(330,219); c.rotate(-.06); c.scale(1,.68);
  c.lineWidth=6; c.strokeStyle='#b6ccca38'; c.beginPath(); c.arc(0,0,77,0,7); c.stroke();
  c.fillStyle='#b6ccca48'; c.font='bold 52px monospace'; c.textAlign='center'; c.fillText('07',0,15);
  c.restore();
  box(c,18,51,11,354,'#14232a'); box(c,691,51,11,354,'#14232a');
  for(const x of [30,674]) for(const y of [73,361]) {
    box(c,x-4,y,20,22,'#080d10'); box(c,x-3,y,18,16,'#4d5652'); hazard(c,x-3,y+5,18);
  }
  shutter(c,64,168); shutter(c,270,180); shutter(c,488,168);
  hazard(c,64,51,168); hazard(c,270,51,180); hazard(c,488,51,168);
  c.font='bold 9px monospace'; c.textAlign='center'; c.fillStyle='#e4d2a5';
  for(const [i,x] of [148,360,572].entries()) c.fillText(['01  ALIGNMENT','02  SERVICE','03  DETAIL'][i],x,39);
  for(const o of obstacles) {
    box(c,o.x-32,o.y-22,65,48,'#131e24'); hazard(c,o.x-32,o.y+19,65);
    tire(c,o.x-13,o.y+5,17); tire(c,o.x+14,o.y+4,16); tire(c,o.x,o.y-9,19);
  }
  box(c,22,404,676,28,'#172126');
  for(let x=42;x<680;x+=12) box(c,x,411,7,3,'#090f12');
  for(const x of [130,584]) {
    const glow=c.createRadialGradient(x,58,3,x,58,132);
    glow.addColorStop(0,'#ffac4c33'); glow.addColorStop(1,'#ffac4c00');
    box(c,x-132,45,264,145,glow);
  }
  box(c,50,401,102,11,'#10191d'); box(c,53,397,95,10,'#664b3f');
  for(const x of [60,88,116]) box(c,x,400,20,2,'#dab783');
  c.strokeStyle='#111a1e'; c.lineWidth=3; c.beginPath();
  c.moveTo(597,403); c.bezierCurveTo(620,377,659,406,660,384);
  c.bezierCurveTo(660,374,641,383,648,392); c.stroke();
  box(c,601,401,12,6,'#8d5a39');
}

function fighter(c,a,color,phase,isPlayer,reduce) {
  const scale=a.r/14;
  ellipse(c,a.x+3,a.y+7,19*scale,13*scale,'#050b0cb5');
  c.save(); c.translate(a.x,a.y); c.rotate(a.angle); c.scale(scale,scale);
  const stride=reduce?0:Math.sin(phase*.39+ a.r)*((isPlayer&&!a.moving)||a.tell?0:4);
  const punch=a.attack ? Math.sin(Math.PI*(1-a.attack/a.attackLength))*20 : a.tell? -4 :0;
  const glove=a.flash?'#faf8e9':color;
  ellipse(c,-9+stride,-6,9,4,'#11171b');
  ellipse(c,-9-stride,6,9,4,'#11171b');
  ellipse(c,-3,0,12,14,'#0a1418');
  ellipse(c,-3,0,10,12,a.flash?'#fff4d7':color);
  box(c,-11,-9,4,18,a.trim??'#e4e9cb7a');
  ellipse(c,a.guard?14:7+punch,-11,6,5,'#091315');
  ellipse(c,a.guard?15:8+punch,-11,4.5,4,glove);
  ellipse(c,a.guard?13:8,11,6,5,'#091315');
  ellipse(c,a.guard?14:9,11,4.5,4,glove);
  ellipse(c,4,0,8,8,'#172125');
  ellipse(c,5,0,6,6,isPlayer?'#e7ca9b':'#b69b86');
  box(c,7,-5,4,10,isPlayer?'#153838':'#46292e');
  if(a.guard) {
    c.strokeStyle='#9effe8'; c.lineWidth=2.5; c.beginPath(); c.arc(1,0,21,-.95,.95); c.stroke();
  }
  c.restore();
}

export function createPainter(canvas) {
  const c=canvas.getContext('2d',{alpha:false});
  const background=document.createElement('canvas');
  background.width=WIDTH; background.height=HEIGHT;
  floor(background.getContext('2d'));
  let effects=[];
  function paint(run, reduced) {
    c.drawImage(background,0,0);
    effects=effects.filter(effect=>effect.run===run && run.tick-effect.at<32);
    for(const e of run.enemies) {
      if(e.hp<=0) continue;
      if(e.tell) {
        c.beginPath();
        if(e.move==='stomp') c.arc(e.x,e.y,attackRange(e),0,Math.PI*2);
        else {
          c.moveTo(e.x,e.y);
          c.arc(e.x,e.y,attackRange(e),e.angle-1.03,e.angle+1.03);
        }
        c.closePath(); c.fillStyle='#fd674b40'; c.fill(); c.strokeStyle='#ff9f68'; c.lineWidth=2; c.stroke();
        c.font='bold 17px monospace'; c.fillStyle='#ffe2b7'; c.textAlign='center'; c.fillText('!',e.x,e.y-29);
      }
    }
    const actors=[run.player,...run.enemies.filter(e=>e.hp>0)].sort((a,b)=>a.y-b.y);
    for(const a of actors) {
      const player=a===run.player;
      if(player) {
        ellipse(c,a.x,a.y+4,21,16,'#6fe0cc65');
        if(a.attack) {
          c.beginPath(); c.arc(a.x,a.y,37,a.angle-.9,a.angle+.9);
          c.strokeStyle='#bcffdfc0'; c.lineWidth=3; c.stroke();
        }
      }
      fighter(c,a,player?'#67d8be':colors[a.kind],run.tick,player,reduced);
      if(!player) {
        box(c,a.x-18,a.y-24,36,4,'#100f13');
        box(c,a.x-17,a.y-23,34*a.hp/a.maxHp,2,colors[a.kind]);
      }
    }
    c.font='bold 15px monospace'; c.textAlign='center';
    for(const effect of effects) {
      const age=run.tick-effect.at;
      c.globalAlpha=Math.max(0,1-age/32);
      const color=effect.type==='hurt'?'#ff957e':'#fff2b5';
      if(!reduced) for(let i=0;i<7;i++) {
        const angle=i*.9+effect.at;
        box(c,effect.x+Math.cos(angle)*age*1.5,effect.y+Math.sin(angle)*age,3,3,color);
      }
      c.fillStyle=color;
      c.fillText(effect.label,effect.x,effect.y-24-(reduced?0:age*.65));
    }
    c.globalAlpha=1;
  }
  paint.addEffects = run => {
    for (const event of run.events) {
      if(event.type!=='warning') effects.push({...event,run,at:run.tick});
    }
  };
  return paint;
}

export function drawBrandArt(canvas, icon) {
  const ctx=canvas.getContext('2d');
  if(icon) {
    ctx.scale(canvas.width/192,canvas.height/192);
    box(ctx,0,0,192,192,'#10191d');
    box(ctx,13,13,166,166,'#273b3e');
    ctx.strokeStyle='#577673';
    ctx.lineWidth=2;
    ctx.strokeRect(13,13,166,166);
    for(let y=29;y<167;y+=9) box(ctx,16,y,160,2,'#0d202653');
    ctx.save(); ctx.translate(96,87); ctx.rotate(-.13);
    tire(ctx,0,0,61);
    ctx.beginPath(); ctx.moveTo(-9,-45); ctx.lineTo(27,-45);
    ctx.lineTo(6,-9); ctx.lineTo(28,-9); ctx.lineTo(-25,51);
    ctx.lineTo(-10,7); ctx.lineTo(-31,7); ctx.closePath();
    ctx.fillStyle='#8bf0d4'; ctx.fill();
    ctx.restore();
    hazard(ctx,29,148,134);
    ctx.fillStyle='#ffe0a3'; ctx.font='bold 15px monospace';
    ctx.textAlign='center'; ctx.fillText('BAY 07',96,170);
    return;
  }
  ctx.scale(canvas.width/WIDTH,canvas.height/HEIGHT);
  floor(ctx);
  const shade=ctx.createLinearGradient(0,0,580,0);
  shade.addColorStop(0,'#0d191ff7'); shade.addColorStop(.62,'#0d191fcc'); shade.addColorStop(1,'#0d191f00');
  box(ctx,0,0,WIDTH,HEIGHT,shade);
  fighter(ctx,{x:526,y:217,r:44,angle:.13,attack:14,attackLength:23,moving:true},'#67d8be',9,true,false);
  fighter(ctx,{x:629,y:249,r:49,angle:3.56,tell:14},'#ea794c',3,false,false);
  ctx.strokeStyle='#c8ffe8'; ctx.lineWidth=5; ctx.beginPath(); ctx.arc(526,217,80,-.44,.58); ctx.stroke();
  ctx.textAlign='left';
  ctx.fillStyle='#ffc17b'; ctx.font='bold 22px monospace'; ctx.fillText('NIGHT SHIFT / BAY 07',38,130);
  ctx.fillStyle='#eef0df'; ctx.font='900 68px system-ui'; ctx.fillText('TIRE SHOP',34,211);
  ctx.fillStyle='#8bf0d4'; ctx.font='900 100px system-ui'; ctx.fillText('RIVALS',31,309);
  hazard(ctx,39,338,335);
}
