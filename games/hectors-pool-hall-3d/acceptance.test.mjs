import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {extname} from 'node:path';
import {before,after,test} from 'node:test';
import {SAVE,newMatch} from './model.mjs';
import {cameraFor} from './renderer.mjs';

const {chromium,devices}=createRequire(import.meta.url)(process.env.POOL_PLAYWRIGHT || 'playwright');
const root=new URL('../../',import.meta.url);
const mime={'.html':'text/html','.json':'application/json','.webmanifest':'application/manifest+json',
  '.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp'};
const server=createServer(async (req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if (url.pathname.includes('%') || url.pathname.split('/').some(part=>part.startsWith('.'))) return res.writeHead(404).end();
    const path=new URL('.'+url.pathname,root);
    if (!path.href.startsWith(root.href)) return res.writeHead(404).end();
    const file=path.pathname.endsWith('/')?new URL('index.html',path):path;
    const content=await readFile(file);
    res.writeHead(200,{'Content-Type':mime[extname(file.pathname)] || 'application/octet-stream'});
    res.end(content);
  } catch {res.writeHead(404).end();}
});
let browser, origin, url;
before(async ()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
  url=origin+'/games/hectors-pool-hall-3d/';
  browser=await chromium.launch({executablePath:process.env.POOL_CHROMIUM || undefined,
    args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-logging']});
});
after(async ()=>{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
});
const load=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),SAVE);
const turn=(page,value)=>page.waitForFunction(value=>document.querySelector('#turn').textContent===value,value);

async function session(options,exercise,setup) {
  const context=await browser.newContext(options);
  try {
    if (setup) await setup(context);
    const page=await context.newPage();
    page.setDefaultTimeout(18000);
    const errors=[],external=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',request=>{if (!request.url().startsWith(origin+'/')) external.push(request.url());});
    await exercise(page,context);
    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
  } finally {await context.close();}
}
async function rack(page, mode) {
  await page.locator('#mode').selectOption(mode);
  await page.getByRole('button',{name:'New rack',exact:true}).click();
}
async function webgl(page) {
  await page.waitForSelector('#stage[data-renderer=webgl]');
  await page.waitForFunction(()=>{
    const canvas=document.querySelector('#scene'),gl=canvas.getContext('webgl');
    if (canvas.width<300 || !gl || gl.getError()) return false;
    const sample=new Uint8Array(canvas.width*canvas.height*4);
    gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,sample);
    const colors=new Set();
    for (let i=0;i<sample.length;i+=64) colors.add(sample[i]*65536+sample[i+1]*256+sample[i+2]);
    return colors.size>40;
  });
}

test('desktop Chromium opens the separate Hub card and plays a keyboard break',async ()=>{
  await session({viewport:{width:1365,height:900}},async page=>{
    await page.goto(origin+'/games/?genre=sports');
    assert.equal(await page.getByRole('link',{name:"Play Hector's Pool Hall",exact:true}).getAttribute('href'),'/games/hectors-pool-hall/');
    await page.getByRole('link',{name:"Play Hector's Pool Hall 3D",exact:true}).click();
    assert.equal(page.url(),url);
    await webgl(page);
    if (process.env.POOL_COVER) await page.locator('#stage').screenshot({path:process.env.POOL_COVER});
    await page.locator('#opponent').selectOption('1');
    await page.locator('#difficulty').selectOption('5');
    await rack(page,'10-ball');
    assert.ok(await page.locator('#call').isVisible());
    await page.locator('#call').selectOption('4');
    await page.locator('#camera').selectOption('end');
    await page.locator('#table').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    const shot=await load(page);
    assert.equal(shot.match.shot.calledPocket,4);
    assert.equal(shot.match.opponent,1);
    assert.equal(shot.match.difficulty,5);
    await turn(page,'Balls moving');
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).match.shot===null,SAVE);
    assert.notDeepEqual((await load(page)).match.balls,newMatch('10-ball').balls);
  });
});

test('Android Chromium emulation at 390px taps a shot, resumes offline, and keeps caches and saves isolated',async ()=>{
  await session({...devices['Pixel 7'],viewport:{width:390,height:844}},async (page,context)=>{
    await page.goto(url);
    await webgl(page);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL.includes('hectors-pool-hall-3d'));
    await page.evaluate(async ()=>{
      const cache=await caches.open('sohstx-hectors-pool-hall-v9');
      await cache.put('/legacy-cache-marker',new Response('original'));
      localStorage.setItem('original-pool-marker','unchanged');
    });
    await rack(page,'practice');
    await page.locator('#camera').selectOption('overhead');
    const bounds=await page.locator('#table').boundingBox();
    const [x,y]=cameraFor('overhead',bounds.width,bounds.height).project(620,285,12);
    await page.touchscreen.tap(bounds.x+x,bounds.y+y);
    await page.getByRole('button',{name:'Shoot',exact:true}).tap();
    await turn(page,'Balls moving');
    assert.ok((await load(page)).match.balls[0].vy>.05);
    await context.setOffline(true);
    await page.reload();
    assert.equal((await load(page)).match.mode,'practice');
    assert.equal((await load(page)).camera,'overhead');
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).match.shot===null,SAVE);
    assert.notDeepEqual((await load(page)).match.balls,newMatch('practice').balls);
    const settled=await load(page);
    await page.reload();
    assert.deepEqual(await load(page),settled);
    await page.goto(url+'install.html');
    await page.waitForFunction(()=>document.querySelector('#offline').textContent==='Ready to play offline.');
    assert.deepEqual(await page.evaluate(async ()=>({
      legacy:await (await caches.match('/legacy-cache-marker')).text(),
      local:localStorage.getItem('original-pool-marker'),
      unexpected:await caches.match('/games/catalog.json')!==undefined
    })),{legacy:'original',local:'unchanged',unexpected:false});
  });
});

test('the current rack remains playable after a WebGL context loss',async ()=>{
  await session({},async page=>{
    await page.goto(url);
    await webgl(page);
    await page.locator('#scene').evaluate(canvas=>canvas.getContext('webgl').getExtension('WEBGL_lose_context').loseContext());
    await page.waitForSelector('#stage[data-renderer="2d"]');
    assert.equal((await load(page)).match.mode,'8-ball');
    await page.getByRole('button',{name:'Shoot',exact:true}).click();
    await turn(page,'Balls moving');
  });
});

test('WebGL disabled still plays, and stored text cannot inject markup',async ()=>{
  await session({},async page=>{
    await page.goto(url);
    await page.waitForSelector('#stage[data-renderer="2d"]');
    assert.ok(await page.locator('#fallback').isVisible());
    assert.equal(await page.locator('#status img').count(),0);
    assert.match(await page.locator('#status').textContent(),/<img /);
    await rack(page,'cutthroat');
    assert.match(await page.locator('#score').textContent(),/Opponent 2/);
    await page.getByRole('button',{name:'Shoot',exact:true}).click();
    await turn(page,'Balls moving');
  },context=>context.addInitScript(({key,match})=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...options){
      return type.startsWith('webgl')?null:get.call(this,type,...options);
    };
    match.message='<img src=x onerror=alert(1)>';
    localStorage.setItem(key,JSON.stringify({version:1,match,camera:'hall',power:85,calledPocket:0}));
  },{key:SAVE,match:newMatch('8-ball')}));
});
