const assert=require('node:assert/strict');
const zlib=require('node:zlib');
const {chromium}=require('playwright');
const base='http://127.0.0.1:8787';
function payload(request){
 const raw=request.postDataBuffer();
 if(!raw)return '';
 try{return raw[0]===0x1f&&raw[1]===0x8b?zlib.gunzipSync(raw).toString('utf8'):raw.toString('utf8')}
 catch{return raw.toString('utf8')}
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 const report={declineSendsNothing:false,acceptLoadsSdk:false,pageviewSent:false,gameOpenSent:false,gameSlugCorrect:false,geoipDisabled:false,noGeoipProperties:false,noRawUserAgent:false,pathOnlyUrls:false,healthExcluded:false,clinicalExcluded:false,developmentExcluded:false};
 try{
  const declineContext=await browser.newContext();
  const declinePage=await declineContext.newPage();
  const declineRequests=[];
  declinePage.on('request',r=>{if(r.url().includes('posthog.com'))declineRequests.push(r.url())});
  const home=await declinePage.goto(base+'/',{waitUntil:'domcontentloaded'});
  assert.equal(home.status(),200);
  await declinePage.waitForSelector('#sohstx-analytics-consent');
  assert.equal(await declinePage.locator('script[src="/sohstx-analytics.js"]').count(),1);
  await declinePage.waitForTimeout(500);
  assert.equal(declineRequests.length,0,'No PostHog request before consent');
  await declinePage.getByRole('button',{name:'Decline'}).click();
  await declinePage.waitForTimeout(1000);
  assert.equal(declineRequests.length,0,'Declining must send no PostHog request');
  report.declineSendsNothing=true;
  await declineContext.close();

  const acceptedContext=await browser.newContext();
  await acceptedContext.route('**/e/**', route => route.fulfill({status:200,contentType:'application/json',body:'{"status":1}'}));
  const page=await acceptedContext.newPage();
  const requests=[];
  page.on('request',r=>{
   if(r.url().includes('posthog.com'))requests.push({url:r.url(),body:payload(r)});
  });
  await page.goto(base+'/?sx_private_probe=secret123#secret456',{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Accept analytics'}).click();
  await page.waitForTimeout(7500);
  report.acceptLoadsSdk=requests.some(r=>r.url.includes('us-assets.i.posthog.com/static/array.js'));
  report.pageviewSent=requests.some(r=>r.body.includes('$pageview'));
  assert.ok(report.acceptLoadsSdk,'Accepting should load the PostHog SDK');
  assert.ok(report.pageviewSent,'Accepting should send a path-only pageview');
  await page.goto(base+'/games/',{waitUntil:'domcontentloaded'});
  await page.locator('a[href="/games/hectors-pool-hall/"]').click();
  await page.waitForTimeout(7500);
  report.gameOpenSent=requests.some(r=>r.body.includes('sohstx_game_open'));
  report.gameSlugCorrect=requests.some(r=>r.body.includes('hectors-pool-hall'));
  const eventBodies=requests.filter(r=>r.url.includes('/e/')).map(r=>r.body);
  report.geoipDisabled=eventBodies.length>0&&eventBodies.every(b=>b.includes('$geoip_disable'));
  report.noGeoipProperties=eventBodies.length>0&&eventBodies.every(b=>!b.includes('$geoip_city_name')&&!b.includes('$geoip_country_code')&&!b.includes('$geoip_latitude')&&!b.includes('"$ip"'));
  report.noRawUserAgent=eventBodies.length>0&&eventBodies.every(b=>!b.includes('$raw_user_agent'));
  const urls=[...eventBodies.join('\n').matchAll(/"\$current_url":"([^"]+)"/g)].map(m=>m[1]);
  report.pathOnlyUrls=urls.length>0&&urls.every(x=>!x.includes('?')&&!x.includes('#'));  const allEvents=eventBodies.join(' ');
  report.noReferrer=eventBodies.length>0&&!/referrer|referring_domain|secret123|secret456/i.test(allEvents);
  assert.ok(report.noReferrer,'Nested referrer and URL secrets must be absent');
  assert.ok(report.gameOpenSent,'Game hub navigation should send game-open event');
  assert.ok(report.gameSlugCorrect,'Nested game slug should be captured accurately');
  assert.ok(report.geoipDisabled&&report.noGeoipProperties,'GeoIP must be disabled and stripped from event payloads');
  assert.ok(report.noRawUserAgent,'Raw user-agent property must be stripped');
  assert.ok(report.pathOnlyUrls,'Pageview URLs must contain only origin and path');
  await page.getByRole('button',{name:'Privacy choices'}).click();
  await page.getByRole('button',{name:'Decline'}).click();
  await page.waitForTimeout(1500);
  const before=requests.filter(r=>r.url.includes('/e/')).length;
  await page.goto(base+'/',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(2500);
  report.withdrawalStopsEvents=requests.filter(r=>r.url.includes('/e/')).length===before;
  assert.ok(report.withdrawalStopsEvents,'Withdrawal must stop future events');
  await acceptedContext.close();

  const healthContext=await browser.newContext();
  await healthContext.addInitScript(()=>localStorage.setItem('sohstx-analytics-consent-v1','accepted'));
  const healthPage=await healthContext.newPage();
  const healthRequests=[];
  healthPage.on('request',r=>{if(r.url().includes('posthog.com'))healthRequests.push(r.url())});
  const personal=await healthPage.goto(base+'/personal.html',{waitUntil:'domcontentloaded'});
  report.healthExcluded=personal.status()===200&&await healthPage.locator('script[src="/sohstx-analytics.js"]').count()===0;
  const clinical=await healthPage.goto(base+'/clinical/',{waitUntil:'domcontentloaded'});
  report.clinicalExcluded=clinical.status()===200&&await healthPage.locator('script[src="/sohstx-analytics.js"]').count()===0;
  const development=await healthPage.goto(base+'/development/',{waitUntil:'domcontentloaded'});
  report.developmentExcluded=development.status()===401&&await healthPage.locator('script[src="/sohstx-analytics.js"]').count()===0;
    const vault=await healthPage.goto(base+'/vault/',{waitUntil:'domcontentloaded'});
  report.vaultExcluded=await healthPage.locator('script[src="/sohstx-analytics.js"]').count()===0;
  assert.ok(report.vaultExcluded,'Vault must not include analytics');
  await healthPage.waitForTimeout(700);
  assert.equal(healthRequests.length,0,'Health and private development pages must not request PostHog');
  assert.ok(report.healthExcluded&&report.clinicalExcluded&&report.developmentExcluded);
  await healthContext.close();
  console.log(JSON.stringify({passed:true,...report,posthogEventRequests:eventBodies.length},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
