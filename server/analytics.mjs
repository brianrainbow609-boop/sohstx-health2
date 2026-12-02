const GAME_ROOTS=['/robert','/pinball','/tireshop','/island','/night-shift','/tire-shots-rival'];
export function isAnalyticsEligiblePath(path){
 if(typeof path!=='string'||!path.startsWith('/'))return false;
 const value=path.toLowerCase();
 if(/^\/games\/nickg-crane\/calculator(?:\.html)?\/?$/.test(value))return false;
 if(value==='/'||value==='/games'||value.startsWith('/games/'))return true;
 return GAME_ROOTS.some(root=>value===root||value.startsWith(root+'/'));
}
function escapeAttribute(value){
 return String(value??'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll("'","&#39;");
}
export function injectAnalyticsHtml(html,{token='',host=''}={}){
 if(typeof html!=='string'||!/<\/head\s*>/i.test(html))return html;
 if(/<script\b[^>]*src=["'][^"']*\/sohstx-analytics\.js(?:\?[^"']*)?["']/i.test(html))return html;
 const tag='<script defer src="/sohstx-analytics.js" data-posthog-token="'+escapeAttribute(token)+'" data-posthog-host="'+escapeAttribute(host)+'"></script>';
 return html.replace(/<\/head\s*>/i,tag+'</head>');
}
function hostOrigin(value){
 try{const url=new URL(value);if(url.protocol!=='https:')return null;return url.origin}catch{return null}
}
function extendOneCsp(value,apiHost){
 const api=hostOrigin(apiHost);if(!api)return value;
 const asset=api.replace('.i.posthog.com','-assets.i.posthog.com');
 const directives=value.split(';').map(x=>x.trim()).filter(Boolean).map(x=>x.split(/\s+/));
 const find=name=>directives.find(x=>x[0].toLowerCase()===name);
 const defaultSrc=find('default-src');
 const ensure=(name,inherited=[])=>{let d=find(name);if(!d){d=[name,...inherited];directives.push(d)}return d};
 const script=ensure('script-src',defaultSrc?.slice(1)??["'self'"]);
 const connect=ensure('connect-src',defaultSrc?.slice(1)??["'self'"]);
 const worker=ensure('worker-src',find('child-src')?.slice(1)??script.slice(1));
 const add=(directive,source)=>{const i=directive.findIndex(x=>x.toLowerCase()==="'none'");if(i>=0)directive.splice(i,1);if(!directive.includes(source))directive.push(source)};
 add(script,asset);add(connect,api);add(worker,'blob:');
 return directives.map(x=>x.join(' ')).join('; ');
}
export function extendAnalyticsCsp(headers,apiHost){
 for(const name of ['Content-Security-Policy','Content-Security-Policy-Report-Only']){
  const current=headers.get(name);
  if(current)headers.set(name,extendOneCsp(current,apiHost));
 }
 return headers;
}
