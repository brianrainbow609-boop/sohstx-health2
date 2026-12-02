import test from 'node:test';
import assert from 'node:assert/strict';
import {extendAnalyticsCsp,injectAnalyticsHtml,isAnalyticsEligiblePath} from './analytics.mjs';

test('public landing and games routes are eligible',()=>{
 for(const path of ['/','/games/','/games/catalog.json','/games/hectors-pool-hall/','/Robert/','/pinball/','/TireShop/install.html','/island/','/night-shift/','/tire-shots-rival/'])assert.equal(isAnalyticsEligiblePath(path),true,path);
});
test('health, vault, development and unrelated routes are excluded',()=>{
 for(const path of ['/apps/','/apps/index.html','/personal.html','/clinical.html','/clinical/','/vault/','/development/','/development/unlock','/api/','/health/','/health/modules/','/superetx/','/sprites/'])assert.equal(isAnalyticsEligiblePath(path),false,path);
});
test('the rigging calculator keeps its page free of injected analytics',()=>{
 for(const path of ['/games/nickg-crane/calculator','/games/nickg-crane/calculator.html','/GAMES/NICKG-CRANE/CALCULATOR/'])assert.equal(isAnalyticsEligiblePath(path),false,path);
 assert.equal(isAnalyticsEligiblePath('/games/nickg-crane/'),true);
 assert.equal(isAnalyticsEligiblePath('/games/nickg-crane/install.html'),true);
});
test('route matching is case-insensitive and bounded',()=>{
 assert.equal(isAnalyticsEligiblePath('/ROBERT/'),true);
 assert.equal(isAnalyticsEligiblePath('/Robertish/'),false);
 assert.equal(isAnalyticsEligiblePath('/games-old/'),false);
 assert.equal(isAnalyticsEligiblePath('https://sohstx.com/'),false);
});
test('injects only one external helper before closing head',()=>{
 const html='<!doctype html><html><head><title>SohStx</title></head><body></body></html>';
 const result=injectAnalyticsHtml(html,{token:'public-token',host:'https://us.i.posthog.com'});
 assert.match(result,/<script defer src="\/sohstx-analytics\.js"/);
 assert.equal((result.match(/sohstx-analytics\.js/g)||[]).length,1);
 assert.ok(result.indexOf('sohstx-analytics.js')<result.indexOf('</head>'));
});
test('does not double-inject and leaves malformed documents unchanged',()=>{
 const html='<html><head><script defer src="/sohstx-analytics.js"></script></head></html>';
 assert.equal(injectAnalyticsHtml(html,{token:'x',host:'https://us.i.posthog.com'}),html);
 assert.equal(injectAnalyticsHtml('<html><body>no head</body></html>',{}),'<html><body>no head</body></html>');
});
test('escapes environment values for safe HTML attributes',()=>{
 const result=injectAnalyticsHtml('<head></head>',{token:'a"&<b',host:'https://us.i.posthog.com/?x="y"'});
 assert.match(result,/data-posthog-token="a&quot;&amp;&lt;b"/);
 assert.doesNotMatch(result,/<b/);
});
test('extends existing CSP without removing original sources',()=>{
 const headers=new Headers({'Content-Security-Policy':"default-src 'self'; img-src 'self' data:"});
 extendAnalyticsCsp(headers,'https://us.i.posthog.com');
 const csp=headers.get('Content-Security-Policy');
 assert.match(csp,/default-src 'self'/);
 assert.match(csp,/script-src 'self' https:\/\/us-assets\.i\.posthog\.com/);
 assert.match(csp,/connect-src 'self' https:\/\/us\.i\.posthog\.com/);
 assert.match(csp,/worker-src 'self' blob:/);
 assert.match(csp,/img-src 'self' data:/);
});
test('CSP none is removed only from the extended directives',()=>{
 const headers=new Headers({'Content-Security-Policy':"default-src 'none'; script-src 'none'; connect-src 'none'; worker-src 'none'"});
 extendAnalyticsCsp(headers,'https://us.i.posthog.com');
 const csp=headers.get('Content-Security-Policy');
 assert.doesNotMatch(csp,/script-src 'none'/);
 assert.match(csp,/script-src https:\/\/us-assets\.i\.posthog\.com/);
 assert.match(csp,/worker-src blob:/);
});
test('invalid or missing PostHog host does not alter CSP',()=>{
 const headers=new Headers({'Content-Security-Policy':"default-src 'self'"});
 extendAnalyticsCsp(headers,'http://localhost:3000');
 assert.equal(headers.get('Content-Security-Policy'),"default-src 'self'");
});
