(function (target) {
  const hour = 3_600_000;
  const validTime = (value, now) => {
    const parsed = typeof value === 'string' ? Date.parse(value) : NaN;
    return Number.isFinite(parsed) && parsed <= now ? parsed : null;
  };
  function assess(snapshot, now = Date.now()) {
    const observed = validTime(snapshot?.observedAt, now);
    if (observed === null || snapshot?.availability !== 'available') return { state: 'unknown', label: 'Unavailable' };
    if (now - observed > 15 * 60_000) return { state: 'unknown', label: 'Stale snapshot' };
    if (['Passive Mode', 'SxS Passive Mode', 'EDR Block Mode'].includes(snapshot.mode)) {
      return { state: 'attention', label: 'Defender is not the active provider' };
    }
    if (snapshot.service === false || snapshot.antivirus === false || snapshot.realtime === false) {
      return { state: 'attention', label: 'A protection control is off' };
    }
    const updated = validTime(snapshot.signaturesAt, now);
    if (snapshot.mode !== 'Normal' || ![snapshot.service, snapshot.antivirus, snapshot.realtime].every(value => value === true)
        || updated === null || typeof snapshot.signaturesOutdated !== 'boolean') {
      return { state: 'unknown', label: 'Partial evidence' };
    }
    if (snapshot.signaturesOutdated || now - updated > 48 * hour) return { state: 'attention', label: 'Signatures need attention' };
    return { state: 'ok', label: 'Defender reports active protection' };
  }
  const eventLabels = {
    1000: 'Scan started', 1001: 'Scan finished', 1002: 'Scan stopped', 1005: 'Scan failed',
    1116: 'Threat detected', 1117: 'Remediation action reported', 1118: 'Remediation action failed',
    1119: 'Critical remediation error',
  };
  function history(records, now = Date.now()) {
    const seen = new Set();
    const events = [];
    for (const record of Array.isArray(records) ? records : []) {
      if (!Number.isSafeInteger(record?.recordId) || record.recordId < 1 || !Object.hasOwn(eventLabels, record.id)
        || validTime(record.at, now) === null || seen.has(record.recordId)) continue;
      seen.add(record.recordId);
      const {id, recordId, at, scanGroup} = record;
      events.push({id, recordId, at, scanGroup: Number.isSafeInteger(scanGroup) && scanGroup > 0 ? scanGroup : null,
        kind: id >= 1100 ? (id === 1116 ? 'detection' : 'remediation') : 'scan', label: eventLabels[id]});
    }
    events.sort((a,b) => Date.parse(a.at) - Date.parse(b.at) || a.recordId - b.recordId);
    const starts = new Map();
    for (const event of events) {
      if (event.scanGroup === null) continue;
      if (event.id === 1000) starts.set(event.scanGroup, starts.has(event.scanGroup) ? null : event);
      else if (event.kind === 'scan') {
        const start = starts.get(event.scanGroup);
        if (start && start.recordId < event.recordId) {
          event.durationSeconds = Math.round((Date.parse(event.at) - Date.parse(start.at)) / 1000);
        }
        starts.delete(event.scanGroup);
      }
    }
    return events.reverse();
  }
  const metricFor = {
    1000:'scansStarted', 1001:'scansFinished', 1002:'scansStopped', 1005:'scansFailed',
    1116:'detections', 1117:'actionsReported', 1118:'actionErrors', 1119:'actionErrors',
  };
  const emptyTotals = () => ({
    events:0, scansStarted:0, scansFinished:0, scansStopped:0, scansFailed:0,
    detections:0, actionsReported:0, actionErrors:0,
  });
  function analyze(events, {days = 7, now = Date.now(), utc = false, complete = false} = {}) {
    const anchor = new Date(now);
    if (utc) anchor.setUTCHours(0,0,0,0);
    else anchor.setHours(0,0,0,0);
    const buckets = Array.from({length:days}, (_,index)=>{
      const day = new Date(anchor);
      if (utc) day.setUTCDate(day.getUTCDate()+index-days+1);
      else day.setDate(day.getDate()+index-days+1);
      return {start:day.toISOString(),counts:complete?emptyTotals():null};
    });
    const totals = emptyTotals();
    const durations = [];
    const included = [];
    for(const event of events){
      const at = validTime(event.at,now);
      const metric = metricFor[event.id];
      if (at === null || !metric) continue;
      const bucket = buckets.findLast(day=>Date.parse(day.start)<=at);
      if (!bucket) continue;
      bucket.counts ??= emptyTotals();
      bucket.counts[metric]++;
      bucket.counts.events++;
      totals[metric]++;
      totals.events++;
      included.push(event);
      if(event.id===1001 && Number.isFinite(event.durationSeconds)) durations.push(event.durationSeconds);
    }
    durations.sort((a,b)=>a-b);
    const count = durations.length;
    const scanDuration = count ? {samples:count,
      medianSeconds:(durations[Math.floor((count-1)/2)]+durations[Math.floor(count/2)])/2,
      minSeconds:durations[0],maxSeconds:durations[count-1]} : null;
    return {days:buckets,totals,scanDuration,events:included};
  }
  function missionReceipt(snapshot, now = Date.now()) {
    const timestamp = value => {
      const time = validTime(value,now);
      return time === null ? null : new Date(time).toISOString();
    };
    const observedAt = timestamp(snapshot?.observedAt);
    const historyAt = timestamp(snapshot?.historyObservedAt);
    const historyAvailable = snapshot?.eventState === 'available' && historyAt !== null && Array.isArray(snapshot.events);
    const verified = snapshot?.availability === 'available' && observedAt !== null;
    const report = historyAvailable ? analyze(history(snapshot.events,now),{now:Date.parse(historyAt),utc:true}) : null;
    return {schemaVersion:1,type:'defender-analytics',source:'microsoft-defender',generatedAt:new Date(now).toISOString(),
      protection:{...assess(snapshot,now),observedAt,
        freshness:!verified?'unavailable':now-Date.parse(observedAt)>15*60_000?'stale':'current'},
      history:{observedAt:historyAt,windowDays:7,coverage:'bounded-unverified',
        freshness:!historyAvailable?'unavailable':now-Date.parse(historyAt)>30*60_000?'stale':'current',
        totals:report?.totals??null,scanDuration:report?.scanDuration??null,days:report?.days??[]}};
  }
  const api = { assess, history, analyze, missionReceipt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else target.DefenderEvidence = api;
})(globalThis);
