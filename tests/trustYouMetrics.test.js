import {describe, expect, it} from 'vitest';
import {HEADERS,TEMPLATE,parseTrustYouSnapshot} from '../src/services/trustYouMetrics';

const parse=(line,through='2026-11-30')=>parseTrustYouSnapshot(TEMPLATE+'\n'+line,through,'2026-12-04');
describe('TrustYou YTD importer',()=>{
 it('accepts quoted CSV, separator commas and a missing channel',()=>{
  expect(parse('"Example, Dubai",90.2,"1,875",42.00%,8.6,').hotels).toEqual([
   {hotel:'Example, Dubai',rps:90.2,reviews:1875,responseRate:42,booking:8.6,tripadvisor:null}]);
 });
 it('preserves trailing blank Excel cells and maps the date window',()=>{
  const report=parseTrustYouSnapshot(HEADERS.join('\t')+'\r\nExample\t90\t1,875\t42%\t\t','2026-12-04','2026-12-04');
  expect(report.from).toBe('2026-01-01');
  expect(report.hotels[0]).toMatchObject({reviews:1875,booking:null,tripadvisor:null});
 });
 it.each(['2026-02-31','2026-12-05','2026-00-10'])('rejects invalid dates: %s',d=>{
  expect(()=>parse('Example,90,1875,,,',d)).toThrow(/valid report end date/);
 });
 it.each([['Example,105,1875,,,','RPS'],['Example,90,1.5,,,','Reviews'],['Example,90,10,,8.5,5.1','Tripadvisor'],['Example,90,10,,11,','Booking.com']])('rejects invalid metric values: %s',(line,name)=>{
  expect(()=>parse(line)).toThrow(name);
 });
 it('rejects duplicate hotels and unexpected review exports',()=>{
  expect(()=>parse('Example Hotel,90,5,,,\nEXAMPLE  HOTEL,87,3,,,')).toThrow(/duplicate hotel/);
  expect(()=>parseTrustYouSnapshot('Review ID,Review Text\n1,Test','2026-12-04','2026-12-04')).toThrow(/column headers/);
 });
});
