// @vitest-environment jsdom
import {describe,it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor} from '@testing-library/react';
import TrustYouReports from '../src/pages/TrustYouReports';
import {mockAdapter} from '../src/services/reportPullAdapter';
import {runPool,checkCustomRange,applyDateSelection,CATALOG} from '../src/services/reportCatalog';

afterEach(cleanup);
const open=async(props={})=>{render(<TrustYouReports today="2026-02-10" {...props}/>);await screen.findByText('Select all available');};
const run=()=>fireEvent.click(screen.getByRole('button',{name:'Run sample pull'}));
const pick=names=>names.forEach(n=>fireEvent.click(screen.getByLabelText(new RegExp(n))));
const items=()=>screen.getAllByRole('listitem').map(li=>li.textContent);

describe('TrustYouReports',()=>{
 it('states the preview is not connected and keeps the two steps separate',async()=>{
  await open();
  expect(screen.getByRole('note').textContent).toContain('Not connected to TrustYou');
  expect(screen.getByText(/Step 1. Pull reports/)).toBeTruthy();
  expect(screen.getByText(/Step 2. Filter, preview and export/)).toBeTruthy();
  expect(screen.getByRole('button',{name:'Run sample pull'}).disabled).toBe(true);
 });
 it('never selects reports the account lacks, even with Select all',async()=>{
  await open();
  const box=screen.getByLabelText(/Competitor Benchmark/);
  expect(box.disabled).toBe(true);
  fireEvent.click(screen.getByText('Select all available'));
  expect(box.checked).toBe(false);
  expect(screen.getByLabelText(/KPI Overview/).checked).toBe(true);
 });
 it('pulls once, then display filters change the preview and export summary without a second pull',async()=>{
  const pull=vi.fn(mockAdapter.pull);
  await open({adapter:{...mockAdapter,pull}});
  pick(['KPI Overview','NPS Summary']);run();
  await screen.findByText(/Pull finished\. All/);
  expect(pull).toHaveBeenCalledTimes(2);
  const summary=()=>screen.getByTestId('export-summary').textContent;
  expect(summary()).toContain('12 rows');
  fireEvent.change(screen.getByLabelText('Hotel',{selector:'#rv-hotel'}),{target:{value:'Mercure Dubai Deira'}});
  fireEvent.change(screen.getByLabelText('Period',{selector:'#rv-period'}),{target:{value:'YTD'}});
  fireEvent.change(screen.getByLabelText('Report',{selector:'#rv-report'}),{target:{value:'nps-summary'}});
  expect(summary()).toContain('1 rows');
  expect(summary()).toContain('Through, From, Hotel, Period, Source, NPS, NPS responses');
  expect(summary()).not.toContain('RPS');
  expect(pull).toHaveBeenCalledTimes(2);
 });
 it('Excel and PDF downloads use exactly the filtered rows',async()=>{
  await open();pick(['KPI Overview']);run();await screen.findByText(/Pull finished\. All/);
  fireEvent.change(screen.getByLabelText('Hotel',{selector:'#rv-hotel'}),{target:{value:'ibis Styles Dubai Deira'}});
  const names=[];const saved=URL.createObjectURL,rev=URL.revokeObjectURL;let pdf;
  const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(function(){names.push(this.download);});
  URL.createObjectURL=b=>{if(b.type==='application/pdf')pdf=b;return 'blob:x';};URL.revokeObjectURL=()=>{};
  try{
   fireEvent.click(screen.getByRole('button',{name:'Download Excel'}));
   fireEvent.click(screen.getByRole('button',{name:'Download PDF'}));
  }finally{click.mockRestore();URL.createObjectURL=saved;URL.revokeObjectURL=rev;}
  expect(names).toEqual(['trustyou-sample-2026-02-10.xlsx','trustyou-sample-2026-02-10.pdf']);
  const text=new TextDecoder('latin1').decode(await new Promise(res=>{const r=new FileReader();r.onload=()=>res(new Uint8Array(r.result));r.readAsArrayBuffer(pdf);}));
  expect(text).toContain('ibis Styles Dubai Deira');
  expect(text).not.toContain('Mercure Dubai Deira');
 });
 it('custom dates: validates, and skips reports without custom support instead of substituting',async()=>{
  await open();
  fireEvent.change(screen.getByLabelText('Dates'),{target:{value:'custom'}});
  fireEvent.change(screen.getByLabelText('From'),{target:{value:'2026-02-10'}});
  fireEvent.change(screen.getByLabelText('To'),{target:{value:'2026-02-01'}});
  expect(screen.getByRole('alert').textContent).toContain('start date is after');
  fireEvent.change(screen.getByLabelText('From'),{target:{value:'2026-02-01'}});
  fireEvent.change(screen.getByLabelText('To'),{target:{value:'2026-02-09'}});
  pick(['KPI Overview','Response Rate']);run();
  await screen.findByText(/Pull finished\. All/);
  expect(items().some(t=>t.includes('Skipped KPI Overview')&&t.includes('custom dates not supported'))).toBe(true);
  expect(items().some(t=>t.includes('Succeeded Response Rate'))).toBe(true);
  expect(screen.getAllByText('Custom').length).toBeGreaterThan(0);
 });
 it('reports a failed report and keeps the others',async()=>{
  await open({failIds:['nps-summary']});
  pick(['NPS Summary','KPI Sources']);run();
  await screen.findByText(/Partial result: 1 of 2 reports finished, 1 failed/);
  expect(items().some(t=>t.includes('Failed NPS Summary'))).toBe(true);
  expect(items().some(t=>t.includes('Succeeded KPI Sources'))).toBe(true);
 });
 it('shows an error when the report list cannot load, and uses no network',async()=>{
  const f=vi.spyOn(globalThis,'fetch').mockImplementation(()=>{throw Error('network used');});
  render(<TrustYouReports adapter={{...mockAdapter,listEntitled:async()=>{throw Error('offline');}}}/>);
  await screen.findByText(/Report list could not load: offline/);
  expect(f).not.toHaveBeenCalled();f.mockRestore();
 });
});

describe('helpers',()=>{
 it('checkCustomRange rules',()=>{
  expect(checkCustomRange('2026-02-01','2026-02-09','2026-02-10')).toBe('');
  expect(checkCustomRange('2026-02-01','2026-02-11','2026-02-10')).toContain('future');
  expect(checkCustomRange('2026-13-01','2026-02-09','2026-02-10')).toContain('YYYY-MM-DD');
  expect(checkCustomRange('2024-01-01','2026-02-09','2026-02-10')).toContain('at most');
 });
 it('runPool caps concurrency, keeps order and isolates failures',async()=>{
  let live=0,max=0;
  const out=await runPool([1,2,3,4,5,6],async n=>{live++;max=Math.max(max,live);await new Promise(r=>setTimeout(r,5));live--;if(n===4)throw Error('x');return n;},3);
  expect(max).toBeLessThanOrEqual(3);
  expect(out.map(o=>o.ok)).toEqual([true,true,true,false,true,true]);
  expect(out[0].value).toBe(1);
 });
 it('applyDateSelection custom keeps supported reports only',()=>{
  const r=applyDateSelection(CATALOG,{mode:'custom',from:'2026-02-01',to:'2026-02-09'});
  expect(r.ready.map(d=>d.id).sort()).toEqual(['response-rate','review-list']);
 });
});
