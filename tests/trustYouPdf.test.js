import {describe,it,expect} from 'vitest';
import {buildTrustYouPdf,formatCell} from '../src/services/trustYouPdf';
import {HOTELS,PERIODS,SOURCES} from '../src/services/trustYouHistory';

const columns=[['rps','RPS'],['reviews','Reviews'],['responseRate','Response rate'],['surveys','Survey submitted'],['nps','NPS'],['npsResponses','NPS responses']];
// Invented figures only.
const make=()=>HOTELS.flatMap((hotel,h)=>PERIODS.flatMap(period=>SOURCES.map(source=>({
 hotel,period,source,through:'2026-02-10',start:period==='MTD'?'2026-02-01':'2026-01-01',
 rps:80+h,reviews:source==='Google'&&h===1?0:20+h,responseRate:source==='All sources'?30.5:null,
 surveys:source==='All sources'?9:null,nps:source==='All sources'&&h===2?null:source==='All sources'?40:null,
 npsResponses:source==='All sources'?(h===2?0:9):null}))));
const text=b=>new TextDecoder('latin1').decode(b);

describe('trustYouPdf',()=>{
 it('writes a valid single-file PDF with header, xref and EOF',()=>{
  const s=text(buildTrustYouPdf(make(),columns,{filters:'All hotels'}));
  expect(s.startsWith('%PDF-1.4')).toBe(true);
  expect(s.trimEnd().endsWith('%%EOF')).toBe(true);
  const at=Number(/startxref\n(\d+)/.exec(s)[1]);
  expect(s.slice(at,at+4)).toBe('xref');
 });
 it('includes every selected row and the through date',()=>{
  const rows=make();const s=text(buildTrustYouPdf(rows,columns));
  expect(s).toContain('Data through 2026-02-10');
  expect((s.match(/Mercure Dubai Deira/g)||[]).length).toBe(8);
  expect(s).toContain('Page 1 of 1');
 });
 it('shows N/A not zero for no-review and no-NPS-response rows',()=>{
  expect(formatCell({rps:null,reviews:0},'rps')).toBe('N/A');
  expect(formatCell({nps:null,npsResponses:0},'nps')).toBe('N/A');
  expect(formatCell({rps:0,reviews:3},'rps')).toBe('0.00');
  expect(formatCell({responseRate:30.5},'responseRate')).toBe('30.50%');
  expect(formatCell({surveys:null},'surveys')).toBe('-');
 });
 it('respects the metric selection and refuses an empty selection',()=>{
  const s=text(buildTrustYouPdf(make(),[['reviews','Reviews']]));
  expect(s).not.toContain('Response rate');
  expect(()=>buildTrustYouPdf([],columns)).toThrow('No matching');
 });
 it('escapes PDF special characters and non-Latin-1 text',()=>{
  const rows=[{...make()[0],hotel:'A (test) \\ B \u2014 \u00e9'}];
  const s=text(buildTrustYouPdf(rows,columns));
  expect(s).toContain('A \\(test\\) \\\\ B - -');
 });
});

describe('trustYouPdf pagination',()=>{
 it('adds pages when more rows are exported than fit',()=>{
  const rows=[...make(),...make()];
  const s=text(buildTrustYouPdf(rows,columns));
  expect(s).toContain('Page 2 of 2');
  expect((s.match(/\/Type \/Page /g)||[]).length).toBe(2);
 });
});
