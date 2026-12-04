import {describe,it,expect} from 'vitest';
import {normalizeReputationReport,reportMatrix,monthHeaders} from '../src/services/reputationReport';
import {buildReputationExcel} from '../src/services/trustYouExcel';
import {unzipSync,strFromU8} from 'fflate';
const sample=()=>({year:2026,through:'2026-12-04',hotels:{adagio:{'12':{source:'portal',rps:{score:84.17,count:12},trip:{count:0}}},mercure:{},ibis:{}}});
describe('monthly reputation reports',()=>{
 it('preserves zero counts, missing scores, and month-to-date labels',()=>{
  const r=normalizeReputationReport(sample(),'2026'),m=reportMatrix(r,'adagio');
  expect(monthHeaders(r).at(-1)).toBe('Dec MTD');
  expect(m.find(x=>x.label==='Tripadvisor reviews').values.at(-1)).toBe(0);
  expect(m.find(x=>x.label==='Tripadvisor /5').values.at(-1)).toBe(null);
  expect(m.find(x=>x.label==='TrustYou RPS /100').values.at(-1)).toBe(84.17);
 });
 it('rejects bad days, invalid ranges and inconsistent years',()=>{
  expect(()=>normalizeReputationReport(sample(),2027)).toThrow();
  expect(()=>normalizeReputationReport({...sample(),through:'2026-02-30'},2026)).toThrow();
  const s=sample();s.hotels.adagio['12'].rps.score=110;
  expect(()=>normalizeReputationReport(s,2026)).toThrow();
 });
 it('exports three numerical month-by-month worksheets',()=>{
  const r=normalizeReputationReport(sample(),2026);
  const x=unzipSync(buildReputationExcel(r,Object.keys(r.hotels).map(id=>({name:id,months:monthHeaders(r),rows:reportMatrix(r,id)}))));
  expect(strFromU8(x['xl/workbook.xml'])).toContain('name="ibis"');
  expect(strFromU8(x['xl/worksheets/sheet2.xml'])).toContain('<c r="M5"><v>84.17</v></c>');
  expect(strFromU8(x['xl/worksheets/sheet2.xml'])).toContain('Dec MTD');
 });
});
