import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, extname, join, resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

// Loopback/CDP harness follows the repository’s tire-shots-rival acceptance script.
const mount = '/rigging-pro/';
const files = new Set(['index.html','style.css','app.mjs','math.mjs','records.mjs','models.mjs',
  'sw.js','manifest.webmanifest','icon-192.png','icon-512.png']);
const mime = {'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css',
  '.webmanifest':'application/manifest+json','.png':'image/png'};
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/favicon.ico') return res.writeHead(204).end();
  if (!path.startsWith(mount)) return res.writeHead(404).end();
  const file = path.slice(mount.length) || 'index.html';
  if (!files.has(file)) return res.writeHead(404).end();
  try {
    const data = await readFile(new URL(file, import.meta.url));
    res.writeHead(200, {'content-type':mime[extname(file)]}).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const base='http://127.0.0.1:'+server.address().port;
const dir=await mkdtemp(join(tmpdir(),'rigging-pro-cdp-'));
const executable=process.env.RIGGING_CHROMIUM || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const isolatedHost=process.env.RIGGING_ISOLATED_HOST==='1'?['--no-sandbox']:[];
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
    await send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dir});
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

    const app = base + mount;
    const click = selector => evaluate('document.querySelector('+JSON.stringify(selector)+').click()');
    const visible = id => exists('document.getElementById('+JSON.stringify(id)+')?.hidden===false', id);
    const select = async (selector, value) => evaluate(`(() => {
      const input = document.querySelector(${JSON.stringify(selector)});
      input.value = ${JSON.stringify(value)};
      input.dispatchEvent(new Event('input',{bubbles:true}));
      input.dispatchEvent(new Event('change',{bubbles:true}));
      return input.value;
    })()`);
    const text = id => evaluate('document.getElementById('+JSON.stringify(id)+').textContent');
    const go = async id => {
      await evaluate('location.hash='+JSON.stringify(id));
      await visible(id);
      assert.ok(await evaluate('document.documentElement.scrollWidth === document.documentElement.clientWidth && innerWidth === '+width));
    };
    await send('Page.navigate',{url:app});
    await exists("navigator.serviceWorker?.controller?.scriptURL.endsWith('/rigging-pro/sw.js')",'scoped service worker');
    await exists("!!document.querySelector('#metrics strong')",'records ready');
    const manifest = await evaluate("fetch('./manifest.webmanifest').then(r=>r.json())");
    assert.equal(manifest.id, mount);
    for (const key of ['start_url','scope']) assert.equal(new URL(manifest[key], app).href, app);
    for (const size of [192,512]) {
      const imageWidth = await evaluate(`(async()=>{const image=new Image();image.src='./icon-${size}.png';await image.decode();return image.naturalWidth})()`);
      assert.equal(imageWidth, size);
    }

    if (mobile) {
      const point = await evaluate(`(() => {
        const rect = document.querySelector('nav a[href="#equipment"]').getBoundingClientRect();
        return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
      })()`);
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    } else {
      await evaluate(`document.querySelector('nav a[href="#equipment"]').focus()`);
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
    }
    await visible('equipment');
    await click('#new-equipment');
    const asset = mobile ? 'Mobile fixture' : 'Desktop fixture';
    await select('#equipment-form [name=name]', asset);
    await select('#equipment-form [name=source]', 'Fixture manual revision 2, p. 7');
    await click('#equipment-form [type=submit]');
    await exists(`document.querySelector('#equipment-list').textContent.includes(${JSON.stringify(asset)})`,'equipment saved');

    await go('jobs');
    await click('#new-job');
    const job = mobile ? 'Mobile offline report' : 'Desktop offline report <draft>';
    await select('#job-form [name=name]', job);
    await select('#job-form [name=status]', 'Review requested');
    await select('#job-form [name=check-condition]', 'Follow-up needed');
    await select('#job-form [name=inspection]', 'Fixture inspection note');
    const assetId = await evaluate(`[...document.querySelector('#job-form [name=equipmentId]').options].find(option=>option.text===${JSON.stringify(asset)}).value`);
    await select('#job-form [name=equipmentId]', assetId);
    await click('#job-form [type=submit]');
    await exists(`document.querySelector('#job-list').textContent.includes(${JSON.stringify(job)})`,'plan saved');

    await go('math');
    await select('#model','slingTension');
    await select('#inputs [name=force]','100');
    await select('#inputs [name=angle]','0');
    await click('#math-form [type=submit]');
    assert.match(await text('result'), /between 0.1 and 90/);
    await select('#inputs [name=angle]','30');
    await click('#math-form [type=submit]');
    assert.match(await text('result'), /\(kN\): 100$/);
    const jobId = await evaluate(`[...document.querySelector('#attach-job').options].find(option=>option.text===${JSON.stringify(job)}).value`);
    await select('#attach-job',jobId);
    await click('#attach-form [type=submit]');
    await exists("document.querySelector('#status').textContent.startsWith('Calculation snapshot attached')",'snapshot attached');

    await go('overview');
    assert.match(await text('metrics'), /Review requested/);
    await go('reference');
    assert.match(await text('reference-title'), /Draft/);
    await go('overview');
    await evaluate("Promise.all([caches.open('unrelated-test-cache'),caches.open('unrelated-game-cache')])");
    await evaluate("localStorage.setItem('unrelated-game-save','sentinel')");
    if (process.env.RIGGING_SCREENSHOTS) {
      const screenshot = await send('Page.captureScreenshot',{format:'png'});
      await writeFile(join(process.env.RIGGING_SCREENSHOTS,mobile?'rigging-mobile.png':'rigging-desktop.png'),Buffer.from(screenshot.data,'base64'));
    }

    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await send('Page.reload');
    try {
      await exists(`document.querySelector('#recent')?.textContent.includes(${JSON.stringify(job)})`,'offline job reload');
    } catch (error) {
      console.error(await evaluate("({url:location.href,title:document.title,status:document.querySelector('#status')?.textContent})"), errors);
      throw error;
    }
    await go('jobs');
    await click('#job-list li:first-child button');
    await visible('job-form');
    assert.match(await text('snapshots'), /Idealized tension per leg \(kN\): 100/);
    await evaluate(`(() => {
      window.print = () => {window.printed = true;};
      const create = URL.createObjectURL;
      URL.createObjectURL = blob => { window.exported = blob.text(); return create.call(URL,blob); };
    })()`);
    await click('#print-job');
    assert.equal(await evaluate('window.printed'),true);
    const report = await text('print-report');
    assert.match(report,/Development draft/);
    assert.ok(report.includes(job));
    assert.match(report,/Visible equipment condition: Follow-up needed/);
    assert.match(report,/Fixture manual revision 2, p. 7/);
    assert.match(report,/Model version 1.0.0/);
    await send('Emulation.setEmulatedMedia',{media:'print'});
    assert.equal(await evaluate("getComputedStyle(document.querySelector('#print-report')).display"),'block');
    assert.equal(await evaluate("getComputedStyle(document.querySelector('main')).display"),'none');
    await send('Emulation.setEmulatedMedia',{media:''});
    await click('#export-job');
    assert.equal(await evaluate('window.exported'),report);
    const downloaded = await until(async () => {
      try { return await readFile(join(dir,'rigging-pro-job-'+jobId+'.txt'),'utf8'); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    },'exported report written');
    assert.equal(downloaded,report);
    await select('#job-form [name=site]','Offline site edit');
    await click('#job-form [type=submit]');
    await exists("document.querySelector('#status').textContent==='Record saved on this device.'",'offline save');
    await send('Page.reload');
    await exists("!!document.querySelector('#job-list button')",'offline restore after save');
    await click('#job-list li:first-child button');
    assert.equal(await evaluate("document.querySelector('#job-form [name=site]').value"),'Offline site edit');
    await go('math');
    assert.equal(await evaluate("document.querySelector('#model').options.length"),7);
    assert.equal(await evaluate("localStorage.getItem('unrelated-game-save')"),'sentinel');
    assert.ok((await evaluate('caches.keys()')).includes('unrelated-game-cache'));
    const conflict = await evaluate(`(async () => {
      const {openRecords,listRecords,saveRecord} = await import('./records.mjs');
      const db = await openRecords();
      try {
        const original = (await listRecords(db,'jobs')).find(job=>job.id===${JSON.stringify(jobId)});
        await saveRecord(db,'jobs',{...original,site:'Concurrent winner'});
        let rejected = false;
        try { await saveRecord(db,'jobs',{...original,site:'Stale overwrite'}); }
        catch (error) { rejected = /changed in another tab/.test(error.message); }
        const stored = (await listRecords(db,'jobs')).find(job=>job.id===original.id);
        return {rejected,site:stored.site,revision:stored.revision-original.revision};
      } finally { db.close(); }
    })()`);
    assert.deepEqual(conflict,{rejected:true,site:'Concurrent winner',revision:1});
    assert.deepEqual(errors,[]);
    evidence.push({device:mobile?'Android touch emulation':'desktop keyboard',browserVersion,width,height,
      scopedPwa:true,planAndEquipment:true,reportPrintAndExport:true,offlineReloadAndSave:true,
      staleWriteRejected:true,errors});
    active.close();
    active = null;
    await fetch(endpoint+'/json/close/'+target.id);
  }
  console.log(JSON.stringify(evidence,null,2));
} catch (error) {
  console.error(diagnostics);
  throw error;
} finally {
  active?.close();
  browser.kill();
  server.close();
  await delay(350);
  const profile = resolve(dir);
  if (dirname(profile) === resolve(tmpdir()) && profile.startsWith(join(resolve(tmpdir(),'rigging-pro-cdp-')))) {
    await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:150}).catch(()=>{});
  }
}
