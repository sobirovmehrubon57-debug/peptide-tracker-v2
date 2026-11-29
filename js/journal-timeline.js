(function attachJournalTimeline(root){
  'use strict';
  const DAY_MS = 24 * 60 * 60 * 1000;
  const RANGE_DAYS = Object.freeze({ '7d':7, '30d':30, '90d':90 });
  function validRecord(record, peptideId){
    return Boolean(record && record.peptideId === peptideId &&
      ['done','pending','skipped'].includes(record.status) &&
      typeof record.datetimeISO === 'string' &&
      Number.isFinite(new Date(record.datetimeISO).getTime()) &&
      Number.isFinite(Number(record.dose)) && Number(record.dose) > 0);
  }
  function selectRecords(records, peptideId, range, now){
    const timestamp = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const start = RANGE_DAYS[range] ? timestamp - RANGE_DAYS[range] * DAY_MS : -Infinity;
    return (Array.isArray(records) ? records : [])
      .filter(record => validRecord(record, peptideId))
      .filter(record => new Date(record.datetimeISO).getTime() >= start)
      .slice()
      .sort((a,b) => new Date(a.datetimeISO).getTime() - new Date(b.datetimeISO).getTime() ||
        String(a.id || '').localeCompare(String(b.id || '')));
  }
  function getBounds(records, range, now){
    if (!Array.isArray(records) || !records.length) return null;
    const timestamp = Number.isFinite(Number(now)) ? Number(now) : Date.now();
    const eventTimes = records.map(record => new Date(record.datetimeISO).getTime());
    const end = Math.max(timestamp, ...eventTimes);
    const start = RANGE_DAYS[range] ? timestamp - RANGE_DAYS[range] * DAY_MS : Math.min(...eventTimes);
    return { start, end: end > start ? end : start + 1 };
  }
  function nearestRecord(records, timestamp){
    if (!Array.isArray(records) || !records.length || !Number.isFinite(Number(timestamp))) return null;
    return records.reduce((nearest, record) => {
      const currentTime = new Date(record.datetimeISO).getTime();
      if (!nearest) return record;
      const bestDistance = Math.abs(new Date(nearest.datetimeISO).getTime() - Number(timestamp));
      return Math.abs(currentTime - Number(timestamp)) < bestDistance ? record : nearest;
    }, null);
  }
  function summarize(records){
    return (Array.isArray(records) ? records : []).reduce((summary,record)=>{
      if (record && Object.prototype.hasOwnProperty.call(summary,record.status)) summary[record.status] += 1;
      return summary;
    },{done:0,pending:0,skipped:0});
  }
  root.PT_JOURNAL_TIMELINE = Object.freeze({ selectRecords, getBounds, nearestRecord, summarize });
})(window);
