const ui = id => document.getElementById(id);
const format = new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
const dayFormat = new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric'});
const date = (value,now) => typeof value==='string' && Date.parse(value)<=now ? format.format(new Date(value)) : 'Unknown';
const iso = time => new Date(time).toISOString();
const demoTime = Date.now();
const demo = {
  availability:'available',observedAt:iso(demoTime),historyObservedAt:iso(demoTime),mode:'Normal',service:true,antivirus:true,realtime:true,
  signaturesAt:iso(demoTime-3_600_000),lastScanAt:iso(demoTime-86_400_000),signaturesOutdated:false,eventState:'available',
  events:[
    {id:1000,recordId:1,scanGroup:1,at:iso(demoTime-86_640_000)},
    {id:1001,recordId:2,scanGroup:1,at:iso(demoTime-86_400_000)},
    {id:1116,recordId:3,at:iso(demoTime-3_300_000)},
    {id:1117,recordId:4,at:iso(demoTime-3_120_000)},
  ],
};
let selectedDay = null;
let lastProjection;
let lastProjectionKey;
let refreshMessage = '';
let lastObserved = latestObservation(window.drSohStxSnapshot);

function latestObservation(snapshot) {
  return [snapshot?.observedAt,snapshot?.historyObservedAt].map(Date.parse)
    .filter(time=>Number.isFinite(time)&&time<=Date.now()).reduce((latest,time)=>Math.max(latest,time),-Infinity);
}

function element(kind,text) {
  const item=document.createElement(kind);
  if(text!==undefined)item.textContent=text;
  return item;
}

function duration(seconds) {
  return seconds<60 ? seconds+' s' : Math.floor(seconds/60)+'m '+Math.round(seconds%60)+'s';
}

function render() {
  const now=Date.now();
  const useDemo=ui('source-choice').value==='demo';
  const status=useDemo?demo:window.drSohStxSnapshot;
  const receipt=DefenderEvidence.missionReceipt(status,useDemo?demoTime:now);
  const protection=receipt.protection;
  ui('source').textContent=useDemo?'Synthetic demo · Example data'
    : refreshMessage || (status?.availability==='available'?'Microsoft Defender · Observed '+date(status.observedAt,now)
      : status?'Microsoft Defender · Snapshot unavailable':'Microsoft Defender · No local snapshot collected');
  ui('refresh-snapshot').hidden=useDemo;
  ui('protection').textContent=({ok:'OK',attention:'Needs attention',unknown:'Unknown'})[protection.state]+' · '+protection.label;
  ui('protection').dataset.state=protection.state;
  ui('mode').textContent=['Normal','Passive Mode','SxS Passive Mode','EDR Block Mode'].includes(status?.mode)?status.mode:'Provider mode unknown';
  ui('scan').textContent=date(status?.lastScanAt,now);
  ui('signatures').textContent=date(status?.signaturesAt,now);
  const available=receipt.history.freshness!=='unavailable';
  ui('export-history').hidden=useDemo||!available;
  ui('export-receipt').hidden=useDemo||!status;
  ui('analytics-coverage').textContent=useDemo?'Synthetic activity · Example data'
    : available ? (receipt.history.freshness==='stale'?'Stale capture · ':'Captured ')+date(receipt.history.observedAt,now)
      +' · Counts reflect observed events. Coverage is unverified.'
    : 'History unavailable · Collect a local history snapshot.';
  const days=Number(ui('range').value);
  const snapshotTime=available?Date.parse(receipt.history.observedAt):now;
  const key=[useDemo,available,days].join('|');
  if(lastProjection?.snapshot!==status || key!==lastProjectionKey){
    selectedDay=null;
    const analytics=available?DefenderEvidence.analyze(DefenderEvidence.history(status.events,snapshotTime),{
      days,now:snapshotTime,complete:useDemo,
    }):null;
    lastProjection={snapshot:status,analytics};
    lastProjectionKey=key;
    renderAnalytics(analytics,useDemo);
    renderTimeline();
  }
}

function renderAnalytics(report,useDemo){
  const totals=report?.totals;
  const times=report?.scanDuration;
  const metrics=[
    ['Observed events',totals?.events],
    ['Scans finished',totals?.scansFinished,totals?`${totals.scansStarted} started · ${totals.scansStopped} stopped · ${totals.scansFailed} failed`:null],
    ['Median completed scan',times?duration(times.medianSeconds):null,times?`${times.samples} paired · ${duration(times.minSeconds)} to ${duration(times.maxSeconds)}`:null],
    ['Detections',totals?.detections],
    ['Remediation reports',totals?.actionsReported],
    ['Remediation errors',totals?.actionErrors],
  ];
  ui('metrics').replaceChildren(...metrics.map(([label,value,note])=>{
    const item=element('div');
    const detail=element('dd',String(value??'Unknown'));
    item.append(element('dt',label),detail);
    if(note)detail.append(element('small',note));
    return item;
  }));
  const max=Math.max(1,...(report?.days??[]).map(day=>day.counts?.events??0));
  ui('trend').replaceChildren(...(report?.days??[]).map((day,index)=>{
    const label=dayFormat.format(new Date(day.start));
    const count=day.counts?.events;
    const value=count===undefined?'Unknown':String(count)+(useDemo?'':' observed');
    const item=element('li');
    const button=element('button');
    button.type='button';
    button.dataset.day=day.start;
    button.setAttribute('aria-pressed','false');
    button.append(element('span',label));
    const track=element('span');
    track.className='bar-track';
    track.setAttribute('aria-hidden','true');
    if(count){
      const bar=element('span');
      bar.className='bar-fill';
      bar.style.setProperty('--bar-size',100*count/max+'%');
      bar.style.setProperty('--bar-delay',index*35+'ms');
      track.append(bar);
    }
    button.append(track,element('strong',value));
    button.addEventListener('click',()=>{
      selectedDay=selectedDay===day.start?null:day.start;
      renderTimeline();
    });
    item.append(button);
    return item;
  }));
}

function renderTimeline(){
  const report=lastProjection?.analytics;
  const filter=ui('filter').value;
  const dayKey=value=>new Date(value).toDateString();
  const visible=(report?.events??[]).filter(event=>(filter==='all'||event.kind===filter)
    && (!selectedDay||dayKey(event.at)===dayKey(selectedDay)));
  ui('coverage').textContent=report?'Captured events in the selected window':'History unavailable';
  ui('timeline-selection').textContent=selectedDay?dayFormat.format(new Date(selectedDay))+' · '+visible.length+' matching events'
    : report?visible.length+' matching events':'';
  ui('clear-day').hidden=!selectedDay;
  for(const button of ui('trend').querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.day===selectedDay));
  ui('timeline').replaceChildren(...(visible.length ? visible.map(event=>element('li',
    `${date(event.at,Date.now())} · ${event.label}${event.durationSeconds!==undefined?' · '+duration(event.durationSeconds):''}`
  )) : [element('li',report?'No matching captured events':'History unavailable')]));
}

function download(report,filename){
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)+'\n'],{type:'application/json'}));
  const link=element('a');
  link.href=url;
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

ui('source-choice').addEventListener('change',render);
ui('range').addEventListener('change',render);
ui('filter').addEventListener('change',renderTimeline);
ui('clear-day').addEventListener('click',()=>{
  selectedDay=null;
  renderTimeline();
  ui('filter').focus();
});
ui('theme').addEventListener('change',event=>document.documentElement.dataset.theme=event.target.value);
ui('refresh-snapshot').addEventListener('click',()=>{
  const button=ui('refresh-snapshot');
  button.disabled=true;
  ui('source').textContent='Reading local snapshot…';
  const script=element('script');
  window.drSohStxSnapshot=undefined;
  function finish(){
    const incoming=window.drSohStxSnapshot;
    const at=latestObservation(incoming);
    if(incoming && at===-Infinity){
      window.drSohStxSnapshot=null;
      refreshMessage='Microsoft Defender · Invalid snapshot timestamp';
    } else if(incoming && at<lastObserved){
      window.drSohStxSnapshot=null;
      refreshMessage='Microsoft Defender · Out-of-order snapshot';
    } else {
      if(incoming)lastObserved=at;
      refreshMessage='';
    }
    script.remove();
    button.disabled=false;
    render();
  }
  script.onload=finish;
  script.onerror=finish;
  script.src='snapshot.js?refresh='+Date.now();
  document.head.append(script);
});
ui('export-history').addEventListener('click',()=>{
  const snapshot=window.drSohStxSnapshot;
  if(ui('source-choice').value!=='local'||snapshot?.eventState!=='available')return;
  const events=DefenderEvidence.history(snapshot.events).map(({at,kind,label,durationSeconds})=>({at,kind,label,durationSeconds}));
  download({schemaVersion:1,source:'Microsoft Defender Operational',observedAt:snapshot.historyObservedAt,
    coverage:'Bounded snapshot. Coverage unverified.',events},'dr-sohstx-defender-history.json');
});
ui('export-receipt').addEventListener('click',()=>{
  if(ui('source-choice').value==='local'&&window.drSohStxSnapshot){
    download(DefenderEvidence.missionReceipt(window.drSohStxSnapshot),'dr-sohstx-mission-control-receipt.json');
  }
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
setInterval(render,60_000);
render();
