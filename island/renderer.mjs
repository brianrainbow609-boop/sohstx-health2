import { WIDTH, HEIGHT, coast, onLand, paths, random, riverX, sites } from './world.mjs';
import { phase, lowTide, nearSite, squall } from './model.mjs';

const TAU=Math.PI*2;
function shape(c,points,fill) {
  c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.closePath();
  c.fillStyle=fill;
  c.fill();
}
function line(c,points,color,width=1) {
  c.beginPath();
  points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
  c.strokeStyle=color;
  c.lineWidth=width;
  c.lineCap='round';
  c.lineJoin='round';
  c.stroke();
}
function oval(c,x,y,rx,ry,fill) {
  c.beginPath();
  c.ellipse(x,y,rx,ry,0,0,TAU);
  c.fillStyle=fill;
  c.fill();
}
function rect(c,x,y,w,h,fill) {
  c.fillStyle=fill;
  c.fillRect(x,y,w,h);
}
function surface(w,h) {
  const result=document.createElement('canvas');
  result.width=w;
  result.height=h;
  return result;
}
function alongPath(x,y) {
  return paths.some(path=>path.slice(1).some(([bx,by],i)=>{
    const [ax,ay]=path[i], dx=bx-ax, dy=by-ay;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(x-ax-dx*t,y-ay-dy*t)<20;
  }));
}
function backdrop() {
  const canvas=surface(WIDTH,HEIGHT),c=canvas.getContext('2d'),rng=random(3941);
  const water=c.createLinearGradient(0,0,WIDTH,HEIGHT);
  water.addColorStop(0,'#12384d'); water.addColorStop(.59,'#1e6570'); water.addColorStop(1,'#153f58');
  c.fillStyle=water; c.fillRect(0,0,WIDTH,HEIGHT);
  for(let i=0;i<1050;i++){
    const x=rng()*WIDTH,y=rng()*HEIGHT,size=7+rng()*40;
    line(c,[[x,y],[x+size*.5,y-2],[x+size,y]],i%3?'#78dbda1a':'#b8fcdf2b',1+i%2);
  }
  for (const [scale,off,color] of [
    [1.12,13,'#287c84'],[1.09,12,'#39979a'],[1.055,10,'#5db0a2'],[1.029,11,'#99cdb0'],
    [1.014,10,'#e6e7b4'],[1,8,'#b39164'],[1,0,'#e1c38a'],[.956,-3,'#f2d69b'],
    [.905,-5,'#96ae6e'],[.878,-8,'#6c985d'],[.825,-13,'#57895a']
  ]) shape(c,coast(scale,off),color);
  c.save();
  const island=coast(.875,-8);
  c.beginPath(); island.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y)); c.closePath(); c.clip();
  for(const [x,y,rx,ry,color] of [
    [412,387,244,189,'#47794e'],[433,424,177,116,'#508658'],[834,339,206,165,'#619267'],
    [641,605,260,142,'#769961'],[807,615,168,92,'#82a365'],[1248,516,197,156,'#4b8168']
  ]) oval(c,x,y,rx,ry,color);
  c.restore();
  for(let i=0;i<9000;i++){
    const x=rng()*WIDTH,y=rng()*HEIGHT;
    if(!onLand(x,y)) continue;
    const colors=['#102f2e24','#ede39435','#3e693b4d','#c8d47a50','#173e3440'];
    rect(c,Math.floor(x/3)*3,Math.floor(y/3)*3,2+Math.floor(rng()*7),1+i%3,colors[i%colors.length]);
  }
  for(const [x,y,s] of [[590,264,1.15],[642,247,1],[756,244,1.12],[805,260,.84],[568,304,.66]]){
    c.save();c.translate(x,y);c.scale(s,s);
    shape(c,[[-74,25],[-41,-30],[-18,-48],[24,-50],[57,-19],[89,19],[64,41],[-35,49]],'#486755');
    shape(c,[[-74,25],[-41,-30],[-18,-48],[24,-50],[49,-24],[29,-6],[-24,-4]],'#9ba181');
    shape(c,[[-74,25],[-24,-4],[-17,22],[-35,49]],'#718270');
    shape(c,[[-17,22],[29,-6],[57,-19],[89,19],[64,41]],'#557361');
    line(c,[[-40,13],[-18,11],[-9,28],[35,27],[45,15],[65,14]],'#9da387',2);
    c.restore();
  }
  for(const path of paths){
    line(c,path,'#496745',38);
    line(c,path,'#a68e5d',31);
    line(c,path,'#c3a874',23);
    line(c,path,'#d4b984',8);
  }
  for(let i=0;i<1150;i++){
    const x=rng()*WIDTH,y=rng()*HEIGHT;
    if(alongPath(x,y)) rect(c,x,y,3+i%5,2,i%3?'#70583f52':'#f5df9f90');
  }
  oval(c,690,544,90,69,'#a89060');oval(c,690,540,83,62,'#baa275');
  const river=Array.from({length:22},(_,i)=>[riverX(177+i*29),177+i*29]);
  c.save(); c.beginPath();
  const shore=coast(.987);
  shore.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y)); c.closePath();c.clip();
  line(c,river,'#405e52',46);line(c,river,'#94c5a2',40);
  line(c,river,'#3c898b',30);line(c,river.map(([x,y])=>[x-6,y]),'#6ac2b1',7);
  c.restore();
  return canvas;
}

function palm(c,variant) {
  line(c,[[0,0],[5,-23],[5,-45],[-1,-66]],'#403c33',10);
  line(c,[[-1,-1],[3,-23],[3,-45],[-2,-66]],'#ba8856',6);
  for(let y=-9;y>-61;y-=9) line(c,[[-1,y],[6,y-2]],'#6f5440',2);
  for(let i=0;i<8;i++){
    const a=i*TAU/8+.14,dx=Math.cos(a)*(35+i%3*5),dy=Math.sin(a)*23;
    const leaf=[[-1,-64],[dx*.35-5,-78+dy*.35],[dx*.73,-75+dy*.69],[dx,-57+dy],[dx*.68,-62+dy*.7],[dx*.31,-64+dy*.32]];
    shape(c,leaf,'#173f37');
    shape(c,leaf.slice(0,4),['#558e59','#6faa63','#3f8054'][(i+variant)%3]);
    line(c,[[-1,-64],[dx*.55,-70+dy*.5],[dx*.9,-61+dy]],'#b2ba7122',1.5);
  }
  oval(c,-2,-62,5,4,'#976345');oval(c,5,-62,4,3,'#c19455');
}
function bush(c,variant,fruit=false) {
  oval(c,0,-3,20,8,'#22423972');
  for(const [x,y,r] of [[-11,-11,10],[8,-12,12],[0,-20,13],[15,-7,8]]){
    oval(c,x,y,r,r*.75,'#275745');
    oval(c,x-2,y-3,r*.7,r*.42,variant%2?'#67905b':'#78a263');
  }
  if(fruit) for(const [x,y] of [[-11,-12],[-2,-24],[7,-13],[15,-8]]) {
    oval(c,x,y,3.7,3.5,'#e1994f');rect(c,x-1,y-2,2,2,'#f7d282');
  }
}
function rock(c,variant) {
  shape(c,[[-23,0],[-27,-11],[-15,-25],[6,-29],[21,-18],[26,-3],[7,6]],'#354b4d');
  shape(c,[[-26,-12],[-15,-25],[6,-29],[21,-18],[14,-9],[-4,-6]],variant%2?'#889888':'#9ca18a');
  shape(c,[[-4,-6],[14,-9],[21,-18],[26,-3],[7,6]],'#617775');
  line(c,[[-14,-22],[-5,-17],[7,-18],[12,-13]],'#b6bd96',2);
}
function tent(c,variant) {
  shape(c,[[-28,2],[-24,-21],[-6,-44],[15,-39],[31,0]],'#463e36');
  shape(c,[[-27,0],[-6,-42],[9,-3]],variant?'#d08e56':'#d7b269');
  shape(c,[[-6,-42],[15,-37],[30,0],[9,-3]],variant?'#a3634d':'#a9864f');
  shape(c,[[-13,0],[-4,-23],[4,-2]],'#443d33');
  line(c,[[-31,5],[-6,-44],[33,5]],'#e1c39d',1.4);
}
const propCache=new Map();
function plantImage(kind,index) {
  const key=kind+':'+index;
  if(!propCache.has(key)){
    const sprite=surface(106,116),c=sprite.getContext('2d');
    c.translate(53,104);
    oval(c,5,2,kind==='palm'?28:21,6,'#193a3851');
    ({palm,bush,rock,tent})[kind](c,index);
    propCache.set(key,sprite);
  }
  return propCache.get(key);
}

function landmark(c,site,s,t) {
  c.save();c.translate(site.x,site.y);
  switch(site.kind){
    case 'fire': {
      const flicker=Math.sin(t*14)*3;
      oval(c,0,0,27,13,'#755b42');
      oval(c,0,-1,17,7,'#333b31');
      for(let i=0;i<8;i++) oval(c,Math.cos(i*TAU/8)*20,Math.sin(i*TAU/8)*8,5,3,'#a8a591');
      const glow=c.createRadialGradient(0,-9,0,0,-9,47);
      glow.addColorStop(0,'#ffab5374');glow.addColorStop(1,'#ffab5300');
      rect(c,-48,-57,96,96,glow);
      line(c,[[-12,2],[11,-3]],'#694436',5);
      shape(c,[[-12,0],[-10,-11],[-3,-13],[2,-29+flicker],[8,-15],[13,-7],[8,2]],'#e58a4c');
      shape(c,[[-5,0],[-2,-8],[3,-17-flicker],[7,-3],[4,1]],'#ffdc79');
      for(let i=0;i<5;i++) oval(c,Math.sin(i*6+t*2)*11,-9-(t*19+i*5)%36,1.2,1.2,'#ffcc78');
      break;
    }
    case 'lodge':
      oval(c,4,5,60,13,'#4e6246');
      rect(c,-44,-33,87,35,'#9b684c');
      for(let x=-44;x<44;x+=9) rect(c,x,-33,2,35,'#5b4b3b');
      shape(c,[[-58,-28],[-36,-65],[22,-69],[60,-35],[42,-27],[-39,-22]],'#563e33');
      shape(c,[[-53,-32],[-33,-63],[21,-67],[55,-36],[42,-32],[-39,-26]],'#dcb06b');
      shape(c,[[-33,-63],[21,-67],[55,-36],[4,-36]],'#bd8753');
      for(let i=0;i<12;i++) line(c,[[-33+i*4.6,-63-i*.29],[-51+i*8.9,-32-i*.36]],'#f6c98274',1.5);
      rect(c,-10,-23,19,26,'#3b382e');rect(c,24,-19,12,10,'#eac57a');
      if(s.cistern){rect(c,47,-15,20,17,'#41696b');oval(c,57,-15,11,4,'#90d3b7');}
      break;
    case 'fruit':
      for(const [x,y] of [[-27,-7],[4,-14],[27,6]]){c.save();c.translate(x,y);bush(c,1,true);c.restore();}
      break;
    case 'spring':
    case 'fish':
      oval(c,0,0,site.kind==='spring'?47:36,18,'#d4c393');
      oval(c,0,-2,site.kind==='spring'?42:32,14,'#457f80');
      oval(c,2,-4,site.kind==='spring'?35:26,9,site.kind==='spring'||lowTide(s)?'#81c9ad':'#63adab');
      for(let i=0;i<4;i++){
        const x=Math.sin(i*3+t)*20,y=-7+i*3;
        line(c,[[x-6,y],[x+5,y]],'#d4f4c2',1.5);
      }
      break;
    case 'wood':
      for(let i=0;i<6;i++){
        const x=-23+i%3*12,y=-3-Math.floor(i/3)*7;
        line(c,[[x,y],[x+26,y-9]],i<3?'#744f42':'#ab7654',7);
        oval(c,x,y,4,3,'#d1ae70');
      }
      break;
    case 'stone':
      rock(c,1);rect(c,23,-5,8,4,'#a9af88');rect(c,-23,5,6,3,'#a9af88');
      break;
    case 'wreck':
      c.rotate(-.21);
      shape(c,[[-56,-15],[-31,9],[27,19],[58,-10],[44,10],[21,28],[-32,18]],'#654639');
      shape(c,[[-55,-16],[-28,-11],[21,-8],[58,-11],[29,13],[-32,4]],'#ac7550');
      line(c,[[-26,7],[-18,-59]],'#e4b77c',5);
      shape(c,[[-16,-57],[17,-48],[7,-28],[-9,-20]],'#e1cc9a');
      shape(c,[[1,-49],[17,-48],[7,-28]],'#bc8555');
      line(c,[[-32,-1],[-8,6],[23,10],[41,1]],'#593e33',2);
      break;
    case 'bridge':
      rect(c,-42,-19,84,38,s.bridge?'#64483c':'#283f4039');
      for(let i=0;i<12;i++){
        if(!s.bridge&&i>2&&i<9) continue;
        rect(c,-40+i*7,-17,6,34,i%2?'#c79d65':'#a97a51');
      }
      for(const y of [-19,17]) line(c,s.bridge?[[-43,y],[43,y]]:[[-43,y],[-17,y],[0,y+4]],'#e4c38b',3);
      break;
    case 'cave':
      shape(c,[[-51,5],[-43,-36],[-16,-59],[23,-60],[44,-36],[52,6]],'#42635d');
      shape(c,[[-47,-14],[-43,-36],[-16,-59],[23,-60],[44,-36],[23,-37],[-16,-36]],'#8b9e85');
      shape(c,[[-25,6],[-23,-16],[-9,-32],[12,-31],[26,-16],[28,6]],'#182f38');
      for(let i=0;i<4;i++){
        const x=-19+i*12;
        shape(c,[[x,4],[x+3,-13+i*2],[x+7,1]],lowTide(s)?'#7ce4da':'#437b85');
      }
      if(!lowTide(s)) oval(c,1,8,40,10,'#58adaeaa');
      break;
    case 'beacon':
      oval(c,0,4,36,11,'#4b6b58');
      shape(c,[[-28,5],[-19,-59],[17,-59],[29,5]],'#b5b090');
      shape(c,[[8,5],[6,-59],[17,-59],[29,5]],'#738780');
      for(let y=-48;y<4;y+=9) line(c,[[-19,y],[21,y]],'#727d72',1.6);
      rect(c,-23,-64,46,14,'#604635');
      rect(c,-15,-83,30,18,s.beacon?'#f2b660':'#304b50');
      shape(c,[[-23,-83],[0,-99],[23,-83]],'#ab634d');
      if(s.beacon){
        oval(c,0,-74,39,17,'#ffd88a34');
        const ray=Math.cos(t*.8)*108;
        shape(c,[[0,-74],[ray,-88],[ray,-66]],'#ffd88a59');
      }
      break;
  }
  c.restore();
}

const coats=['#bb694f','#e5b864','#85ac83','#688eaf','#d79c6b','#ac8475','#67aaa1'];
const skins=['#eac297','#c58e6b','#a96d50','#f4cea5'];
function human(c,p,i,t,hero=false) {
  const moving=p.dx>.005, frame=moving?Math.floor(t*9+i)%4:0;
  const step=[0,3,0,-3][frame], bob=moving?frame%2:0;
  c.save();c.translate(Math.round(p.x),Math.round(p.y));
  oval(c,1,0,hero?13:10,4,'#263b3670');
  if(hero){c.strokeStyle='#f9e3a1';c.lineWidth=1.6;c.beginPath();c.ellipse(0,-1,15,6,0,0,TAU);c.stroke();}
  c.scale(p.face,1);c.translate(0,-bob);
  if(hero)c.scale(1.22,1.22);
  rect(c,-7,-11,-step+5,10,'#37494b');rect(c,1,-11,5+step,10,'#39464a');
  rect(c,-8-step,-3,7,4,'#372e31');rect(c,1+step,-3,7,4,'#362f33');
  rect(c,-8,-24,15,15,'#30443f');rect(c,-6,-24,12,12,hero?'#ebbf68':coats[i%coats.length]);
  rect(c,-6,-13,12,3,hero?'#c8764e':'#5a6553');
  rect(c,-10,-21,4,8,skins[i%4]);rect(c,6,-20+step,4,7,skins[i%4]);
  rect(c,-5,-33,11,10,skins[i%4]);rect(c,3,-29,2,2,'#304347');
  rect(c,-7,-35,14,6,hero?'#285c61':i%3?'#52433a':'#b58c51');
  rect(c,-8,-30,17,2,hero?'#5aac9e':'#654a3c');
  if(hero){rect(c,-10,-23,5,12,'#a95140');rect(c,-11,-21,2,8,'#db8c5c');}
  c.restore();
}
function dog(c,p,i,t) {
  c.save();c.translate(p.x,p.y);oval(c,1,1,13,4,'#29433a73');c.scale(p.face,1);
  const shift=p.dx>.005?Math.sin(t*16+i)*3:0;
  const color=i===10?'#d0a474':'#575854', shade=i===10?'#a57154':'#3b4041';
  rect(c,-10,-10,19,8,color);rect(c,-9+shift,-4,4,5,shade);rect(c,5-shift,-4,4,5,shade);
  rect(c,6,-15,9,11,color);rect(c,11,-10,8,5,color);rect(c,13,-12,2,2,'#302f31');
  shape(c,[[6,-12],[6,-20],[12,-17],[11,-11]],shade);rect(c,6,-7,3,3,'#e0b664');
  line(c,[[-10,-8],[-15,-11+Math.sin(t*8)*2],[-17,-14]],color,3);
  c.restore();
}

function rescueShip(c,t) {
  const x=310+(t*23)%760, y=79+Math.sin(t*2)*3;
  line(c,[[x-44,y+7],[x-20,y+6],[x+12,y+10]],'#b2e2cf79',2);
  shape(c,[[x-24,y],[x+27,y],[x+14,y+9],[x-13,y+9]],'#855e48');
  line(c,[[x,y],[x,y-32]],'#654b3c',3);
  shape(c,[[x-2,y-31],[x-19,y-4],[x-2,y-4]],'#e6cea2');
  shape(c,[[x+2,y-28],[x+18,y-4],[x+2,y-4]],'#b6be91');
  rect(c,x-1,y-32,10,4,'#e7aa61');
}

export function makeRenderer(canvas,reducedMotion) {
  const c=canvas.getContext('2d',{alpha:false});
  const landscape=backdrop();
  const rng=random(145), props=[];
  for(let i=0;i<720;i++){
    const x=135+rng()*1170,y=170+rng()*666;
    if(!onLand(x,y)||alongPath(x,y)||Math.abs(x-riverX(y))<37||sites.some(s=>Math.hypot(s.x-x,s.y-y)<(s.kind==='fire'?94:62)))continue;
    const kind=i%7<3?'palm':i%7<6?'bush':'rock';
    props.push({x,y,scale:.52+rng()*.58,sprite:plantImage(kind,i%3)});
  }
  for(const [x,y,i] of [[624,527,0],[752,540,1],[744,469,0],[647,478,1],[634,566,0]])
    props.push({x,y,scale:.78,sprite:plantImage('tent',i)});
  const resize=()=>{
    const box=canvas.getBoundingClientRect(),ratio=Math.min(1.5,window.devicePixelRatio||1);
    if(box.width&&box.height){
      const w=Math.round(box.width*ratio),h=Math.round(box.height*ratio);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    }
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  return (s,t,moving)=>{
    const w=canvas.width,h=canvas.height;
    const overview=s.mode==='camp';
    const viewWidth=overview?Math.max(WIDTH,HEIGHT*w/h):w/h<1?385:Math.min(940,Math.max(635,w/h*443));
    const viewHeight=viewWidth*h/w;
    const x=overview?(WIDTH-viewWidth)/2:Math.round(Math.min(WIDTH-viewWidth,Math.max(0,s.player.x-viewWidth/2)));
    const y=overview?(HEIGHT-viewHeight)/2:Math.round(Math.max(0,Math.min(Math.max(0,HEIGHT-viewHeight),s.player.y-viewHeight/2)));
    const scale=w/viewWidth;
    c.setTransform(scale,0,0,scale,-x*scale,-y*scale);
    rect(c,x,y,viewWidth,viewHeight,'#153f58');
    c.drawImage(landscape,0,0);
    if(s.beacon)rescueShip(c,t);
    const visible=(item,pad=110)=>item.x>=x-pad&&item.x<=x+viewWidth+pad&&item.y>=y-pad&&item.y<=y+viewHeight+pad;
    for(let i=0;i<112;i++){
      const wx=(i*137.7+(t*14)%58)%WIDTH, wy=(i*71.91)%HEIGHT;
      if(!visible({x:wx,y:wy},20)||onLand(wx,wy))continue;
      const a=.13+.1*Math.sin(i+t*.75);
      line(c,[[wx-10,wy],[wx-3,wy-1.5],[wx+10,wy]],'rgba(194,248,225,'+a+')',1.4);
      if(i%13===0) oval(c,wx,wy+4,5,1.6,'#c0f3d446');
    }
    const layers=[
      ...props.filter(p=>visible(p)).map(p=>({y:p.y,draw:()=>c.drawImage(p.sprite,p.x-53*p.scale,p.y-104*p.scale,106*p.scale,116*p.scale)})),
      ...sites.filter(p=>visible(p)).map(p=>({y:p.kind==='bridge'?p.y-23:p.y,draw:()=>landmark(c,p,s,t)})),
      ...s.people.flatMap((p,i)=>visible(p)?[{y:p.y,draw:()=>i===10||i===11?dog(c,p,i,t):human(c,p,i,t)}]:[])
    ];
    if(!overview) layers.push({y:s.player.y,draw:()=>human(c,{...s.player,dx:moving?1:0},0,t,true)});
    layers.sort((a,b)=>a.y-b.y).forEach(layer=>layer.draw());
    const tint=['#ffd38f17',null,'#9a4f612d','#19305469'][phase(s)];
    if(tint)rect(c,x,y,viewWidth,viewHeight,tint);
    if(s.effect===0||s.effect===3||squall(s)){
      rect(c,x,y,viewWidth,viewHeight,'#214c6635');
      if(!reducedMotion()) for(let i=0;i<42;i++){
        const rx=x+(((i*113-t*116)%viewWidth+viewWidth)%viewWidth),ry=y+(i*79+t*268)%viewHeight;
        line(c,[[rx,ry],[rx-5,ry+12]],'#c2e8ed76',1.1);
      }
    }
    if(!overview){
      const near=nearSite(s);
      for(const site of sites.filter(p=>visible(p,0))){
        const markerY=site.y-({beacon:113,lodge:78,cave:72,wreck:77,fruit:41,fire:43,stone:42}[site.kind]||29);
        const active=near===site;
        shape(c,[[site.x,markerY-7],[site.x+7,markerY],[site.x,markerY+7],[site.x-7,markerY]],active?'#fff1b1':'#254a49');
        if(!active) oval(c,site.x,markerY,2.1,2.1,'#efdca2');
        if(active){
          c.font='bold 13px system-ui';c.textAlign='center';
          const measurement=c.measureText(site.name).width;
          rect(c,site.x-measurement/2-8,markerY-30,measurement+16,19,'#102b30ee');
          c.fillStyle='#fff1c7';c.fillText(site.name,site.x,markerY-16);
        }
      }
    }
  };
}

export function drawChart(canvas,s) {
  const c=canvas.getContext('2d');
  c.setTransform(canvas.width/WIDTH,0,0,canvas.height/HEIGHT,0,0);
  rect(c,0,0,WIDTH,HEIGHT,'#1c525f');
  shape(c,coast(1.035,10),'#60a3a0');
  shape(c,coast(),'#dab989');
  shape(c,coast(.88,-8),'#78955f');
  for(const path of paths)line(c,path,'#dfc493',9);
  for(const site of sites){
    oval(c,site.x,site.y,13,13,'#1d3938');
    c.fillStyle='#fbebbf';c.font='bold 31px system-ui';c.textAlign='center';
    c.fillText(String(sites.indexOf(site)+1),site.x,site.y-20);
  }
  oval(c,s.player.x,s.player.y,19,19,'#fff0b2');
  oval(c,s.player.x,s.player.y,10,10,'#b4533b');
}

// Used by the art build to produce the shipped PNG icons and catalog WebP.
export function drawArtwork(canvas) {
  const c=canvas.getContext('2d'), wide=canvas.width>canvas.height;
  c.setTransform(canvas.width/512,0,0,canvas.height/(wide?308:512),0,0);
  if(wide)c.translate(0,-100);
  const sky=c.createLinearGradient(0,58,0,501);
  sky.addColorStop(0,'#173b46');sky.addColorStop(.5,'#387271');sky.addColorStop(1,'#163643');
  rect(c,0,0,512,512,sky);
  oval(c,313,217,110,110,'#62917b');
  oval(c,313,217,89,89,'#e7bd77');
  for(let i=0;i<5;i++) rect(c,220-i*5,254+i*7,197+i*10,2,'#54888762');
  const islands=[
    [[0,312],[63,260],[102,272],[150,241],[197,281],[249,305],[293,287],[361,299],[418,268],[512,306],[512,373],[0,372]],
    [[0,357],[83,336],[132,295],[192,290],[223,334],[267,354],[331,309],[406,319],[469,342],[512,326],[512,391],[0,396]]
  ];
  shape(c,islands[0],'#2b5b58');shape(c,islands[1],'#366b5a');
  const rng=random(1081);
  for(let i=0;i<145;i++){
    const x=rng()*512,y=366+rng()*146,w=7+rng()*35;
    rect(c,x,y,w,1+i%3,i%4?'#81ccaf45':'#c9e2b370');
  }
  shape(c,[[67,428],[110,362],[184,354],[224,323],[317,325],[378,355],[411,408],[473,431],[432,445],[321,460],[161,455]],'#547d63');
  shape(c,[[67,428],[110,362],[184,354],[224,323],[317,325],[378,355],[411,408],[338,400],[273,372],[169,403]],'#8ba275');
  shape(c,[[72,428],[165,406],[264,400],[338,412],[412,409],[469,431],[423,442],[323,449],[167,445]],'#d2b17a');
  shape(c,[[111,359],[184,353],[224,324],[312,327],[354,344],[294,347],[255,376],[181,377],[160,393]],'#597463');
  shape(c,[[168,389],[221,369],[255,343],[271,347],[236,379],[191,399]],'#d6b982');
  for(const [x,y,s] of [[111,396,.87],[148,376,.73],[370,395,.75],[399,416,.92],[354,401,.56]]){
    c.save();c.translate(x,y);c.scale(s,s);palm(c,1);c.restore();
  }
  c.save();
  c.translate(263,347);c.scale(1.61,1.61);
  landmark(c,{x:0,y:0,kind:'beacon'},{beacon:true},0);
  c.restore();
  for (const [x,y,s] of [[397,186,1],[427,170,.8],[436,194,.68]]){
    line(c,[[x-8*s,y],[x-3*s,y-3*s],[x,y],[x+4*s,y-3*s],[x+9*s,y]],'#dfdcad',2);
  }
  if(!wide){
    c.strokeStyle='#dfa967';c.lineWidth=3;c.beginPath();c.arc(256,256,231,0,TAU);c.stroke();
    c.strokeStyle='#90ad86';c.lineWidth=1;c.beginPath();c.arc(256,256,240,0,TAU);c.stroke();
    shape(c,[[256,42],[262,58],[256,74],[250,58]],'#e6bc77');
  }
}
