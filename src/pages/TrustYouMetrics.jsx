import {useEffect,useState} from 'react';
import {dbUtils} from '../services/database';
import {parseTrustYouSnapshot,TEMPLATE} from '../services/trustYouMetrics';

const dubaiToday=()=>{
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Dubai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(({type,value})=>[type,value]));
 return [parts.year,parts.month,parts.day].join('-');
};
const show=(value,digits)=>typeof value==='number' ? value.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits}) : '—';

export default function TrustYouMetrics({uid,demo,connection}) {
 const [saved,setSaved]=useState(null),[through,setThrough]=useState(dubaiToday),[input,setInput]=useState('');
 const [preview,setPreview]=useState(null),[error,setError]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(demo);
 const [readError,setReadError]=useState('');
 useEffect(()=>{
  if(demo)return;
  let active=true;
  dbUtils.getTrustYouMetrics(uid).then(result=>{
    if(!active)return;
    setLoaded(true);
    if(!result.success){setReadError(result.error);return;}
    setReadError('');
    setSaved(result.data?.schemaVersion===1 ? result.data : null);
  }).catch(e=>{if(active){setLoaded(true);setReadError(e.message);}});
  return ()=>{active=false;};
 },[uid,demo,connection.lastSynced]);
 const check=e=>{
  e.preventDefault();setError('');setStatus('');setPreview(null);
  try {
   const report=parseTrustYouSnapshot(input,through,dubaiToday());
   if(saved?.through>report.through)throw new Error('The saved report is newer than this import.');
   setPreview(report);
  } catch(e){setError(e.message);}
 };
 const save=async()=>{
  if(!preview||demo||readError||!loaded||busy)return;
  if(saved?.through>preview.through){setError('The saved report is newer than this import.');return;}
  setBusy(true);setError('');
  try{
   const report={...preview, importedAt:new Date().toISOString()};
   const result=await dbUtils.saveTrustYouMetrics(uid,report);
   if(!result.success)throw new Error(result.error);
   setSaved(report);setPreview(null);setInput('');
   setStatus('Saved on this device. Check the sidebar for Firebase sync status.');
  }catch(e){setError(e.message);}finally{setBusy(false);}
 };
 const report=preview||saved;
 return <section className="panel trustyou-panel" aria-label="TrustYou hotel KPIs">
  <div className="panel-heading"><h2>TrustYou hotel KPIs</h2><a href="https://cxp.trustyou.com/" target="_blank" rel="noreferrer">Open TrustYou ↗</a></div>
  <p className="section-note">Official year-to-date figures from TrustYou CXP. This is an imported snapshot, not a live feed. GitHub review reports are separate.</p>
  {!loaded && <p role="status">Loading saved hotel KPIs…</p>}
  {readError && <p role="alert">Could not load saved TrustYou figures: {readError}</p>}
  {report?<><p><strong>{preview?'Preview: ':''}{report.from} to {report.through}</strong> · {report.source}</p>
   <div className="trustyou-table"><table><caption className="trustyou-caption">{preview?'Preview':'Saved snapshot'} · one row per hotel</caption>
   <thead><tr>{['Hotel','RPS /100','Reviews','Response rate','Booking.com /10','Tripadvisor /5'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
   <tbody>{(report.hotels||[]).map(h=><tr key={h.hotel}><th scope="row">{h.hotel}</th><td>{show(h.rps,2)}</td><td>{show(h.reviews,0)}</td><td>{typeof h.responseRate==='number'?show(h.responseRate,2)+'%':'—'}</td><td>{show(h.booking,2)}</td><td>{show(h.tripadvisor,2)}</td></tr>)}</tbody>
   </table></div>{preview&&!demo&&<><p className="section-note">Saving replaces the current KPI snapshot. Include all hotels you want displayed.</p>
   <button type="button" className="button primary" onClick={save} disabled={busy||!!readError||!loaded}>Save official snapshot</button></>}</>
   : loaded&&!readError&&<p>No official snapshot has been imported.</p>}
  <form onSubmit={check}>
   <h3>Import a YTD snapshot</h3>
   <p className="section-note">Copy values out of TrustYou Insights or Report Builder into the six columns below. Paste CSV or Excel cells, including the header. Leave unavailable source scores blank. Do not include guest comments or names.</p>
   <code>{TEMPLATE}</code>
   <label htmlFor="trustyou-through">Report end date (Dubai)</label>
   <input id="trustyou-through" type="date" value={through} max={dubaiToday()} onChange={e=>{setThrough(e.target.value);setPreview(null);}} required/>
   <label htmlFor="trustyou-input">TrustYou KPI table</label>
   <textarea id="trustyou-input" rows="5" value={input} onChange={e=>{setInput(e.target.value);setPreview(null);}} placeholder={TEMPLATE} maxLength={20000} required/>
   <button className="button secondary" type="submit" disabled={busy}>Preview import</button>
   {demo&&<p className="section-note">Demo: previews are not saved to Firebase.</p>}
   {error&&<p role="alert">{error}</p>}
   {status&&<p role="status">{status}</p>}
  </form>
 </section>;
}
