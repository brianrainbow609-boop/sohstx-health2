import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const directory=dirname(fileURLToPath(import.meta.url));
const root=resolve(directory,'..');
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css',
  '.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp'};
const shared=new Set(['/sohstx-brand.css','/games/install.js','/games/shared/controls.css',
  '/games/shared/legacy-storage.js']);
const server=createServer(async(req,res)=>{
  const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=resolve(root,'.'+path+(path.endsWith('/')?'index.html':''));
  if(path==='/favicon.ico') { res.writeHead(204).end(); return; }
  if(path==='/rivals-test-preflight') {
    res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Rivals test preflight</title>');
    return;
  }
  if(!shared.has(path) && !(path.startsWith('/tire-shots-rival/') && dirname(file)!==root
    && (file.startsWith(directory+'\\')||file.startsWith(directory+'/')))) { res.writeHead(403).end(); return; }
  try {
    const content=await readFile(file);
    res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(content);
  } catch { res.writeHead(404).end(); }
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base='http://127.0.0.1:'+server.address().port;
const dir=await mkdtemp(join(tmpdir(),'rivals-cdp-'));
const executable=process.env.RIVALS_CHROMIUM || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const isolatedHost=process.env.RIVALS_ISOLATED_HOST==='1'?['--no-sandbox']:[];
const browser=spawn(executable,[...isolatedHost,'--headless=new','--disable-gpu','--disable-background-networking',
  '--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+dir,'about:blank'],
  {windowsHide:true,stdio:['ignore','ignore','pipe']});
let diagnostics='';
browser.stderr.on('data',chunk=>{diagnostics=(diagnostics+chunk).slice(-6000);});

async function until(fn,label) {
  for(let i=0;i<140;i++) {
    const result=await fn();
    if(result) return result;
    await delay(80);
  }
  throw Error('Timed out: '+label);
}

function connection(url) {
  const socket=new WebSocket(url);
  const handlers=new Map(), waiting=new Map();
  let id=0;
  socket.addEventListener('message',event=>{
    const message=JSON.parse(event.data);
    if(message.id) {
      const callback=waiting.get(message.id);
      waiting.delete(message.id);
      if(message.error) callback?.reject(Error(message.error.message));
      else callback?.resolve(message.result);
    } else handlers.get(message.method)?.(message.params);
  });
  const opened=new Promise((ok,fail)=>{
    socket.addEventListener('open',ok,{once:true});
    socket.addEventListener('error',fail,{once:true});
  });
  socket.addEventListener('close',()=>{
    for(const {reject} of waiting.values()) reject(Error('CDP socket closed'));
    waiting.clear();
  });
  return {handlers,close:()=>socket.close(),async send(method,params={}) {
    await Promise.race([opened,delay(5000,undefined,{ref:false}).then(()=>{throw Error('CDP open timeout');})]);
    const next=++id;
    return new Promise((resolve,reject)=>{
      waiting.set(next,{resolve,reject});
      delay(12000,undefined,{ref:false}).then(()=>{
        if(waiting.delete(next)) reject(Error('CDP timeout: '+method));
      });
      socket.send(JSON.stringify({id:next,method,params}));
    });
  }};
}

const evidence=[];
let active;
try {
  const port=await Promise.race([
    until(async()=>{try{return (await readFile(join(dir,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];}catch{}},'Edge debugging port'),
    new Promise((_,reject)=>{
      browser.once('error',reject);
      browser.once('exit',code=>reject(Error('Chromium exited with code '+code)));
    })
  ]);
  const endpoint='http://127.0.0.1:'+port;
  console.log('Chromium listening on loopback');
  for(const mobile of [false,true]) {
    console.log(mobile?'Testing Android touch':'Testing desktop keyboard');
    const target=await (await fetch(endpoint+'/json/new?about:blank',{method:'PUT'})).json();
    active=connection(target.webSocketDebuggerUrl);
    const {send,handlers}=active;
    const errors=[];
    handlers.set('Runtime.exceptionThrown',e=>errors.push(e.exceptionDetails.exception?.description??e.exceptionDetails.text));
    handlers.set('Network.responseReceived',e=>{if(e.response.status>=400) errors.push(e.response.url+' '+e.response.status);});
    await send('Runtime.enable');
    const browserVersion=(await send('Browser.getVersion')).product;
    await send('Page.enable');
    await send('Network.enable');
    const width=mobile?390:1366, height=mobile?844:900;
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
    if(mobile) {
      await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
      await send('Network.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',platform:'Android'});
    }
    const evaluate=async expression=>{
      const response=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
      if(response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description??response.exceptionDetails.text);
      return response.result.value;
    };
    const exists=(expression,label)=>until(async()=>{
      try {return await evaluate(expression);} catch(error) {
        if(!/execution context|context with specified id/i.test(error.message)) throw error;
      }
    },label);
    const game=base+'/tire-shots-rival/';
    if(!mobile) {
      await send('Page.navigate',{url:base+'/rivals-test-preflight'});
      await exists("document.title==='Rivals test preflight'",'preflight');
      await evaluate(`(async()=>{
        localStorage.setItem('tireShotsRival', JSON.stringify({me:1,enemy:0,wins:7,points:44,round:12}));
        await caches.open('sohstx-tire-shop-rivals-v5');
        await caches.open('unrelated-test-cache');
      })()`);
    }
    await send('Page.navigate',{url:game});
    await exists('!!navigator.serviceWorker?.controller','service worker control');
    if(mobile) {
      await evaluate("localStorage.removeItem('tireShotsRival')");
      await send('Page.reload');
    }
    await exists("document.querySelector('#start')?.textContent==='Start wave 1' && !document.querySelector('#start').disabled",'briefing');
    assert.ok(await evaluate('document.documentElement.scrollWidth === document.documentElement.clientWidth && innerWidth === '+width));
    if(!mobile && process.env.RIVALS_BUILD_ART==='1') {
      for(const [path,w,h,format] of [['icon-192.png',192,192,'png'],['icon-512.png',512,512,'png'],
        ['../games/art/tire-shop-rivals.webp',800,450,'webp']]) {
        const data=await evaluate(`(async()=>{
          const {drawBrandArt}=await import('./garage-art.mjs');
          const canvas=document.createElement('canvas');
          canvas.width=${w}; canvas.height=${h};
          drawBrandArt(canvas,${w===h});
          return canvas.toDataURL('image/${format}',.91).split(',')[1];
        })()`);
        await writeFile(resolve(directory,path),Buffer.from(data,'base64'));
      }
    }
    const manifest=await evaluate("fetch('./manifest.webmanifest').then(response=>response.json())");
    assert.equal(manifest.id,'/tire-shots-rival/');
    assert.equal(manifest.scope,'/tire-shots-rival/');
    assert.equal(manifest.start_url,'./');
    for(const size of [192,512]) {
      const imageWidth=await evaluate(`(async()=>{const image=new Image(); image.src='./icon-${size}.png'; await image.decode(); return image.naturalWidth;})()`);
      assert.equal(imageWidth,size);
    }
    const selector=id=>JSON.stringify(id);
    const click=id=>evaluate('document.getElementById('+selector(id)+').click()');
    if(!mobile) {
      const cacheNames=await evaluate('caches.keys()');
      assert.ok(!cacheNames.includes('sohstx-tire-shop-rivals-v5'));
      assert.ok(cacheNames.includes('unrelated-test-cache'));
      assert.equal(await evaluate("document.querySelector('#fighter').value"),'erasmo');
      assert.match(await evaluate("document.querySelector('#record').textContent"),/44 parts · 7 W/);
      await evaluate("document.querySelector('[aria-label^=\"Upgrade Power\"]').click()");
      assert.equal(await evaluate("JSON.parse(localStorage.getItem('tireShotsRival')).round"),12);
      assert.equal(await evaluate("JSON.parse(localStorage.getItem('tireShotsRival')).strength"),2);
    }
    await click('sound');
    await click('start');
    let offlineWave=1;
    if(mobile) {
      assert.equal(await evaluate("innerWidth"),390);
      assert.equal(await evaluate("matchMedia('(pointer: coarse)').matches"),true);
      const rect=sel=>evaluate('(()=>{const r=document.querySelector('+JSON.stringify(sel)+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
      const pad=await rect('#stick'), strike=await rect('[data-action=strike]');
      const touch=(type,touchPoints)=>send('Input.dispatchTouchEvent',{type,touchPoints});
      const drag={x:pad.x+31,y:pad.y,id:1};
      const jab={...strike,id:2};
      try {
        await touch('touchStart',[drag]);
        await delay(260);
        await touch('touchStart',[drag,jab]);
        await exists("Number(document.querySelector('#score').textContent)>0",'mobile attacks connect');
      } finally { await touch('touchEnd',[]); }
      assert.equal(await evaluate("document.querySelector('#stick i').style.transform"),'');
      assert.equal(await evaluate("document.querySelector('[data-action=strike]').dataset.held"),'false');
      const dodge=await rect('[data-action=dodge]');
      await touch('touchStart',[{...dodge,id:3}]);
      await touch('touchEnd',[]);
      await exists("document.querySelector('#stamina').value<95",'mobile dodge spends stamina');
    } else {
      const key=(type,code)=>send('Input.dispatchKeyEvent',{type,code,key:code.startsWith('Key')?code[3].toLowerCase():code});
      await key('keyDown','KeyD');
      await delay(375);
      await key('keyUp','KeyD');
      await key('keyDown','KeyJ');
      await exists("Number(document.querySelector('#score').textContent)>0",'desktop attacks connect');
      await key('keyUp','KeyJ');
      await key('keyDown','Escape');
      await key('keyUp','Escape');
      assert.equal(await evaluate("document.querySelector('#start').textContent"),'Resume');
      await click('start');
      await key('keyDown','KeyJ');
      await exists("document.querySelector('#headline').textContent==='Bay cleared.'",'desktop wave clear');
      await key('keyUp','KeyJ');
      const saved=await evaluate("JSON.parse(localStorage.getItem('tireShotsRival'))");
      assert.equal(saved.wave,2);
      assert.equal(saved.round,13);
      assert.equal(saved.wins,8);
      assert.ok(saved.points>44);
      offlineWave=2;
    }
    const playedScore=await evaluate("Number(document.querySelector('#score').textContent)");
    if(process.env.RIVALS_SCREENSHOTS) {
      const screenshot=await send('Page.captureScreenshot',{format:'png'});
      await writeFile(join(process.env.RIVALS_SCREENSHOTS,mobile?'rivals-android.png':'rivals-desktop.png'),
        Buffer.from(screenshot.data,'base64'));
    }
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await send('Page.reload');
    await exists("document.querySelector('#start')?.textContent==='Start wave "+offlineWave+"' && !document.querySelector('#start').disabled",'offline game reload');
    await evaluate("document.querySelector('#motion-panel').open=true");
    await click('motion-replay');
    await exists("(()=>{const c=document.querySelector('#motion-preview');return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((value,i)=>i%4===3 && value>0);})()",'offline sprite workshop');
    await click('start');
    assert.equal(await evaluate("document.querySelector('#overlay').hidden"),true);
    await send('Page.navigate',{url:game+'install.html'});
    await exists("document.querySelector('#native-install')!==null",'offline install page');
    assert.deepEqual(errors,[]);
    evidence.push({device:mobile?'Android touch emulation':'desktop keyboard',browserVersion,width,height,playedScore,
      offlineWave,offlineGame:true,offlineWorkshop:true,offlineInstallPage:true,manifestIcons:[192,512],errors});
    active.close();
    active=null;
    await fetch(endpoint+'/json/close/'+target.id);
  }
  console.log(JSON.stringify(evidence,null,2));
  if(process.env.RIVALS_EVIDENCE) await writeFile(process.env.RIVALS_EVIDENCE,JSON.stringify(evidence,null,2)+'\n');
} catch(error) {
  console.error(diagnostics);
  throw error;
} finally {
  active?.close();
  browser.kill();
  server.close();
  await delay(350);
  await rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:150}).catch(()=>{});
}
