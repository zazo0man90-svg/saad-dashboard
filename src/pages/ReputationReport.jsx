import {useEffect,useState} from 'react';
import {dbUtils} from '../services/database';
import {HOTELS_BY_ID,normalizeReputationReport} from '../services/reputationReport';
import {normalizeComparisons,REPORT_HOTELS,REPORT_NOTE,templateFor} from '../services/reputationTemplate';
import {buildBrandedReputationExcel} from '../services/reputationWorkbook';
import {EXCEL_MIME} from '../services/trustYouExcel';
import adagioLogo from '../assets/reputation/adagio.png';
import mercureLogo from '../assets/reputation/mercure.png';
import ibisLogo from '../assets/reputation/ibis.png';

const ids=['adagio','mercure','ibis'];
const logos={adagio:adagioLogo,mercure:mercureLogo,ibis:ibisLogo};
const fmt=(value,digits)=>value==null?'–':typeof value==='number'?value.toFixed(digits??0):value;

function Chart({chart}){
 const width=500,height=194,left=36,top=14,right=12,bottom=37;
 const points=chart.series.flatMap(s=>s.values).filter(Number.isFinite);
 const max=Math.max(...points,1),min=Math.min(...points,Infinity), spread=max-min;
 const step=max<=5?0.5:max<=10?1:spread<15?5:10;
 const low=points.length?Math.max(0,Math.floor((min-step*.5)/step)*step):0;
 const high=Math.max(low+step*2,Math.ceil((max+step*.5)/step)*step);
 const chartH=height-top-bottom, chartW=width-left-right;
 const sy=v=>top+(high-v)/(high-low)*chartH;
 const band=chartW/chart.labels.length,size=Math.min(18,band*.29);
 const tick=(high-low)/4;
 return <figure className="reputation-chart">
  <figcaption>{chart.name}</figcaption>
  {points.length?<svg viewBox={'0 0 '+width+' '+height} role="img" aria-label={chart.name}>
    {Array.from({length:5},(_,i)=>low+i*tick).map(v=><g key={v}>
     <line x1={left} x2={width-right} y1={sy(v)} y2={sy(v)} stroke="#ddd"/>
     <text x={left-5} y={sy(v)+4} textAnchor="end">{Number(v.toFixed(2))}</text>
    </g>)}
    {chart.labels.map((label,i)=>{
     const x=left+(i+.5)*band;
     return <g key={label}>
      {chart.series.map((s,j)=>Number.isFinite(s.values[i])&&<rect key={s.name} x={x+(j-1)*size} y={sy(s.values[i])} width={size-1} height={Math.max(0,sy(low)-sy(s.values[i]))} fill={'#'+s.color}><title>{label}: {s.name} {s.values[i]}</title></rect>)}
      <text x={x} y={height-bottom+13} textAnchor="end" transform={'rotate(-28 '+x+' '+(height-bottom+13)+')'}>{label}</text>
     </g>;
    })}
   </svg>:<p>No figures available for this chart.</p>}
   <div className="reputation-key">{chart.series.map(s=><span key={s.name}><i style={{background:'#'+s.color}}/>{s.name.replace(/^- /,'')}</span>)}</div>
 </figure>;
}
function HotelReport({layout,hotel}){
 const {header,rows,charts,counts,sources}=layout;
 return <>
  <article className="reputation-paper" aria-label={HOTELS_BY_ID[hotel]+' Online Reputation'}>
   <div className="reputation-masthead"><img alt={HOTELS_BY_ID[hotel]} src={logos[hotel]}/><h2>Online Reputation</h2></div>
   <div className="reputation-spread">
    <div className="reputation-main">
     <div className="reputation-scroll" role="region" aria-label="Monthly figures" tabIndex={0}>
      <table className="hotel-template" aria-label={HOTELS_BY_ID[hotel]+' monthly report'}>
       <thead><tr><th scope="col"><span className="sr-only">Metric</span></th>{header.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
       <tbody>{rows.map(({id,label,kind,values,digits})=>
        <tr key={id} className={'rr-'+kind}>
         {values?<><th scope="row">{label}</th>{header.map((h,i)=><td key={h} className={i>=12?'rr-comparison':''}>{fmt(values[i],i>=12&&digits===1?2:digits)}</td>)}</>:
          <th colSpan={header.length+1} scope="rowgroup">{label}</th>}
        </tr>
       )}</tbody>
      </table>
     </div>
     <div className="reputation-lower">{charts.slice(0,2).map(chart=><Chart key={chart.name} chart={chart}/>)}</div>
    </div>
    <div className="reputation-ota">{charts.slice(2).map(chart=><Chart key={chart.name} chart={chart}/>)}</div>
   </div>
  </article>
  <details className="reputation-foot">
   <summary>Survey response counts and reporting sources</summary>
   <div className="reputation-scroll" role="region" tabIndex={0} aria-label="Survey response counts">
    <table className="hotel-template rr-counts"><thead><tr><th scope="col">Metric</th>{header.slice(0,12).map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
    <tbody><tr><th scope="row">Reporting source</th>{sources.map((s,i)=><td key={i}>{s??'–'}</td>)}</tr>{counts.map(({id,label,values})=><tr key={id}><th scope="row">{label}</th>{values.map((v,i)=><td key={i}>{fmt(v,0)}</td>)}</tr>)}</tbody></table>
   </div>
  </details>
 </>;
}

export default function ReputationReport({uid,demo}){
 const [reports,setReports]=useState({}),[comparisons,setComparisons]=useState({}),[hotel,setHotel]=useState(ids[0]),[year,setYear]=useState(''),[refresh,setRefresh]=useState(0);
 const [loading,setLoading]=useState(!demo),[error,setError]=useState(''),[downloading,setDownloading]=useState(false);
 useEffect(()=>{
  if(demo)return;
  let active=true;
  const comparison=dbUtils.getReputationComparisons(uid).then(r=>r.success?r.data||{}:{}).catch(()=>({}));
  Promise.all([dbUtils.getReputationReports(uid),comparison]).then(([result,extras])=>{
   if(!active)return;
   if(!result.success)throw Error(result.error);
   const years=Object.entries(result.data||{}).filter(([key])=>/^20[0-9]{2}$/.test(key));
   const next=Object.fromEntries(years.map(([key,report])=>[key,normalizeReputationReport(report,key)]));
   setReports(next);setComparisons(Object.fromEntries(Object.entries(extras).map(([year,value])=>[year,normalizeComparisons(value)])));
   setYear(value=>next[value]?value:Object.keys(next).sort().at(-1)||'');
  }).catch(e=>{if(active)setError(e.message||'Could not load the report.');}).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[uid,demo,refresh]);
 const report=reports[year];
 const forHotel=id=>templateFor(report,id,comparisons[year]?.[id]);
 async function download(all){
  setDownloading(true);setError('');
  try{
   const sheets=await Promise.all((all?ids:[hotel]).map(async id=>{
    const bytes=await fetch(logos[id]).then(async res=>res.ok?new Uint8Array(await res.arrayBuffer()):null).catch(()=>null);
    return {...forHotel(id),logo:bytes};
   }));
   const data=buildBrandedReputationExcel(sheets);
   const url=URL.createObjectURL(new Blob([data],{type:EXCEL_MIME}));
   const a=document.createElement('a');a.href=url;a.download=(all?'Reputation-Report':REPORT_HOTELS[hotel].short.replaceAll(' ','-')+'-Reputation-Report')+'-'+year+'.xlsx';a.click();
   setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setError(e.message||'Could not download the workbook.');}finally{setDownloading(false);}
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
     <div className="reputation-switch" role="group" aria-label="Choose a hotel">{ids.map(id=><button type="button" key={id} aria-pressed={hotel===id} className={'button '+(hotel===id?'primary':'secondary')} onClick={()=>setHotel(id)}>{REPORT_HOTELS[id].name}</button>)}</div>
     <label>Year <select value={year} onChange={e=>setYear(e.target.value)}>{Object.keys(reports).sort().reverse().map(y=><option key={y}>{y}</option>)}</select></label>
     <button type="button" className="button secondary" disabled={downloading} onClick={()=>download(false)}>Download {REPORT_HOTELS[hotel].name} (.xlsx)</button>
     <button type="button" className="button secondary" disabled={downloading} onClick={()=>download(true)}>Download all 3 hotels (.xlsx)</button>
    </div>
    <p className="section-note">Through <strong>{report.through}</strong> (Dubai). A dash means not available; 0 is a verified zero. {REPORT_NOTE}</p>
    <HotelReport layout={forHotel(hotel)} hotel={hotel}/>
   </>}
  </>}
 </section>;
}
