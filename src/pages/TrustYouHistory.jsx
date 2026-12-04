import {useEffect,useRef,useState} from 'react';
import {dbUtils} from '../services/database';
import {HOTELS,PERIODS,SOURCES,parseHistoryCSV,normalizeSaved,composeCSV} from '../services/trustYouHistory';

import {buildTrustYouExcel,EXCEL_MIME} from '../services/trustYouExcel';

const specs=[['rps','RPS'],['reviews','Reviews'],['responseRate','Response rate'],['surveys','Survey submitted'],['nps','NPS'],['npsResponses','NPS responses']];
const fmt=(x,id)=>typeof x==='number'?x.toLocaleString('en-US',{minimumFractionDigits:['rps','nps','responseRate'].includes(id)?2:0,maximumFractionDigits:2})+(id==='responseRate'?'%':''):'—';
function Menu({id,label,value,onChange,children}){
 return <label htmlFor={id}>{label}<select id={id} value={value} onChange={e=>onChange(e.target.value)}>{children}</select></label>;
}
export default function TrustYouHistory({uid,demo,connection}){
 const [history,setHistory]=useState([]),[loading,setLoading]=useState(!demo),[readError,setReadError]=useState('');
 const [pick,setPick]=useState('latest'),[hotel,setHotel]=useState(''),[period,setPeriod]=useState(''),[source,setSource]=useState('All sources'),[metric,setMetric]=useState('');
 const [preview,setPreview]=useState(null),[error,setError]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const writes=useRef(0);
 useEffect(()=>{
  if(demo)return;
  let active=true;const readGeneration=writes.current;
  dbUtils.getTrustYouHistory(uid).then(r=>{if(!active||readGeneration!==writes.current)return;setLoading(false);if(!r.success){setReadError(r.error);return;}setReadError('');setHistory(normalizeSaved(r.data));})
  .catch(e=>{if(active){setLoading(false);setReadError(e.message);}});
  return ()=>{active=false;};
 },[demo,uid,connection.lastSynced]);
 const readFile=async(file)=>{
  setPreview(null);setError('');setStatus('');
  if(!file)return;
  try{if(file.size>100000)throw Error('Choose an official KPI CSV smaller than 100 KB.');setPreview(parseHistoryCSV(await file.text()));}
  catch(e){setError(e.message);}
 };
 const save=async()=>{
  if(!preview||busy||loading||readError||demo)return;
  if(history.some(s=>s.through===preview.through&&composeCSV(s.rows)===composeCSV(preview.rows))){
   setPreview(null);setStatus('That exact snapshot is already in your history.');return;
  }
  setBusy(true);setError('');writes.current++;
  try{
   const id=crypto.randomUUID(),record={...preview,importedAt:new Date().toISOString()};
   const r=await dbUtils.saveTrustYouHistory(uid,id,record);
   if(!r.success)throw Error(r.error);
   setHistory(prev=>normalizeSaved(Object.fromEntries([...prev.map(s=>[s.id,s]),[id,record]])));
   setPreview(null);setPick(id);setStatus('Snapshot saved on this device and queued for Firebase. Check the sidebar for sync status.');
  }catch(e){setError(e.message);}finally{setBusy(false);}
 };
 const snaps=pick==='all'?history:pick==='latest'?history.slice(0,1):history.filter(s=>s.id===pick);
 const rows=snaps.flatMap(s=>s.rows.map((r,i)=>({...r,key:s.id+i}))).filter(r=>(!hotel||r.hotel===hotel)&&(!period||r.period===period)&&(!source||r.source===source));
 const requiredCounts=metric==='nps'?['reviews','npsResponses']:['reviews'];
 const columns=metric?specs.filter(([id])=>id===metric||requiredCounts.includes(id)):specs;
 const [exportError,setExportError]=useState('');
 const download=(asExcel=false)=>{
  setExportError('');
  try{
   const content=asExcel?buildTrustYouExcel(rows,columns):composeCSV(rows);
   const stamp=rows.every(r=>r.through===rows[0]?.through)?rows[0].through:'history';
   const output=URL.createObjectURL(new Blob([content],{type:asExcel?EXCEL_MIME:'text/csv;charset=utf-8'}));
   const a=document.createElement('a');a.href=output;
   a.download=asExcel?'trustyou-'+stamp+'.xlsx':'trustyou-history-selection.csv';
   document.body.append(a);a.click();a.remove();
   const release=URL.revokeObjectURL.bind(URL);setTimeout(()=>release(output),1000);
  }catch{setExportError('Could not create the download. Try a smaller selection.');}
 };
 return <section className="panel trustyou-panel" aria-label="TrustYou History">
   <div className="panel-heading"><h2>TrustYou History</h2>{!demo&&<span className="badge">{history.length} saved</span>}</div>
   <p className="section-note">Search saved TrustYou snapshots without reopening the portal. Each import is preserved separately. Review counts stay visible with any metric. NPS also shows its own response count.</p>
   {demo?<p className="section-note">Sign in to save and browse your private history.</p>:<>
    <div className="trust-history-filters">
     <Menu id="ty-history-snapshot" label="Snapshot" value={pick} onChange={setPick}><option value="latest">Latest saved snapshot</option><option value="all">All saved snapshots</option>{history.map(s=><option key={s.id} value={s.id}>{s.through} · {new Date(s.importedAt??s.through).toLocaleString('en-GB',{timeZone:'Asia/Dubai'})}</option>)}</Menu>
     <Menu id="ty-history-hotel" label="Hotel" value={hotel} onChange={setHotel}><option value="">All hotels</option>{HOTELS.map(h=><option key={h}>{h}</option>)}</Menu>
     <Menu id="ty-history-period" label="Period" value={period} onChange={setPeriod}><option value="">MTD and YTD</option>{PERIODS.map(p=><option key={p}>{p}</option>)}</Menu>
     <Menu id="ty-history-source" label="Source" value={source} onChange={setSource}><option value="">Show all source rows</option>{SOURCES.map(s=><option key={s}>{s}</option>)}</Menu>
     <Menu id="ty-history-metric" label="Metric" value={metric} onChange={setMetric}><option value="">All metrics</option>{specs.map(([i,l])=><option key={i} value={i}>{l}</option>)}</Menu>
    </div>
    {loading?<p role="status">Loading snapshot history…</p>:readError?<p role="alert">History could not load: {readError}</p>:rows.length?<><div className="trustyou-table"><table><caption className="trustyou-caption">Showing {rows.length} saved rows · Dubai dates</caption><thead><tr>{['Through','From','Hotel','Period','Source',...columns.map(([,l])=>l)].map(x=><th key={x} scope="col">{x}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.key}><td>{r.through}</td><td>{r.start}</td><th scope="row">{r.hotel}</th><td>{r.period}</td><td>{r.source}</td>{columns.map(([id])=><td key={id}>{id==='rps'&&r.reviews===0||id==='nps'&&r.npsResponses===0?'N/A':fmt(r[id],id)}</td>)}</tr>)}</tbody></table></div><div className="trust-history-downloads"><button type="button" className="button primary" onClick={()=>download(true)}>Download Excel</button><button type="button" className="button secondary" onClick={()=>download()}>Download filtered CSV</button></div>{exportError&&<p role="alert">{exportError}</p>}</>:<p>{history.length?'No rows match these filters.':'No historical snapshots saved yet.'}</p>}
    <details className="trust-history-import"><summary>Import a dated scan</summary><p className="section-note">Choose the complete official KPI CSV from the GitHub report or a collected baseline. A filtered export is not a complete scan. Imports contain hotel totals only; don’t upload raw reviews.</p><label htmlFor="ty-history-file">Official KPI CSV</label><input id="ty-history-file" type="file" accept=".csv,text/csv" onChange={e=>{readFile(e.target.files?.[0]);e.target.value='';}}/>
    {preview&&<div><p><strong>{preview.through}</strong> · {preview.rows.length} validated rows across 3 hotels.</p><button type="button" className="button primary" onClick={save} disabled={loading||!!readError||busy}>Save snapshot to history</button></div>}
    {error&&<p role="alert">{error}</p>}{status&&<p role="status">{status}</p>}
    </details>
   </>}
 </section>;
}
