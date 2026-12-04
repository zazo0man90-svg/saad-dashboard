import {describe,it,expect} from 'vitest';
import {unzipSync,strFromU8} from 'fflate';
import {templateFor,normalizeComparisons} from '../src/services/reputationTemplate';
import {buildBrandedReputationExcel} from '../src/services/reputationWorkbook';
const example={year:2026,through:'2026-12-04',hotels:{adagio:{'12':{source:'portal',rps:{score:84.17,count:12},trip:{count:0},breakfast:{score:85,count:2}}},mercure:{},ibis:{}}};
describe('the three hotel templates',()=>{
 it('uses the reference wording and keeps the original monthly values and counts separate',()=>{
  let c=normalizeComparisons({adagio:{rps:{target:90,achieved:88.24,prior:89.87,priorMonths:{'01':84,'03':'invalid'}}}});
  let t=templateFor(example,'adagio',c.adagio);
  expect(t.header.slice(11,15)).toEqual(['DEC MTD','Achieved 2026','Target 2026','Variance 2026']);
  expect(t.rows.find(x=>x.id==='basic').label).toBe('Basic Categories 2026');
  expect(t.rows.find(x=>x.id==='rps').values.slice(11)).toEqual([84.17,88.24,90,1.76,89.87,-1.63]);
  expect(t.rows.find(x=>x.id==='trip-count').values[11]).toBe(0);
  expect(t.rows.find(x=>x.id==='trip').values[11]).toBe(null);
  expect(t.counts.find(x=>x.id==='breakfast-count').values[11]).toBe(2);
  expect(t.charts[0].series[0].values.slice(0,3)).toEqual([84,null,null]);
  expect(t.charts[0].series[1].values[11]).toBe(84.17);
 });
 it('creates an independent workbook or three distinct worksheets with five charts per hotel',()=>{
  const sheets=Object.keys(example.hotels).map(id=>templateFor(example,id));
  const separate=unzipSync(buildBrandedReputationExcel(sheets.slice(0,1)));
  const combined=unzipSync(buildBrandedReputationExcel(sheets));
  expect(Object.keys(separate).filter(k=>k.startsWith('xl/charts/'))).toHaveLength(5);
  expect(Object.keys(combined).filter(k=>k.startsWith('xl/charts/'))).toHaveLength(15);
  expect(strFromU8(separate['xl/workbook.xml'])).not.toContain('Mercure');
  expect(strFromU8(combined['xl/workbook.xml'])).toContain('Mercure Dubai Deira');
  expect(strFromU8(combined['xl/worksheets/sheet1.xml'])).toMatch(/<c r="M6" s="7"><v>84\.17<\/v><\/c>/);
 });
});
