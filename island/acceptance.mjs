import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, extname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { SAVE_KEY } from './model.mjs';
import { HOME, sites } from './world.mjs';

const require=createRequire(import.meta.url);
const { chromium }=require(process.env.ISLAND_PLAYWRIGHT || 'playwright-core');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const shared=new Set(['/sohstx-brand.css','/games/install.js','/games/hub.css','/games/shared/controls.css',
  '/games/shared/legacy-storage.js','/games/shared/touch-controls.mjs']);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
  '.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'};
let oldWorker=false;
let traceUpgrade;
const server=createServer(async(req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  traceUpgrade?.push(pathname);
  if(pathname==='/favicon.ico') return res.writeHead(204).end();
  if(pathname==='/island-test') return res.writeHead(200,{'Content-Type':'text/html'}).end('<title>Island test</title>');
  if(oldWorker&&pathname==='/island/sw.js') return res.writeHead(200,{'Content-Type':'text/javascript'}).end(
    "self.addEventListener('install',e=>e.waitUntil(caches.open('sohstx-island-v4').then(()=>self.skipWaiting())));"+
    "self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));"
  );
  if(!shared.has(pathname)&&!/^\/island\/(?:[a-z0-9.-]+)?$/.test(pathname))return res.writeHead(404).end();
  const file=resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
  try {
    const data=await readFile(file);
    res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'}).end(data);
  } catch {res.writeHead(404).end();}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base='http://127.0.0.1:'+server.address().port;
const launches={
  executablePath:process.env.ISLAND_CHROMIUM || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless:true, chromiumSandbox:process.env.ISLAND_ISOLATED_HOST!=='1'
};
let persistent;
const profiles=[];
async function openProfile(options={}){
  const profile=await mkdtemp(resolve(tmpdir(),'island-qa-'));
  profiles.push(profile);
  return chromium.launchPersistentContext(profile,{...launches,...options});
}

async function finishExpedition(page){
  await page.locator('#pause').click();
  await page.locator('summary').click();
  const visit=async(...waypoints)=>{
    const result=await page.evaluate(({waypoints,key})=>{
      const read=()=>JSON.parse(localStorage.getItem(key)).player;
      for(const [x,y] of waypoints){
        let reached=false;
        for(let i=0;i<90;i++){
          const p=read(), dx=x-p.x,dy=y-p.y;
          if(Math.abs(dx)<14&&Math.abs(dy)<14){reached=true;break;}
          const vector=Math.abs(dx)>Math.abs(dy)?[Math.sign(dx),0]:[0,Math.sign(dy)];
          document.querySelector('[data-step="'+vector.join(',')+'"]').click();
        }
        if(!reached)return {target:{x,y},at:read()};
      }
      return null;
    },{waypoints,key:SAVE_KEY});
    assert.equal(result,null,JSON.stringify(result));
  };
  const landmark=id=>{
    const {x,y}=sites.find(site=>site.id===id);
    return [x,y];
  };
  const act=async(label)=>{
    assert.equal(await page.locator('#interact').innerText(),label);
    assert.equal(await page.locator('#interact').getAttribute('aria-disabled'),'false');
    await page.locator('#guide-action').click();
  };
  await visit(landmark('stone'));
  await act('Chip basalt');
  await visit(landmark('lodge'));
  await act('Make trail kit');
  await visit(landmark('wood'));
  await act('Gather driftwood');
  await visit([1030,510]);
  await act('Repair footbridge');
  await visit([1106,510],landmark('cave'));
  if((await page.locator('#tide').innerText())==='High tide') await page.getByRole('button',{name:/Heat wave/}).click();
  await act('Recover tideglass');
  await visit([1106,510],[1030,510],landmark('wreck'));
  await act('Search the wreck');
  await visit(landmark('wood'));
  await act('Gather driftwood');
  await visit(landmark('stone'));
  await act('Chip basalt');
  await visit(landmark('beacon'));
  await act('Light the beacon');
  assert.equal(await page.locator('#goal').innerText(),'Signal received');
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#goal').textContent==='Signal received');
}

try {
  for(const mobile of [false,true]){
    const width=mobile?390:1366,height=mobile?844:900;
    const context=persistent=await openProfile({
      viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,
      userAgent:mobile?'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36':undefined,
      reducedMotion:mobile?'reduce':'no-preference'
    });
    const page=context.pages()[0];
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{if(response.status()>=400)errors.push(response.url()+' '+response.status());});
    const cdp=await context.newCDPSession(page);

    await page.goto(base+'/island-test');
    await page.evaluate(async()=>{
      await caches.open('sohstx-island-v4');
      await caches.open('sohstx-unrelated-test');
    });
    await page.goto(base+'/island/');
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    assert.ok(await page.evaluate(async()=>{
      const keys=await caches.keys();
      return !keys.includes('sohstx-island-v4')&&keys.includes('sohstx-unrelated-test');
    }));
    const manifest=await page.evaluate(async()=>await (await fetch('./manifest.webmanifest')).json());
    assert.equal(manifest.id,'/island/');
    assert.equal(manifest.start_url,'/island/');
    assert.equal(manifest.scope,'/island/');
    assert.equal(manifest.display,'standalone');
    assert.deepEqual(manifest.icons.map(i=>i.sizes),['192x192','512x512']);
    const installability=await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(installability.installabilityErrors,[]);
    await page.waitForFunction(()=>{
      const canvas=document.querySelector('#scene');
      return canvas.getContext('2d').getImageData(canvas.width/2,canvas.height/2,1,1).data.some((value,i)=>i<3&&value>16);
    });

    const layout=await page.evaluate(()=>{
      const box=id=>document.getElementById(id).getBoundingClientRect().toJSON();
      const stick=document.querySelector('[data-stick]').getBoundingClientRect().toJSON();
      const canvas=document.getElementById('scene');
      const area=canvas.getBoundingClientRect();
      const image=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
      const colors=new Set();
      for (let i=0;i<image.data.length;i+=4096) colors.add(image.data.slice(i,i+3).join(','));
      const visibleButtons=[...document.querySelectorAll('button,a')].filter(b=>b.getBoundingClientRect().width&&b.getBoundingClientRect().height);
      return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,stick,action:box('interact'),
        sprint:box('sprint'),canvas:area.toJSON(),colors:colors.size,
        small:visibleButtons.filter(b=>b.getBoundingClientRect().height<44).map(b=>b.id||b.textContent)};
    });
    assert.equal(layout.width,width);
    assert.equal(layout.scrollWidth,width);
    assert.ok(layout.colors>35,'canvas should contain rendered artwork');
    assert.equal(layout.small.length,0,JSON.stringify(layout.small));
    assert.ok(layout.canvas.bottom<layout.action.top);
    if(mobile){
      assert.ok(layout.stick.width>=70);
      assert.ok(layout.stick.right<layout.action.left);
      assert.ok(layout.sprint.bottom<layout.action.top);
      assert.ok(layout.action.bottom<height);
    }
    const contrasts=await page.evaluate(()=>{
      const luminance=rgb=>rgb.match(/\d+/g).slice(0,3).map(channel=>{
        const value=Number(channel)/255;
        return value<=.04045?value/12.92:((value+.055)/1.055)**2.4;
      }).reduce((sum,value,i)=>sum+value*[.2126,.7152,.0722][i],0);
      return [
        ['h1','rgb(41,68,60)'], ['#goal-detail','rgb(76,73,51)'],
        ['#phase','rgb(76,73,51)'],['#pack .good','rgb(38,65,59)'],
        ['#weather','rgb(76,73,51)'],['#interact'],['#sprint'],['#chart'],['#pause'],
        ['#expedition'],['#crew','rgb(38,65,59)'],['#powers small','rgb(41,73,67)']
      ].map(([selector,background])=>{
        const style=getComputedStyle(document.querySelector(selector));
        const a=luminance(style.color),b=luminance(background||style.backgroundColor);
        return {selector,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
      });
    });
    for(const sample of contrasts) assert.ok(sample.ratio>=4.5,JSON.stringify(sample));

    if(process.env.ISLAND_SCREENSHOTS) await page.screenshot({path:resolve(process.env.ISLAND_SCREENSHOTS,mobile?'island-mobile.png':'island-desktop.png')});
    if(!mobile&&process.env.ISLAND_BUILD_ART) {
      const assets=await page.evaluate(async()=>{
        const { drawArtwork }=await import('./renderer.mjs');
        const canvas=document.createElement('canvas');
        return [[192,192,'image/png'],[512,512,'image/png'],[900,540,'image/webp']].map(([w,h,type])=>{
          canvas.width=w;canvas.height=h;drawArtwork(canvas);
          return canvas.toDataURL(type,.89).split(',')[1];
        });
      });
      const files=['island/icon-192.png','island/icon-512.png','games/art/island.webp'];
      await Promise.all(files.map((file,i)=>writeFile(resolve(root,file),Buffer.from(assets[i],'base64'))));
    }

    const save=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE_KEY);
    const interact=page.locator('#interact');
    assert.equal(await interact.innerText(),'Rest at the fire');
    if(mobile){
      const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
      await page.evaluate(()=>{
        window.touchTrace=[];
        for(const type of ['pointerdown','pointerup','pointercancel','lostpointercapture','blur'])
          window.addEventListener(type,event=>window.touchTrace.push([type,event.pointerId,event.button,event.clientX,event.clientY,event.target.id||event.target.className]),true);
      });
      const stick=layout.stick;
      const finger={x:stick.x+stick.width*.20,y:stick.y+stick.height*.79,id:0};
      await touch('touchStart',[finger]);
      assert.equal(await page.locator('[data-stick]').getAttribute('data-held'),'',JSON.stringify({
        finger,trace:await page.evaluate(({x,y})=>[window.touchTrace,document.elementFromPoint(x,y)?.className],finger)
      }));
      await delay(490);
      const sprint=layout.sprint;
      await touch('touchStart',[finger,{x:sprint.x+sprint.width*.5,y:sprint.y+sprint.height*.5,id:1}]);
      assert.equal(await page.locator('#sprint').getAttribute('aria-pressed'),'true');
      assert.equal(await page.locator('[data-stick]').getAttribute('data-held'),'',JSON.stringify(await page.evaluate(()=>window.touchTrace)));
      await delay(110);
      await touch('touchEnd',[]);
      assert.equal(await page.locator('[data-stick]').getAttribute('data-held'),null);
      await page.waitForFunction(()=>document.querySelector('#interact').textContent==='Gather driftwood');
      await interact.tap();
    } else {
      await page.locator('#scene').focus();
      assert.equal(await page.locator('#scene').evaluate(el=>el.matches(':focus-visible')),true);
      await page.keyboard.down('a');
      await page.keyboard.down('s');
      await delay(670);
      await page.keyboard.up('a');
      await page.keyboard.up('s');
      await page.waitForFunction(()=>document.querySelector('#interact').textContent==='Gather driftwood');
      await page.keyboard.press('e');
    }
    await page.waitForFunction(()=>document.querySelector('#pack-wood').textContent==='2');
    const before=await save();
    assert.ok(before.player.x<HOME.x-30&&before.player.y>HOME.y+30,JSON.stringify(before.player));
    assert.equal(before.pack.wood,2);
    assert.match(await page.getByRole('status').first().innerText(),/\+2 in pack/);

    await page.locator('#chart').click();
    assert.equal(await page.getByRole('dialog').count(),1);
    assert.equal(await page.locator(':focus').innerText(),'Close');
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(),0);
    assert.equal(await page.locator(':focus').getAttribute('id'),'chart');
    await page.locator('#camp').click();
    assert.equal(await page.locator('#controls').isVisible(),false);
    await page.locator('#speed').click();
    assert.equal(await page.locator('#speed').innerText(),'2×');
    await page.locator('#powers button').first().click();
    assert.match(await page.locator('#weather').innerText(),/Spring rain/);
    await page.locator('#expedition').click();
    assert.equal(await page.locator('#speed').innerText(),'1×');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#pause').getAttribute('aria-pressed'),'true');
    await page.locator('#pause').click();

    const frameTimes=await page.evaluate(async()=>{
      const values=[];
      let previous=performance.now();
      for(let i=0;i<45;i++)await new Promise(ok=>requestAnimationFrame(now=>{values.push(now-previous);previous=now;ok();}));
      return {median:values.slice(1).sort((a,b)=>a-b)[21],longFrames:values.filter(x=>x>50).length};
    });
    assert.ok(frameTimes.median<45,JSON.stringify(frameTimes));

    await page.goto(base+'/island/install.html');
    await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
    await context.setOffline(true);
    await page.reload();
    assert.equal(await page.getByRole('heading',{name:'Install Driftwood Isle'}).count(),1);
    const cachedIcons=await page.evaluate(async()=>{
      return Promise.all([192,512].map(async size=>{
        const response=await fetch('./icon-'+size+'.png');
        const bitmap=await createImageBitmap(await response.blob());
        const dimensions=[bitmap.width,bitmap.height];
        bitmap.close();
        return dimensions;
      }));
    });
    assert.deepEqual(cachedIcons,[[192,192],[512,512]]);
    await page.getByRole('link',{name:'Play game'}).click();
    await page.waitForFunction(()=>document.querySelector('#pack-wood').textContent==='2');
    await page.locator('#camp').click();
    assert.equal(await page.locator('#speed').innerText(),'2×');
    await page.locator('#speed').click();
    assert.equal((await save()).speed,4);
    await page.locator('#expedition').click();
    if(mobile){
      const stick=await page.locator('[data-stick]').boundingBox();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{
        x:stick.x+stick.width*.8,y:stick.y+stick.height*.21
      }]});
      await delay(650);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    } else {
      await page.locator('#scene').focus();
      await page.keyboard.down('d');
      await page.keyboard.down('w');
      await delay(550);
      await page.keyboard.up('d');
      await page.keyboard.up('w');
    }
    await page.locator('#pause').click();
    const after=await save();
    assert.ok(after.player.x>before.player.x+30&&after.player.y<before.player.y-30);
    assert.equal(after.pack.wood,2);
    if(!mobile) await finishExpedition(page);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({mobile,width,height,browser:(await cdp.send('Browser.getVersion')).product,colors:layout.colors,
      targetSize:'44px+',contrast:Math.min(...contrasts.map(sample=>sample.ratio)).toFixed(2),
      offline:true,offlineBeacon:!mobile,installabilityErrors:installability.installabilityErrors,frameTimes,errors}));
    await context.close();
    persistent=null;
  }
  const context=persistent=await openProfile();
  const page=context.pages()[0];
  await page.goto(base+'/island-test');
  await page.evaluate(key=>localStorage.setItem(key,JSON.stringify({
    time:493,food:43,water:57,shelter:63,vitality:81,energy:5,effect:0,until:500,won:true,
    ended:false,paused:true,speed:4,logs:['Day 11 · Original journal'],
    people:Array.from({length:17},()=>({x:450,y:290,job:2,work:5,face:-1}))
  })),SAVE_KEY);
  traceUpgrade=[];
  oldWorker=true;
  await page.goto(base+'/island/install.html');
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  assert.ok(await page.evaluate(async()=>(await caches.keys()).includes('sohstx-island-v4')));
  oldWorker=false;
  await page.evaluate(async()=>{
    navigator.serviceWorker.addEventListener('controllerchange',()=>{window.workerUpdated=true;},{once:true});
    await (await navigator.serviceWorker.ready).update();
  });
  await page.waitForFunction(()=>window.workerUpdated===true&&navigator.serviceWorker.controller?.state==='activated');
  const upgradeCache=await page.evaluate(async()=>{
    const cache=await caches.open('sohstx-island-v5');
    return {location:location.href, scope:(await navigator.serviceWorker.ready).scope,
      caches:await caches.keys(), status:(await cache.match(new URL('./',location.href)))?.status};
  });
  assert.equal(upgradeCache.status,200,JSON.stringify({upgradeCache,traceUpgrade}));
  assert.ok(!upgradeCache.caches.includes('sohstx-island-v4'));
  await context.setOffline(true);
  await page.getByRole('link',{name:'Play game'}).click();
  await page.waitForURL(base+'/island/');
  await page.waitForFunction(()=>document.querySelector('#food').textContent==='43');
  assert.equal(await page.locator('#goal').innerText(),'Free play');
  assert.equal(await page.locator('#camp').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#speed').innerText(),'4×');
  assert.match(await page.locator('#journal').innerText(),/Original journal/);
  await page.locator('#expedition').click();
  assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).version,SAVE_KEY),2);
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#food').textContent==='43');
  assert.equal(await page.locator('#expedition').getAttribute('aria-pressed'),'true');
  console.log('Active v4 worker upgraded from the install route. Legacy storage migration and offline reload passed.');
  await context.close();
  persistent=null;
} finally {
  await persistent?.close();
  server.close();
  for(const profile of profiles){
    if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('island-qa-'))
      await rm(profile,{recursive:true,force:true,maxRetries:3});
  }
}
