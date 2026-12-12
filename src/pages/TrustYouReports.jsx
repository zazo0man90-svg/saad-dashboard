import {useEffect,useMemo,useState} from 'react';
import {CATALOG,PERIODS,selectReports,applyDateSelection,groupByCategory,checkCustomRange,runPool} from '../services/reportCatalog';
import {mockAdapter} from '../services/reportPullAdapter';
import {HOTELS,dubaiDate} from '../services/trustYouHistory';
import {buildTrustYouExcel,EXCEL_MIME} from '../services/trustYouExcel';
import {buildTrustYouPdf,PDF_MIME} from '../services/trustYouPdf';

const SPECS=[['rps','RPS'],['reviews','Reviews'],['responseRate','Response rate'],['surveys','Survey submitted'],['nps','NPS'],['npsResponses','NPS responses']];
const MODES=[['both','Month to date and year to date'],['MTD','Month to date'],['YTD','Year to date'],['custom','Custom dates']];
const CHIP={queued:'Queued',running:'Running',ok:'Succeeded',failed:'Failed',skipped:'Skipped'};
const fmt=(v,id)=>typeof v==='number'?v.toLocaleString('en-US',{minimumFractionDigits:['rps','nps','responseRate'].includes(id)?2:0,maximumFractionDigits:2})+(id==='responseRate'?'%':''):'-';

export default function TrustYouReports({adapter=mockAdapter,failIds=[],today=dubaiDate()}){
 const [entitled,setEntitled]=useState(null),[loadError,setLoadError]=useState('');
 const [chosen,setChosen]=useState([]),[mode,setMode]=useState('both'),[from,setFrom]=useState(''),[to,setTo]=useState('');
 const [phase,setPhase]=useState('idle'),[results,setResults]=useState([]),[data,setData]=useState([]),[ranAt,setRanAt]=useState(''),[elapsed,setElapsed]=useState(0);
 const [fReport,setFReport]=useState(''),[fHotel,setFHotel]=useState(''),[fPeriod,setFPeriod]=useState('');
 const [exportError,setExportError]=useState('');
 useEffect(()=>{let live=true;adapter.listEntitled().then(r=>{if(live)setEntitled(r);}).catch(e=>{if(live)setLoadError(e.message);});return ()=>{live=false;};},[adapter]);
 const groups=useMemo(()=>groupByCategory(CATALOG),[]);
 const isEntitled=id=>!!entitled&&entitled.includes(id);
 const custom=mode==='custom';
 const rangeError=custom?checkCustomRange(from,to,today):'';
 const periods=mode==='both'?PERIODS:[mode];
 const supports=d=>custom?!!d.customRange:periods.every(p=>(d.periods||[]).includes(p));
 const toggle=id=>setChosen(c=>c.includes(id)?c.filter(x=>x!==id):[...c,id]);
 const pickAll=()=>setChosen((entitled||[]).filter(id=>CATALOG.some(d=>d.id===id)));
 const label=id=>CATALOG.find(d=>d.id===id)?.label||id;

 const run=async()=>{
  if(rangeError)return;
  setPhase('running');setResults([]);setExportError('');
  const picked=selectReports(CATALOG,entitled||[],{ids:chosen});
  const timed=applyDateSelection(picked.selected,{mode,from,to});
  const out=[...picked.skipped,...timed.skipped].map(s=>({id:s.id,state:'skipped',note:s.reason}));
  const rows=[];
  const t0=Date.now();
  const status=(id,state,note='')=>setResults(cur=>cur.map(r=>r.id===id?{...r,state,note}:r));
  setResults([...out,...timed.ready.map(d=>({id:d.id,state:'queued',note:'Waiting'}))]);
  const pulled=await runPool(timed.ready,async d=>{
   status(d.id,'running','Pulling');
   const r=await adapter.pull(d,{periods:d.periods,range:d.range},{fail:failIds});
   status(d.id,'ok',r.rows.length+' rows'+(d.unsupported?.length?'. '+d.unsupported.join(', ')+' not supported by this report.':''));
   return r;
  },3);
  pulled.forEach((p,i)=>{
   const d=timed.ready[i];
   if(p.ok){rows.push(...p.value.rows);out.push({id:d.id,state:'ok',note:p.value.rows.length+' rows'+(d.unsupported?.length?'. '+d.unsupported.join(', ')+' not supported by this report.':'')});}
   else out.push({id:d.id,state:'failed',note:p.error.message});
  });
  setElapsed(Date.now()-t0);
  setResults(out);setData(rows);setFReport('');setFHotel('');setFPeriod('');
  setRanAt(new Date().toLocaleTimeString('en-GB',{timeZone:'Asia/Dubai',hour:'2-digit',minute:'2-digit'}));
  setPhase('done');
 };

 // Stage 2: display filters work on the pulled rows only. No new fetch.
 const shown=data.filter(r=>(!fReport||r.report===fReport)&&(!fHotel||r.hotel===fHotel)&&(!fPeriod||r.period===fPeriod));
 const columns=SPECS.filter(([k])=>shown.some(r=>typeof r[k]==='number'));
 const pulledReports=[...new Set(data.map(r=>r.report))];
 const pulledPeriods=[...new Set(data.map(r=>r.period))];
 const baseCols=['Through','From','Hotel','Period','Source'];
 const download=kind=>{
  setExportError('');
  try{
   const pdf=kind==='pdf';
   const content=pdf?buildTrustYouPdf(shown,columns,{filters:[fReport?label(fReport):'All pulled reports',fHotel||'All hotels',fPeriod||'All periods','sample data'].join(', ')}):buildTrustYouExcel(shown,columns);
   const stamp=shown.every(r=>r.through===shown[0].through)?shown[0].through:'mixed';
   const url=URL.createObjectURL(new Blob([content],{type:pdf?PDF_MIME:EXCEL_MIME}));
   const a=document.createElement('a');a.href=url;a.download='trustyou-sample-'+stamp+(pdf?'.pdf':'.xlsx');
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch{setExportError('Could not create the download.');}
 };
 const failed=results.filter(r=>r.state==='failed').length,done=results.filter(r=>r.state==='ok').length;
 const Select=({id,label:l,value,onChange,children})=><label htmlFor={id}>{l}<select id={id} value={value} onChange={e=>onChange(e.target.value)}>{children}</select></label>;

 return <section className="panel trustyou-panel" aria-label="TrustYou Reports">
  <div className="panel-heading"><h2>TrustYou report picker</h2><span className="badge">Preview</span></div>
  <p role="note" className="report-banner">{adapter.connected?'Connected to TrustYou.':'Not connected to TrustYou yet. This preview runs on invented sample data and cannot pull real figures.'}</p>
  <p className="section-note">Two steps. Step 1 pulls data once. Step 2 only changes what you see and export; it never fetches again. The saved TrustYou History above is separate and exports figures already stored.</p>

  {loadError?<p role="alert">Report list could not load: {loadError}</p>:!entitled?<p role="status">Loading available reports…</p>:<>
  <div className="report-step"><h3>Step 1. Pull reports</h3>
   <div className="trust-history-filters">
    <Select id="rp-mode" label="Dates" value={mode} onChange={setMode}>{MODES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</Select>
    {custom&&<><label htmlFor="rp-from">From<input id="rp-from" type="date" value={from} max={today} onChange={e=>setFrom(e.target.value)}/></label><label htmlFor="rp-to">To<input id="rp-to" type="date" value={to} max={today} onChange={e=>setTo(e.target.value)}/></label></>}
   </div>
   {custom&&<p className="section-note">Custom dates work only for reports marked below. Other reports are skipped, not changed to month or year to date.</p>}
   {rangeError&&(from||to)&&<p role="alert">{rangeError}</p>}
   <div className="report-actions"><button type="button" className="button secondary" onClick={pickAll}>Select all available</button><button type="button" className="button secondary" onClick={()=>setChosen([])}>Clear</button></div>
   {Object.entries(groups).map(([cat,defs])=><fieldset key={cat} className="report-group"><legend>{cat}</legend>{defs.map(d=>{
    const ok=isEntitled(d.id);
    return <label key={d.id} className={'report-item'+(ok?'':' off')}><input type="checkbox" disabled={!ok} checked={chosen.includes(d.id)} onChange={()=>toggle(d.id)}/><span>{d.label}</span>{!ok&&<em>Not available on this account</em>}{ok&&!supports(d)&&<em>{custom?'Custom dates':periods.join(' + ')} not supported</em>}</label>;
   })}</fieldset>)}
   <div className="trust-history-downloads"><button type="button" className="button primary" disabled={!chosen.length||phase==='running'||!!rangeError} onClick={run}>{adapter.connected?'Pull selected reports':'Run sample pull'}</button></div>
   {phase!=='idle'&&<div role="status" className="report-progress"><p className="report-summary" data-outcome={phase==='running'?'running':failed&&done?'partial':failed?'failed':'ok'}>{phase==='running'?'Pulling '+results.filter(r=>['ok','failed'].includes(r.state)).length+' of '+results.filter(r=>r.state!=='skipped').length+' reports…':failed&&done?'Partial result: '+done+' of '+(done+failed)+' reports finished, '+failed+' failed. The preview below shows finished reports only.':failed?'Pull failed: no report finished.':'Pull finished. All '+done+' reports succeeded.'}{phase==='done'&&<> Sample data, {elapsed} ms (not a real TrustYou timing). Not saved to your dashboard.</>}</p><ul className="report-results">{results.map(r=><li key={r.id} data-state={r.state}><span className={'chip chip-'+r.state}>{CHIP[r.state]}</span> <strong>{label(r.id)}</strong> {r.note}</li>)}</ul></div>}
  </div>

  <div className="report-step"><h3>Step 2. Filter, preview and export</h3>
   {!data.length?<p className="section-note">Run a pull to see results here.</p>:<>
    <p className="section-note">Pulled at {ranAt} Dubai time. Changing these filters does not fetch again.</p>
    <div className="trust-history-filters">
     <Select id="rv-report" label="Report" value={fReport} onChange={setFReport}><option value="">All pulled reports</option>{pulledReports.map(id=><option key={id} value={id}>{label(id)}</option>)}</Select>
     <Select id="rv-hotel" label="Hotel" value={fHotel} onChange={setFHotel}><option value="">All hotels</option>{HOTELS.map(h=><option key={h}>{h}</option>)}</Select>
     <Select id="rv-period" label="Period" value={fPeriod} onChange={setFPeriod}><option value="">All periods</option>{pulledPeriods.map(p=><option key={p}>{p}</option>)}</Select>
    </div>
    {shown.length?<>
     <p className="report-export-note" data-testid="export-summary">Excel and PDF will contain exactly these {shown.length} rows and {baseCols.length+columns.length} columns: {[...baseCols,...columns.map(c=>c[1])].join(', ')}.</p>
     <div className="trustyou-table"><table><caption className="trustyou-caption">Preview of {shown.length} sample rows</caption><thead><tr>{[...baseCols,...columns.map(c=>c[1])].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>{shown.map((r,i)=><tr key={i}><td>{r.through}</td><td>{r.start}</td><th scope="row">{r.hotel}</th><td>{r.period}</td><td>{r.source}</td>{columns.map(([k])=><td key={k}>{fmt(r[k],k)}</td>)}</tr>)}</tbody></table></div>
     <div className="trust-history-downloads"><button type="button" className="button primary" onClick={()=>download('xlsx')}>Download Excel</button><button type="button" className="button primary" onClick={()=>download('pdf')}>Download PDF</button></div>
     {exportError&&<p role="alert">{exportError}</p>}
    </>:<p>No rows match these filters.</p>}
   </>}
  </div></>}
 </section>;
}
