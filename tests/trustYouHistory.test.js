import {expect,it} from 'vitest';
import {HOTELS,PERIODS,SOURCES,composeCSV,parseHistoryCSV,normalizeSaved} from '../src/services/trustYouHistory.js';

const through='2026-12-04';
export const rows=HOTELS.flatMap(hotel=>PERIODS.flatMap(period=>SOURCES.map((source,i)=>{
 const all=i===0,zero=i===2;
 return {through,start:period==='MTD'?'2026-12-01':'2026-01-01',hotel,period,source,
  reviews:all?60:zero?0:10,rps:zero?null:87.1,surveys:all?12:null,nps:all?-12.5:null,npsResponses:all?10:null,responseRate:zero?null:34.1};
})));
it('round-trips all 24 data rows and keeps zero reviews separate from missing RPS',()=>{
 const result=parseHistoryCSV(composeCSV(rows),through);
 expect(result.rows).toEqual(rows);
 expect(result.rows.filter(r=>r.nps===-12.5)).toHaveLength(6);
 expect(result.rows.filter(r=>r.reviews===0&&r.rps===null)).toHaveLength(6);
});
it('rejects incomplete, synthetic, future, duplicate, and mixed-period imports',()=>{
 const scan=composeCSV(rows);
 expect(()=>parseHistoryCSV(composeCSV(rows.slice(0,-1)),through)).toThrow(/24/);
 expect(()=>parseHistoryCSV(scan.replaceAll('Official TrustYou CXP Analytics','SYNTHETIC DEMO'),through)).toThrow(/Synthetic/);
 expect(()=>parseHistoryCSV(scan,'2026-12-03')).toThrow(/date/);
 expect(()=>parseHistoryCSV(composeCSV([...rows.slice(0,-1),rows[0]]),through)).toThrow(/Duplicate/);
 expect(()=>parseHistoryCSV(composeCSV([{...rows[0],start:'2026-01-01'},...rows.slice(1)]),through)).toThrow(/period/);
});
it('keeps two captures on the same date, newest first',()=>{
 const base=parseHistoryCSV(composeCSV(rows),through);
 expect(normalizeSaved({first:{...base,importedAt:'2026-12-04T08:00:00Z'},second:{...base,importedAt:'2026-12-04T09:00:00Z'},bad:{rows:[]}}).map(s=>s.id)).toEqual(['second','first']);
});
