import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { after, before, test } from 'node:test';

const {chromium}=createRequire(import.meta.url)(process.env.DELVER_PLAYWRIGHT || 'playwright');
const saveKey='sohstx.tempest-delver.v1';
const manifest='/games/tempest-delver/manifest.webmanifest';
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json'};
const root=new URL('../../',import.meta.url);
const server=createServer(async (req,res)=>{
  try {
    const file=new URL(req.url.replace(/^\//,''),root);
    if (!file.href.startsWith(root.href)) throw new Error('Outside test root');
    const path=file.pathname.endsWith('/') ? new URL('index.html',file) : file;
    const content=await readFile(path);
    res.writeHead(200,{'Content-Type':mime[extname(path.pathname)] || 'application/octet-stream'});
    res.end(content);
  } catch {res.writeHead(404).end();}
});
let url;
before(async ()=>{
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  url='http://127.0.0.1:'+server.address().port+'/games/tempest-delver/';
});
after(async ()=>{
  if (server.listening) await new Promise(resolve=>server.close(resolve));
});

const legacy={
  gems:17,traits:[0],wins:2,avatar:'Erasmo',
  run:{zone:0,step:4,hp:40,mp:7,max:40,power:50,armor:2,potions:2,mode:'route',
    map:[['cache'],['cache'],['cache'],['cache'],['boss']],tile:{x:7,y:6},enemy:null}
};
const button=(page,name)=>page.locator('#actions').getByRole('button',{name,exact:true});
const save=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),saveKey);
const phase=(page,...modes)=>page.waitForFunction(({key,modes})=>modes.includes(JSON.parse(localStorage.getItem(key))?.run?.mode),{key:saveKey,modes});
async function view(page, mode) {
  try {await page.waitForFunction(m=>document.querySelector('#view').value===m,mode);}
  catch (error) {
    throw new Error('Expected '+mode+' view: '+await page.locator('#view-status').textContent(),{cause:error});
  }
}
async function session(options, exercise, setup) {
  const browser=await chromium.launch({executablePath:process.env.DELVER_CHROMIUM || undefined,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
  try {
    const context=await browser.newContext(options);
    if (setup) await setup(context);
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',message=>{if (message.type()==='error') errors.push(message.text());});
    page.setDefaultTimeout(45000);
    await page.goto(url);
    await exercise(page,context);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
}
function seed(context,data=legacy) {
  return context.addInitScript(({key,data})=>{
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(data));
  },{key:saveKey,data});
}

test('desktop renders via WebGL, walks, fights, and clears the three-zone progression',async ()=>{
  await session({viewport:{width:1365,height:900}},async page=>{
    await view(page,'3d');
    assert.deepEqual(await save(page),legacy);
    const canvas=page.locator('#first-person');
    assert.ok(await canvas.isVisible());
    assert.ok(await canvas.evaluate(el=>el.width>300 && el.getContext('webgl').getError()===0));
    assert.ok(await canvas.evaluate(el=>{
      const gl=el.getContext('webgl');
      const sample=new Uint8Array(el.width*el.height*4);
      gl.readPixels(0,0,el.width,el.height,gl.RGBA,gl.UNSIGNED_BYTE,sample);
      const colors=new Set();
      for (let i=0;i<sample.length;i+=64) colors.add(sample[i]*65536+sample[i+1]*256+sample[i+2]);
      return colors.size>40;
    }));
    if (process.env.DELVER_SCREENSHOTS) await canvas.screenshot({path:join(process.env.DELVER_SCREENSHOTS,'delver-desktop.png')});
    await canvas.focus();
    await page.keyboard.down('KeyW');
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).run.delver3d?.z<12.2,saveKey);
    await page.keyboard.up('KeyW');
    await canvas.blur();
    const pose=(await save(page)).run.delver3d;
    await page.reload();
    await view(page,'3d');
    assert.deepEqual((await save(page)).run.delver3d,pose);
    for (let zone=0;zone<3;zone++) {
      assert.match(await page.locator('#area').textContent(),[/Jura/,/Dwargon/,/Storm Dragon/][zone]);
      for (let step=(await save(page)).run.step;step<5;step++) {
        const passage=page.locator('#actions button').first();
        await passage.click();
        await phase(page,'boss','fight','shop','altar','cache');
        const mode=(await save(page)).run.mode;
        if (mode==='fight' || mode==='boss') {
          await canvas.focus();
          await page.keyboard.press('Digit1');
          assert.equal(await canvas.getAttribute('data-effect'),'strike');
          await phase(page,'route','won');
          assert.match(await page.locator('#report').textContent(),/defeated/);
        } else {
          const choices={cache:'Take magic gems',altar:'Recover 15 HP',shop:'Leave store'};
          await button(page,choices[mode]).click();
          await phase(page,'route');
        }
      }
    }
    const state=await save(page);
    assert.equal(state.run.mode,'won');
    assert.equal(state.wins,3);
    assert.deepEqual(state.traits,[0]);
    assert.ok(state.gems>legacy.gems);
  },async context=>{
    await seed(context);
    await context.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,options){
        return original.call(this,type,type==='webgl'?{...options,preserveDrawingBuffer:true}:options);
      };
      Math.random=()=>.37;
    });
  });
});

test('390px Android emulation supports joystick, turn and combat taps, plus an offline reload',async ()=>{
  await session({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'},async (page,context)=>{
    await view(page,'3d');
    const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);
    assert.ok(await fits());
    await button(page,'Enter the labyrinth').tap();
    if (process.env.DELVER_SCREENSHOTS) await page.screenshot({path:join(process.env.DELVER_SCREENSHOTS,'delver-android-390.png')});
    const touch=page.locator('#delver-3d-touch');
    const stick=touch.locator('[data-stick]');
    const right=touch.getByRole('button',{name:'Turn right'});
    await stick.scrollIntoViewIfNeeded();
    const box=await stick.boundingBox(), turn=await right.boundingBox();
    const move={x:box.x+box.width*.5,y:box.y+box.height*.12,id:1};
    const rotate={x:turn.x+turn.width*.5,y:turn.y+turn.height*.5,id:2};
    const cdp=await context.newCDPSession(page);
    const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    await send('touchStart',[move]);
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).run.delver3d?.z<12.3,saveKey);
    await send('touchStart',[move,rotate]);
    assert.equal(await right.getAttribute('data-held'),'');
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).run.delver3d?.yaw>.15,saveKey);
    await send('touchCancel',[]);
    assert.equal(await stick.getAttribute('data-held'),null);
    assert.equal(await right.getAttribute('data-held'),null);
    await button(page,'Monster den').tap();
    await phase(page,'fight');
    const before=(await save(page)).run.enemy.hp;
    await touch.getByRole('button',{name:'Strike'}).tap();
    await page.waitForFunction(({key,before})=>JSON.parse(localStorage.getItem(key)).run.enemy?.hp<before,{key:saveKey,before});
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    const app=await page.evaluate(async path=>(await fetch(path)).json(),manifest);
    assert.equal(app.display,'standalone');
    const state=await save(page);
    await context.setOffline(true);
    await page.reload();
    await view(page,'3d');
    assert.deepEqual(await save(page),state);
    assert.ok(await fits());
    await button(page,'Guard · +3 MP').tap();
    await page.waitForFunction(({key,turn})=>JSON.parse(localStorage.getItem(key)).run.enemy.turn===turn+1,{key:saveKey,turn:state.run.enemy.turn});
    await page.locator('#view').selectOption('classic');
    assert.ok(await page.locator('#actors').isVisible());
    await page.reload();
    await view(page,'classic');
    await page.getByRole('link', {name: 'Play the campaign'}).tap();
    await page.getByRole('button', {name: 'Begin campaign'}).tap();
    await page.getByText('A stormbound sentinel blocks the path out of the ruins.').waitFor();
  });
});

test('unsupported WebGL preserves the legacy run and Classic canvas progression',async ()=>{
  await session({},async page=>{
    await view(page,'classic');
    assert.match(await page.locator('#view-status').textContent(),/unavailable/);
    assert.ok(await page.locator('#actors').isVisible());
    assert.deepEqual(await save(page),legacy);
    await button(page,'Castle gate').click();
    await phase(page,'boss');
    await button(page,'Strike · +1 MP').click();
    await phase(page,'route');
    assert.equal((await save(page)).run.zone,1);
  },async context=>{
    await seed(context);
    await context.addInitScript(()=>{
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type.startsWith('webgl') ? null : original.call(this,type,...args);
      };
    });
  });
});

test('context loss switches to Classic with the same active fight and allows retry after restoration',async ()=>{
  await session({},async page=>{
    await view(page,'3d');
    await button(page,'Castle gate').click();
    await phase(page,'boss');
    const before=await save(page);
    await page.locator('#first-person').evaluate(el=>{
      window.delverLoss=el.getContext('webgl').getExtension('WEBGL_lose_context');
      window.delverLoss.loseContext();
    });
    await view(page,'classic');
    assert.deepEqual(await save(page),before);
    await page.evaluate(()=>window.delverLoss.restoreContext());
    await page.locator('#view').selectOption('3d');
    await view(page,'3d');
    assert.deepEqual(await save(page),before);
  },seed);
});

test('the chamber tracker shows the current route in both views', async () => {
  const progressed = structuredClone(legacy);
  progressed.run.step = 2;
  await session({viewport: {width: 390, height: 844}}, async page => {
    await view(page, '3d');
    const route = page.getByRole('list', {name: 'Chambers'});
    assert.equal(await route.getByRole('listitem').count(), 5);
    assert.equal(await route.locator('[aria-current="step"]').textContent(), '3');
    await page.locator('#view').selectOption('classic');
    await view(page, 'classic');
    assert.equal(await route.locator('[aria-current="step"]').textContent(), '3');
    assert.deepEqual((await save(page)).run, progressed.run);
  }, context => seed(context, progressed));
});

test('the game entry link opens the campaign and its direct URL', async () => {
  await session({viewport: {width: 390, height: 844}}, async page => {
    await page.getByRole('link', {name: 'Play the campaign'}).click();
    await page.getByRole('button', {name: 'Begin campaign'}).waitFor();
    assert.equal(new URL(page.url()).hash, '#campaign');
    await page.reload();
    await page.getByRole('button', {name: 'Begin campaign'}).waitFor();
    assert.equal(await page.locator('#campaign').evaluate(panel => panel.open), true);
  });
});

test('a campaign leader survives reload alongside an existing expedition', async () => {
  const campaignKey = 'sohstx.tempest-delver.campaign';
  await session({viewport: {width: 390, height: 844}}, async page => {
    await page.getByText('Campaign', {exact: true}).click();
    await page.getByLabel('Starting class').selectOption('guardian');
    await page.getByRole('button', {name: 'Begin campaign'}).click();
    await page.getByText('Guardian · Level 1 · Awakening', {exact: true}).waitFor();
    const campaign = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), campaignKey);
    assert.equal(campaign.schemaVersion, 1);
    assert.equal(campaign.chapterId, 'awakening');
    assert.equal(campaign.party[0].classId, 'guardian');
    assert.equal(campaign.party[0].level, 1);
    assert.deepEqual(await save(page), legacy);
    await page.reload();
    await page.getByText('Campaign', {exact: true}).click();
    assert.match(await page.locator('#campaign-status').textContent(), /Guardian.*Level 1/);
    assert.equal(await page.getByRole('button', {name: 'Begin campaign'}).isVisible(), false);
  }, context => seed(context));
});

test('an unsupported campaign save stays intact', async () => {
  const campaignKey = 'sohstx.tempest-delver.campaign';
  const futureSave = '{"schemaVersion":2,"party":[{"id":"leader","classId":"mage","level":5}]}';
  await session({}, async page => {
    await page.getByText('Campaign', {exact: true}).click();
    assert.match(await page.locator('#campaign-status').textContent(), /compatible version/);
    assert.equal(await page.getByRole('button', {name: 'Begin campaign'}).isVisible(), false);
    assert.equal(await page.evaluate(key => localStorage.getItem(key), campaignKey), futureSave);
  }, context => context.addInitScript(({key, raw}) => {
    localStorage.setItem(key, raw);
  }, {key: campaignKey, raw: futureSave}));
});

test('Awakening resumes a fight after reload and awards the level once', async () => {
  const campaignKey = 'sohstx.tempest-delver.campaign';
  const savedCampaign = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)), campaignKey);
  await session({viewport: {width: 390, height: 844}}, async page => {
    const openCampaign = () => page.getByText('Campaign', {exact: true}).click();
    await openCampaign();
    await page.getByLabel('Starting class').selectOption('guardian');
    await page.getByRole('button', {name: 'Begin campaign'}).click();
    await page.getByRole('button', {name: 'Enter the ruins'}).click();
    await page.getByRole('button', {name: 'Shield Bash (2 left)'}).click();
    await page.getByRole('button', {name: 'Shield Bash (1 left)'}).waitFor();
    assert.equal((await savedCampaign(page)).encounter.enemyHp, 14);

    await page.reload();
    await openCampaign();
    await page.getByRole('button', {name: 'Shield Bash (1 left)'}).click();
    await page.waitForFunction(() => document.querySelector('#campaign-report').textContent.includes('HP 7/21'));
    await page.locator('#campaign-encounter').getByRole('button', {name: 'Strike'}).click();
    await page.waitForFunction(() => document.querySelector('#campaign-report').textContent.includes('HP 3/21'));
    await page.locator('#campaign-encounter').getByRole('button', {name: 'Strike'}).click();
    await page.getByText('Sentinel defeated. 20 total XP.').waitFor();
    await page.getByText('Inventory: Stormglass Shard', {exact: true}).waitFor();
    const cleared = await savedCampaign(page);
    assert.equal(cleared.party[0].level, 2);
    await page.reload();
    await openCampaign();
    await page.getByText('Sentinel defeated. 20 total XP.').waitFor();
    await page.getByText('Inventory: Stormglass Shard', {exact: true}).waitFor();
    assert.deepEqual(await savedCampaign(page), cleared);
    await page.getByRole('button', {name: 'Trade shard for map'}).click();
    await page.getByText('Quest unlocked: Find the Stormvault.', {exact: true}).waitFor();
    const traded = await savedCampaign(page);
    assert.deepEqual(traded.inventory, [{id: 'awakening-stormvault-map', itemId: 'stormvault-map'}]);
    await page.reload();
    await openCampaign();
    await page.getByText('Inventory: Stormvault Map', {exact: true}).waitFor();
    await page.getByText('Quest unlocked: Find the Stormvault.', {exact: true}).waitFor();
    assert.equal(await page.getByRole('button', {name: 'Claim Sentinel reward'}).isVisible(), false);
    assert.equal(await page.getByRole('button', {name: 'Trade shard for map'}).isVisible(), false);
    assert.deepEqual(await savedCampaign(page), traded);
    await page.getByRole('button', {name: 'Enter Stormvault'}).click();
    await page.getByText(/Stormvault Warden .* HP 30\/30/).waitFor();
    await page.getByRole('button', {name: /Shield Bash/}).click();
    await page.getByText(/HP 22\/30/).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByText(/HP 22\/30/).waitFor();
    await page.getByRole('button', {name: /Shield Bash/}).click();
    await page.getByText(/The Warden is charging/).waitFor();
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/Dealt 0 damage. Took 1/).waitFor();
    for (const report of [/HP 9\/30/, /HP 4\/30/, /Stormvault cleared/]) {
      await page.getByRole('button', {name: 'Strike', exact: true}).click();
      await page.getByText(report).waitFor();
    }
    await page.getByText('Inventory: Stormvault Map, Citadel Keystone', {exact: true}).waitFor();
    assert.equal((await savedCampaign(page)).quests['awakening-stormvault'].status, 'completed');
    await page.getByRole('button', {name: 'Build infirmary'}).click();
    await page.getByText('Infirmary built. Your party can rest here.', {exact: true}).waitFor();
    await page.getByRole('button', {name: 'Rest party'}).click();
    await page.getByText('Infirmary built. Your party is at full health.', {exact: true}).waitFor();
    const upgraded = await savedCampaign(page);
    assert.equal(upgraded.citadel.infirmary, 1);
    assert.equal(upgraded.party[0].hp, 40);
    assert.deepEqual(upgraded.inventory, traded.inventory);
    await page.reload();
    await openCampaign();
    await page.getByText('Infirmary built. Your party is at full health.', {exact: true}).waitFor();
    assert.equal(await page.getByRole('button', {name: 'Build infirmary'}).isVisible(), false);
    assert.equal(await page.getByRole('button', {name: 'Rest party'}).isEnabled(), false);
    assert.deepEqual(await savedCampaign(page), upgraded);
    await page.getByRole('button', {name: 'Scout Cinder Pass'}).click();
    await page.getByText(/Cinder Revenant .* HP 30\/30/).waitFor();
    await page.getByRole('button', {name: /Shield Bash/}).click();
    await page.getByText(/HP 21\/30/).waitFor();
    await page.getByRole('button', {name: /Shield Bash/}).click();
    await page.getByText(/The Revenant is charging/).waitFor();
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/Dealt 0 damage. Took 2/).waitFor();
    for (const report of [/HP 6\/30/, /Cinder Pass cleared/]) {
      await page.getByRole('button', {name: 'Strike', exact: true}).click();
      await page.getByText(report).waitFor();
    }
    await page.getByText('Inventory: Stormvault Map, Cinder Sigil', {exact: true}).waitFor();
    assert.equal((await savedCampaign(page)).quests['cinder-pass'].status, 'completed');
    await page.getByRole('button', {name: 'Forge Ember Edge with Cinder Sigil'}).click();
    await page.getByText('Ember Edge equipped. Strike power: 9.', {exact: true}).waitFor();
    const forged = await savedCampaign(page);
    assert.equal(forged.party[0].equipment.weapon, 'citadel-ember-edge');
    assert.deepEqual(forged.inventory.at(-1), {id: 'citadel-ember-edge', itemId: 'ember-edge'});
    assert.equal(forged.inventory.some(item => item.itemId === 'cinder-sigil'), false);
    await page.reload();
    await openCampaign();
    await page.getByText('Ember Edge equipped. Strike power: 9.', {exact: true}).waitFor();
    assert.equal(await page.getByRole('button', {name: 'Forge Ember Edge with Cinder Sigil'}).isVisible(), false);
    assert.deepEqual(await savedCampaign(page), forged);
    await page.getByRole('button', {name: 'Approach Ash Gate'}).click();
    await page.getByText(/Ash Gate Keeper .* HP 38\/38/).waitFor();
    for (const report of [/HP 32\/38/, /The Keeper is charging/]) {
      await page.getByRole('button', {name: 'Strike', exact: true}).click();
      await page.getByText(report).waitFor();
    }
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/The Keeper is exposed/).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByText(/The Keeper is exposed/).waitFor();
    await page.getByRole('button', {name: /Shield Bash/}).click();
    await page.getByText(/Dealt 12 damage/).waitFor();
    await page.getByRole('button', {name: /Shield Bash/}).click();
    await page.getByText(/The Keeper is charging/).waitFor();
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/The Keeper is exposed/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/Ash Gate secured/).waitFor();
    assert.equal((await savedCampaign(page)).quests['ash-gate'].status, 'completed');
    await page.getByRole('button', {name: 'Rest party'}).click();
    await page.getByText('Infirmary built. Your party is at full health.', {exact: true}).waitFor();
    const rested = await savedCampaign(page);
    await page.getByRole('button', {name: 'Scout the Ember Marches'}).click();
    await page.getByRole('button', {name: 'Cross the Cinder Ravine'}).click();
    await page.getByText('Cinder Ravine. You found 2 supply crates.', {exact: true}).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByText('Cinder Ravine. You found 2 supply crates.', {exact: true}).waitFor();
    await page.getByRole('button', {name: 'Bring supplies to the Citadel'}).click();
    await page.getByText(/Citadel supply crates: 2/).waitFor();
    const scouted = await savedCampaign(page);
    assert.equal(scouted.party[0].hp, rested.party[0].hp - 4);
    assert.deepEqual(scouted.quests['ember-marches'], {status: 'completed', route: 'ravine'});
    assert.equal(scouted.citadel.supplies, 2);
    await page.getByRole('button', {name: 'Repair the Marches bridge (1 crate)'}).click();
    await page.getByText(/Marches bridge repaired. Citadel supply crates: 1/).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByText(/Marches bridge repaired. Citadel supply crates: 1/).waitFor();
    await page.getByRole('button', {name: 'Approach the Watchtower'}).click();
    await page.getByText(/Watchtower Hexer .* HP 32\/32/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/HP 22\/32/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/Guard to protect your ability charges/).waitFor();
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByRole('button', {name: 'Shield Bash (2 left)'}).click();
    await page.getByText(/Watchtower secured/).waitFor();
    assert.equal((await savedCampaign(page)).citadel.watchtowerSecured, true);
    await page.getByRole('button', {name: 'Rest party'}).click();
    await page.getByText('Infirmary built. Your party is at full health.', {exact: true}).waitFor();
    await page.getByRole('button', {name: 'Travel to Frostwood'}).click();
    await page.getByText(/Rimebound Beast .* HP 42\/42/).waitFor();
    assert.match(await page.locator('#campaign-status').textContent(), /Level 6 .* Frostwood/);
    for (const report of [/HP 31\/42/, /Deepening cold: beast attack \+1/]) {
      await page.getByRole('button', {name: 'Strike', exact: true}).click();
      await page.getByText(report).waitFor();
    }
    await page.reload();
    await openCampaign();
    await page.getByText(/Deepening cold: beast attack \+1/).waitFor();
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/Dealt 0 damage. Took 4/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (2 left)'}).click();
    await page.getByText(/HP 6\/42/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (1 left)'}).click();
    await page.getByText(/Frostwood trail secured/).waitFor();
    assert.equal((await savedCampaign(page)).quests['frostwood-trail'].status, 'completed');
    await page.getByRole('button', {name: 'Follow the chart to the shelter'}).click();
    await page.getByRole('heading', {name: 'Ranger Shelter'}).waitFor();
    await page.getByRole('button', {name: 'Equip Frostwoven Mantle'}).click();
    await page.getByText(/Frostwoven Mantle reduces the cold attack bonus/).waitFor();
    await page.getByRole('button', {name: 'Rest at the shelter'}).click();
    await page.getByText(/Your party is at full health/).waitFor();
    const sheltered = await savedCampaign(page);
    assert.equal(sheltered.party[0].hp, 56);
    assert.equal(sheltered.party[0].equipment.weapon, 'citadel-ember-edge');
    assert.equal(sheltered.party[0].equipment.mantle, 'frostwood-ranger-mantle');
    await page.reload();
    await openCampaign();
    await page.getByRole('heading', {name: 'Ranger Shelter'}).waitFor();
    assert.equal(await page.getByRole('button', {name: 'Equip Frostwoven Mantle'}).isVisible(), false);
    assert.deepEqual(await savedCampaign(page), sheltered);
    await page.getByRole('button', {name: 'Search Whitepine Hollow'}).click();
    await page.getByText(/Whitepine Stalker .* HP 46\/46/).waitFor();
    for (const report of [/HP 34\/46/, /The Stalker is charging/]) {
      await page.getByRole('button', {name: 'Strike', exact: true}).click();
      await page.getByText(report).waitFor();
    }
    await page.getByText(/Deepening cold: beast attack \+0/).waitFor();
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/Dealt 0 damage. Took 4/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (2 left)'}).click();
    await page.getByText(/HP 7\/46/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (1 left)'}).click();
    await page.getByText(/Whitepine patrol rescued/).waitFor();
    const rescued = await savedCampaign(page);
    assert.equal(rescued.checkpointId, 'frost-shelter');
    assert.equal(rescued.quests['whitepine-patrol'].status, 'completed');
    await page.reload();
    await openCampaign();
    await page.getByText(/Whitepine patrol rescued/).waitFor();
    assert.equal(await page.getByRole('button', {name: 'Search Whitepine Hollow'}).isVisible(), false);
    assert.deepEqual(await savedCampaign(page), rescued);
    await page.getByRole('button', {name: 'Recruit Sable'}).click();
    await page.getByLabel('Sable order').selectOption('defend');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('sohstx.tempest-delver.campaign'))
      .party.some(member => member.id === 'sable' && member.order === 'defend'));
    await page.getByRole('button', {name: 'Reserve Sable'}).click();
    await page.getByText(/Sable.*Level 1.*reserve/).waitFor();
    const reserved = await savedCampaign(page);
    assert.equal(reserved.reserves[0].order, 'defend');
    await page.reload();
    await openCampaign();
    await page.getByRole('button', {name: 'Activate Sable'}).click();
    await page.getByLabel('Sable order').waitFor();
    assert.equal(await page.getByLabel('Sable order').inputValue(), 'defend');
    const activated = await savedCampaign(page);
    assert.deepEqual(activated.party.at(-1), reserved.reserves[0]);
    assert.deepEqual(activated.reserves, []);
    await page.getByRole('button', {name: 'Follow Sable through the hidden path'}).click();
    await page.getByText(/Sable found a hidden path/).waitFor();
    const recovered = await savedCampaign(page);
    assert.equal(recovered.quests['rime-cache'].route, 'scouted');
    assert.equal(recovered.party[0].xp, activated.party[0].xp);
    assert.equal(recovered.inventory.at(-1).itemId, 'rimeglass-lens');
    await page.reload();
    await openCampaign();
    await page.getByText(/Sable found a hidden path/).waitFor();
    assert.equal(await page.getByRole('button', {name: 'Fight the Cache Warden'}).isVisible(), false);
    assert.deepEqual(await savedCampaign(page), recovered);
    await page.getByRole('button', {name: 'Survey the Frostwood signal beacon'}).click();
    const mirrorReport = page.locator('#campaign-report');
    await page.getByText(/The Lens shows/).waitFor();
    const clues = await mirrorReport.textContent();
    const order = clues.match(/The Lens shows (\w+) before (\w+), and (\w+) after/).slice(1);
    await page.getByRole('button', {name: 'Align ' + order[0] + ' mirror'}).click();
    await page.getByText(/Mirrors aligned: 1 of 3/).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByText(/Mirrors aligned: 1 of 3/).waitFor();
    for (const mirror of order.slice(1)) {
      await page.getByRole('button', {name: 'Align ' + mirror + ' mirror'}).click();
      if (mirror === order[1]) await page.getByText(/Mirrors aligned: 2 of 3/).waitFor();
    }
    await page.getByText(/Frostwood signal beacon lit/).waitFor();
    const lit = await savedCampaign(page);
    assert.equal(lit.quests['frostwood-beacon'].status, 'completed');
    assert.deepEqual(lit.inventory, recovered.inventory);
    await page.getByRole('button', {name: 'Rest at the shelter'}).click();
    await page.getByText(/Your party is at full health/).waitFor();
    await page.getByRole('button', {name: 'Travel the Northern Trail'}).click();
    await page.getByText(/Glacier Sentinel .* HP 52\/52/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/Repeating your last strike deals 4 less damage/).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByText(/Repeating your last strike deals 4 less damage/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/Dealt 9 damage/).waitFor();
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByRole('button', {name: 'Shield Bash (2 left)'}).click();
    await page.getByText(/Repeating your last ability/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/HP 1\/52/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (1 left)'}).click();
    await page.getByText(/Northern Trail secured/).waitFor();
    const secured = await savedCampaign(page);
    assert.equal(secured.inventory.at(-1).itemId, 'northpass-key');
    assert.equal(secured.quests['northern-trail'].status, 'completed');
    await page.getByRole('button', {name: 'Rest at the shelter'}).click();
    await page.getByText(/Your party is at full health/).waitFor();
    await page.getByRole('button', {name: 'Unlock the road to Ashlands'}).click();
    await page.getByText(/Ashhorn Ram .* HP 58\/58/).waitFor();
    assert.match(await page.locator('#campaign-status').textContent(), /Ashlands/);
    for (const report of [/Heat: 1 of 4/, /Heat: 2 of 4/]) {
      await page.getByRole('button', {name: 'Strike', exact: true}).click();
      await page.getByText(report).waitFor();
    }
    await page.reload();
    await openCampaign();
    await page.getByText(/Heat: 2 of 4/).waitFor();
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/Heat: 0 of 4/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (2 left)'}).click();
    await page.getByText(/HP 13\/58/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/Ashlands crossing secured/).waitFor();
    const crossed = await savedCampaign(page);
    assert.equal(crossed.chapterId, 'ashlands');
    assert.equal(crossed.quests['ashlands-crossing'].status, 'completed');
    assert.equal(crossed.inventory.at(-1).itemId, 'kiln-outpost-chart');
    await page.getByText('Campaign journal', {exact: true}).click();
    await page.getByText('Find the Kiln Outpost (next)', {exact: true}).waitFor();
    await page.getByRole('button', {name: 'Follow the chart to Kiln Outpost'}).click();
    await page.getByRole('heading', {name: 'Kiln Outpost', exact: true}).waitFor();
    await page.getByText('Find the Kiln Outpost (complete)', {exact: true}).waitFor();
    await page.getByRole('button', {name: 'Salvage a supply crate'}).click();
    await page.getByRole('button', {name: 'Forge Heatguard Lining (1 crate)'}).click();
    await page.getByText(/Heatguard Lining equipped/).waitFor();
    await page.getByRole('button', {name: 'Rest at the outpost'}).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('sohstx.tempest-delver.campaign')).party[0].hp === 68);
    await page.getByRole('button', {name: 'Enter the Foundry'}).click();
    await page.getByText(/Foundry Engine .* HP 64\/64/).waitFor();
    for (const report of [/HP 51\/64/, /The Engine is charging/]) {
      await page.getByRole('button', {name: 'Strike', exact: true}).click();
      await page.getByText(report).waitFor();
    }
    await page.reload();
    await openCampaign();
    await page.getByText(/Guard cools it by up to 3/).waitFor();
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/The Engine is exposed/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (2 left)'}).click();
    await page.getByText(/HP 20\/64/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/HP 7\/64/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (1 left)'}).click();
    await page.getByText(/Foundry secured/).waitFor();
    const foundry = await savedCampaign(page);
    assert.equal(foundry.citadel.supplies, crossed.citadel.supplies);
    assert.equal(foundry.inventory.at(-1).itemId, 'frostspire-writ');
    assert.equal(foundry.quests['kiln-foundry'].status, 'completed');
    await page.getByText(/Equipped: Ember Edge, Frostwoven Mantle, Heatguard Lining/).waitFor();
    await page.getByRole('button', {name: 'Reserve Sable'}).click();
    await page.getByText(/Sable.*reserve.*HP/).waitFor();
    await page.getByRole('button', {name: 'Activate Sable'}).click();
    await page.getByLabel('Sable order').waitFor();
    assert.equal(await page.getByLabel('Sable order').inputValue(), 'defend');
    await page.getByRole('button', {name: 'Rest at the outpost'}).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('sohstx.tempest-delver.campaign')).party[0].hp === 72);
    await page.getByRole('button', {name: 'Present the Writ and climb to Frostspire'}).click();
    await page.getByText(/Frostspire Colossus .* HP 72\/72/).waitFor();
    for (const report of [/HP 59\/72/, /The Colossus is charging/]) {
      await page.getByRole('button', {name: 'Strike', exact: true}).click();
      await page.getByText(report).waitFor();
    }
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/The Colossus is exposed/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (2 left)'}).click();
    await page.getByText(/The Colossus is enraged/).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByText(/The Colossus is enraged/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/HP 11\/72/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (1 left)'}).click();
    await page.getByText(/Frostspire trailhead secured/).waitFor();
    const spire = await savedCampaign(page);
    assert.equal(spire.chapterId, 'frostspire');
    assert.equal(spire.quests['frostspire-trailhead'].status, 'completed');
    assert.equal(spire.inventory.at(-1).itemId, 'ridge-crest');
    await page.getByRole('button', {name: 'Take the Ridge Crest to Upper Frostspire Camp'}).click();
    await page.getByRole('button', {name: 'Rest at the upper camp'}).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('sohstx.tempest-delver.campaign')).party[0].hp === 76);
    await page.getByRole('button', {name: 'Climb to the summit'}).click();
    await page.getByText(/damage from strikes this turn/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (2 left)'}).click();
    await page.getByText(/damage from abilities this turn/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/HP 45\/82/).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByText(/damage from strikes this turn/).waitFor();
    await page.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/damage from abilities this turn/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/HP 28\/82/).waitFor();
    await page.getByRole('button', {name: 'Shield Bash (1 left)'}).click();
    await page.getByText(/HP 8\/82/).waitFor();
    await page.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.getByText(/Frostspire summit secured/).waitFor();
    assert.equal((await savedCampaign(page)).inventory.at(-1).itemId, 'summit-star');
    await page.getByRole('button', {name: 'Follow the Summit Star to the Sunken Empire'}).click();
    await page.getByRole('button', {name: 'Rest at the quay'}).click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('sohstx.tempest-delver.campaign')).party[0].hp === 80);
    await page.getByRole('button', {name: 'Inspect the tidegate'}).click();
    await page.getByText(/The tide is high/).waitFor();
    assert.equal(await page.getByRole('button', {name: 'Open the tidegate'}).isVisible(), false);
    await page.getByRole('button', {name: 'Wait for the tide'}).click();
    await page.getByText(/The tide is falling/).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByText(/The tide is falling/).waitFor();
    await page.getByRole('button', {name: 'Wait for the tide'}).click();
    await page.getByRole('button', {name: 'Open the tidegate'}).click();
    await page.getByRole('button', {name: 'Face the Drowned Gatekeeper'}).click();
    await page.getByText(/Drowned Gatekeeper .* HP 88\/88/).waitFor();
    const gatekeeperSteps = [
      ['Strike', /HP 70\/88/], ['Guard', /Dealt 0 damage/], ['Shield Bash (2 left)', /HP 49\/88/],
      ['Strike', /HP 31\/88/], ['Guard', /Dealt 0 damage/], ['Shield Bash (1 left)', /HP 10\/88/],
      ['Strike', /Drowned Gatekeeper defeated/],
    ];
    for (const [action, report] of gatekeeperSteps) {
      await page.getByRole('button', {name: action, exact: true}).click();
      await page.getByText(report).waitFor();
    }
    const sunken = await savedCampaign(page);
    assert.equal(sunken.chapterId, 'sunken');
    assert.equal(sunken.quests['sunken-gatekeeper'].status, 'completed');
    assert.equal(sunken.inventory.at(-1).itemId, 'floodmark-compass');
    await page.getByRole('button', {name: 'Use the compass to enter the archive'}).click();
    const map = page.getByRole('group', {name: 'Archive map'});
    await map.waitFor();
    assert.equal(await map.getByRole('button', {name: 'Quay stair'}).getAttribute('aria-current'), 'location');
    assert.equal(await map.getByRole('button', {name: 'Flooded'}).first().isEnabled(), false);
    await map.getByRole('button', {name: 'Map gallery'}).click();
    await page.getByText(/You are in the Map gallery/).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByText(/You are in the Map gallery/).waitFor();
    await map.press('ArrowDown');
    await page.getByText(/You are in the Stone landing/).waitFor();
    for (const room of ['Silt hall', 'Vault door', 'Record room', 'Archive vault']) {
      await map.getByRole('button', {name: room, exact: true}).click();
      await page.getByText(new RegExp('You are in the ' + room)).waitFor();
    }
    const archive = await savedCampaign(page);
    assert.equal(archive.inventory.at(-1).itemId, 'tidebound-codex');
    await page.getByRole('button', {name: 'Leave the archive for the quay'}).click();
    await page.getByRole('button', {name: 'Use the compass to enter the archive'}).click();
    await page.getByText(/You are in the Archive vault/).waitFor();
    assert.deepEqual(await savedCampaign(page), archive);
    assert.equal(await page.getByRole('heading', {name: 'Codex waypoints'}).isVisible(), false);
    await page.getByRole('button', {name: 'Leave the archive for the quay'}).click();
    await page.getByRole('button', {name: 'Travel to Ranger Shelter', exact: true}).click();
    await page.getByRole('heading', {name: 'Ranger Shelter', exact: true}).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByRole('heading', {name: 'Ranger Shelter', exact: true}).waitFor();
    await page.getByRole('button', {name: 'Travel to Sunken Quay', exact: true}).click();
    await page.getByRole('heading', {name: 'Sunken Quay', exact: true}).waitFor();
    assert.deepEqual(await savedCampaign(page), {...archive, checkpointId: 'sunken-quay'});
    await page.getByRole('button', {name: 'Rest at the quay'}).click();
    await page.getByRole('button', {name: 'Use the compass to enter the archive'}).click();
    await page.getByRole('button', {name: 'Enter the pump chamber'}).click();
    await page.getByText(/Sluice Construct .* HP 94\/94/).waitFor();
    for (const action of ['Strike', 'Strike', 'Guard', 'Shield Bash (2 left)', 'Strike', 'Guard', 'Shield Bash (1 left)', 'Strike']) {
      await page.getByRole('button', {name: action, exact: true}).click();
    }
    await page.getByText(/The service tunnel is dry/).waitFor();
    for (const room of ['Record room', 'Vault door', 'Pump landing', 'Dry service tunnel', 'Supply cache']) {
      await map.getByRole('button', {name: room, exact: true}).click();
    }
    await page.reload();
    await openCampaign();
    await page.getByText(/You are in the Supply cache/).waitFor();
    const claim = page.getByRole('button', {name: 'Claim the archive supply crate', exact: true});
    await claim.click();
    await page.reload();
    await openCampaign();
    await page.getByText(/You are in the Supply cache/).waitFor();
    assert.equal(await claim.isVisible(), false);
    assert.equal((await savedCampaign(page)).citadel.supplies, archive.citadel.supplies + 1);
    await page.getByRole('button', {name: 'Take the culvert to the quay', exact: true}).click();
    await page.getByRole('heading', {name: 'Sunken Quay', exact: true}).waitFor();
    await page.reload();
    await openCampaign();
    await page.getByRole('button', {name: 'Take the culvert to the archive cache', exact: true}).click();
    await page.getByText(/You are in the Supply cache/).waitFor();
    assert.equal(await claim.isVisible(), false);
    assert.deepEqual(await save(page), legacy);
  }, context => seed(context));
});

test('campaign backup download and explicit restore preserve the expedition save', async () => {
  const campaignKey = 'sohstx.tempest-delver.campaign';
  await session({}, async page => {
    await page.getByRole('link', {name: 'Play the campaign'}).click();
    await page.getByRole('button', {name: 'Begin campaign'}).click();
    await page.getByText('A stormbound sentinel blocks the path out of the ruins.').waitFor();
    await page.getByText('Campaign backup', {exact: true}).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', {name: 'Download campaign backup'}).click();
    const file = await download;
    const contents = await readFile(await file.path());
    assert.equal(file.suggestedFilename(), 'tempest-delver-campaign.json');
    const original = JSON.parse(contents.toString());
    const input = page.getByLabel('Load campaign backup');
    const replace = page.getByRole('button', {name: 'Replace campaign with this backup'});
    await page.getByRole('button', {name: 'Enter the ruins'}).click();
    await page.getByText(/Stormbound Sentinel .* HP 21\/21/).waitFor();
    await input.setInputFiles({name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{"schemaVersion":2}')});
    await page.getByText(/Choose a Tempest Delver campaign backup/).waitFor();
    assert.equal(await replace.isVisible(), false);
    await input.setInputFiles({name: file.suggestedFilename(), mimeType: 'application/json', buffer: contents});
    await replace.waitFor();
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).checkpointId, campaignKey), 'awakening-encounter');
    await replace.click();
    await page.getByText('Campaign restored.', {exact: true}).waitFor();
    assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), campaignKey), original);
    assert.deepEqual(await save(page), legacy);
  }, context => seed(context));
});

test('party recruitment and orders persist and affect Awakening combat', async () => {
  await session({viewport: {width: 390, height: 844}}, async page => {
    const openCampaign = () => page.getByText('Campaign', {exact: true}).click();
    const campaign = page.locator('.campaign');
    await openCampaign();
    await campaign.getByLabel('Starting class').selectOption('guardian');
    await campaign.getByRole('button', {name: 'Begin campaign'}).click();
    await campaign.getByRole('button', {name: 'Recruit Tamsin'}).click();
    await campaign.getByLabel('Tamsin order').selectOption('defend');
    await page.waitForFunction(() => {
      const data = JSON.parse(localStorage.getItem('sohstx.tempest-delver.campaign'));
      return data.party[1]?.order === 'defend';
    });
    await page.reload();
    await openCampaign();
    assert.equal(await campaign.getByLabel('Tamsin order').inputValue(), 'defend');
    assert.equal(await page.locator('#campaign-party-size').textContent(), '2 of 4 party members, including your leader');
    await campaign.getByRole('button', {name: 'Enter the ruins'}).click();
    await campaign.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.waitForFunction(() => document.querySelector('#campaign-report').textContent.includes('HP 17/21 · Your HP 32/32'));
    assert.equal(await campaign.getByRole('button', {name: 'Recruit Ilya'}).isVisible(), false);
    await campaign.getByLabel('Tamsin order').selectOption('focus');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('sohstx.tempest-delver.campaign')).party[1].order === 'focus');
    await campaign.getByRole('button', {name: 'Strike', exact: true}).click();
    await page.waitForFunction(() => document.querySelector('#campaign-report').textContent.includes('HP 11/21 · Your HP 31/32'));
    await page.getByText(/The Sentinel is charging a heavy strike/).waitFor();
    await campaign.getByRole('button', {name: 'Guard', exact: true}).click();
    await page.getByText(/Dealt 0 damage. Took 0/).waitFor();
    assert.doesNotMatch(await page.locator('#campaign-report').textContent(), /charging a heavy strike/);
    assert.deepEqual(await save(page), legacy);
  }, context => seed(context));
});
