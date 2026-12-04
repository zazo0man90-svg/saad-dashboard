import {useEffect,useState} from 'react';
import {dbUtils} from '../services/database';
import {HOTELS_BY_ID,normalizeReputationReport,monthHeaders,reportMatrix} from '../services/reputationReport';
import {buildReputationExcel,EXCEL_MIME} from '../services/trustYouExcel';

const ids=['adagio','mercure','ibis'];
const sheetNames={adagio:'Adagio Gold District',mercure:'Mercure Dubai Deira',ibis:'ibis Styles Dubai Deira'};
export default function ReputationReport({uid,demo}){
 const [reports,setReports]=useState({}),[hotel,setHotel]=useState(ids[0]),[year,setYear]=useState(''),[refresh,setRefresh]=useState(0);
 const [loading,setLoading]=useState(!demo),[error,setError]=useState('');
 useEffect(()=>{
  if(demo)return;
  let active=true;
  dbUtils.getReputationReports(uid).then(result=>{
   if(!active)return;
   if(!result.success)throw Error(result.error);
   const years=Object.entries(result.data||{}).filter(([key])=>/^20[0-9]{2}$/.test(key));
   const next=Object.fromEntries(years.map(([key,report])=>[key,normalizeReputationReport(report,key)]));
   setReports(next);
   setYear(value=>next[value]?value:Object.keys(next).sort().at(-1)||'');
  }).catch(e=>{if(active)setError(e.message||'Could not load the report.');}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[uid,demo,refresh]);
 const report=reports[year];
 function download(){
  const months=monthHeaders(report);
  const data=buildReputationExcel(report,ids.map(id=>({name:sheetNames[id],rows:reportMatrix(report,id),months})));
  const url=URL.createObjectURL(new Blob([data],{type:EXCEL_MIME}));
  const a=document.createElement('a');a.href=url;a.download='Reputation-Report-'+year+'.xlsx';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <section className="panel reputation-report">
  <div className="panel-heading"><div><span className="eyebrow">TRUSTYOU · MONTHLY</span><h1>Reputation Report</h1></div>
   {!demo&&<button type="button" className="button secondary" disabled={loading} onClick={()=>{setLoading(true);setError('');setRefresh(n=>n+1);}}>Reload saved report</button>}
  </div>
  {demo?<p className="section-note">Sign in to see your private hotel figures.</p>:<>
   {loading&&<p role="status">Loading saved report…</p>}
   {error&&<p className="error-message" role="alert">{error}</p>}
   {!loading&&!error&&!report&&<p className="section-note">No reputation report has been saved yet.</p>}
   {report&&<>
    <div className="reputation-controls">
     <label>Hotel <select value={hotel} onChange={e=>setHotel(e.target.value)}>{ids.map(id=><option key={id} value={id}>{HOTELS_BY_ID[id]}</option>)}</select></label>
     <label>Year <select value={year} onChange={e=>setYear(e.target.value)}>{Object.keys(reports).sort().reverse().map(y=><option key={y}>{y}</option>)}</select></label>
     <button type="button" className="button primary" onClick={download}>Download all 3 hotels (.xlsx)</button>
    </div>
    <p className="section-note">Through <strong>{report.through}</strong> (Dubai). TrustYou: portal-checked. Template: carried forward as supplied. A dash means not available; 0 is a verified zero. Portal scores for Booking.com, Tripadvisor, and Google use reviews published in that month, not the current listing rating.</p>
    <div className="reputation-scroll" role="region" aria-label="Monthly figures" tabIndex={0}>
     <table className="reputation-table"><caption>{HOTELS_BY_ID[hotel]} · {year}</caption><thead><tr><th scope="col">Metric</th>{monthHeaders(report).map(m=><th scope="col" key={m}>{m}</th>)}</tr></thead>
      <tbody>{reportMatrix(report,hotel).map(({label,values,score,digits})=><tr key={label}><th scope="row">{label}</th>{values.map((v,i)=><td key={i}>{v==null?'–':score&&typeof v==='number'?v.toFixed(digits):v}</td>)}</tr>)}</tbody>
     </table>
    </div>
   </>}
  </>}
 </section>;
}
