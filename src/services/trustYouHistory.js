export const HOTELS=['Mercure Dubai Deira','Aparthotel Adagio Dubai Gold District','ibis Styles Dubai Deira'];
export const PERIODS=['MTD','YTD'];
export const SOURCES=['All sources','Booking.com','Tripadvisor','Google'];
export const COLUMNS=['Data mode','Through (Dubai)','Start (Dubai)','Hotel','Period','Review source','RPS / 100','Review count','Surveys submitted','Recommendation NPS','NPS responses'];
export const EXTRA='Response rate %';
const MODE='Official TrustYou CXP Analytics';
const METRICS=['rps','reviews','surveys','nps','npsResponses','responseRate'];
const cleanDate=s=>/^20\d{2}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export const dubaiDate=()=>{const o=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Dubai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return [o.year,o.month,o.day].join('-');};
function readCSV(raw){
 if(typeof raw!=='string'||raw.length>100000)throw Error('Choose an official KPI CSV smaller than 100 KB.');
 const lines=[];let row=[],val='',quoted=false,closed=false;
 const cell=()=>{row.push(val.trim());val='';closed=false;};
 const line=()=>{cell();if(row.some(Boolean))lines.push(row);row=[];};
 const input=raw.replace(/^\uFEFF/,'');
 for(let i=0;i<input.length;i++){
  const c=input[i];
  if(quoted){if(c==='"'&&input[i+1]==='"'){val+='"';i++;}else if(c==='"'){quoted=false;closed=true;}else val+=c;}
  else if(c===',')cell();
  else if(c==='\n'||c==='\r'){if(c==='\r'&&input[i+1]==='\n')i++;line();}
  else if(c==='"'&&!val&&!closed)quoted=true;
  else if(closed||c==='"')throw Error('Malformed CSV field.');
  else val+=c;
 }
 if(quoted)throw Error('CSV has an unclosed quote.');
 line();return lines;
}
function qty(s,label,max,min=0,int=false){
 if(s==='')return null;
 if(!(int?/^\d+$/:/^-?\d+(?:\.\d+)?$/).test(s))throw Error('Invalid '+label+'.');
 const n=Number(s);
 if(!Number.isFinite(n)||n<min||n>max||(int&&!Number.isSafeInteger(n)))throw Error('Invalid '+label+'.');
 return n;
}
const listOrder=(field,order)=>(a,b)=>order.indexOf(a[field])-order.indexOf(b[field]);
export function parseHistoryCSV(raw,today=dubaiDate()){
 const [header,...lines]=readCSV(raw);
 if(!header||!(header.length===11||header.length===12&&header[11]===EXTRA)||!COLUMNS.every((h,i)=>header[i]===h))throw Error('Use the official GitHub KPI CSV or a full historical snapshot export.');
 if(lines.length!==24)throw Error('The archive requires all 24 hotel, period and source rows.');
 const seen=new Set(),through=lines[0][1];
 if(!cleanDate(through)||through>today)throw Error('Invalid report-through date (Dubai).');
 const rows=lines.map((v)=>{
  if(v.length!==header.length)throw Error('One or more rows have an unexpected column count.');
  const [mode,d,start,hotel,period,source,...values]=v;
  if(mode!==MODE)throw Error('Only official TrustYou CXP Analytics figures can enter history. Synthetic data is rejected.');
  const expected=period==='YTD'?d.slice(0,4)+'-01-01':d.slice(0,7)+'-01';
  if(d!==through||start!==expected||!HOTELS.includes(hotel)||!PERIODS.includes(period)||!SOURCES.includes(source))throw Error('Check each row for the correct hotel, period, source and dates.');
  const key=[hotel,period,source].join('|');
  if(seen.has(key))throw Error('Duplicate hotel, period and source.');seen.add(key);
  const [rps,reviews,surveys,nps,npsResponses,responseRate]=[qty(values[0],'RPS',100),qty(values[1],'review count',1e9,0,true),qty(values[2],'survey submissions',1e9,0,true),qty(values[3],'NPS',100,-100),qty(values[4],'NPS responses',1e9,0,true),qty(values[5]??'','response rate',100)];
  if(reviews==null||(reviews===0)!==(rps==null))throw Error('RPS is blank only for a verified zero review count.');
  if(source==='All sources'){
   if(surveys==null||npsResponses==null||(npsResponses===0)!==(nps==null))throw Error('Overall rows must include submitted surveys and NPS response counts; NPS is blank only if responses are zero.');
  }else if([surveys,nps,npsResponses].some(n=>n!=null))throw Error('Survey metrics belong on All sources rows only.');
  return {through:d,start,hotel,period,source,rps,reviews,surveys,nps,npsResponses,responseRate};
 });
 for(const h of HOTELS){
  const mm=rows.filter(r=>r.hotel===h&&r.period==='MTD'),yy=rows.filter(r=>r.hotel===h&&r.period==='YTD');
  for(const group of [mm,yy])if(group.filter(r=>r.source!=='All sources').reduce((sum,r)=>sum+r.reviews,0)>group.find(r=>r.source==='All sources').reviews)throw Error('Selected source reviews exceed overall reviews.');
  for(const m of mm){const y=yy.find(r=>r.source===m.source);if(['reviews','surveys','npsResponses'].some(k=>m[k]!=null&&y[k]!=null&&m[k]>y[k]))throw Error('An MTD count exceeds YTD. Check the source filters.');}
 }
 rows.sort((a,b)=>listOrder('hotel',HOTELS)(a,b)||listOrder('period',PERIODS)(a,b)||listOrder('source',SOURCES)(a,b));
 return {version:1,through,rows};
}
export function normalizeSaved(raw){
 if(!raw||typeof raw!=='object')return [];
 return Object.entries(raw).filter(([id,s])=>/^[a-zA-Z0-9-]{1,80}$/.test(id)&&s?.version===1&&cleanDate(s.through)&&Array.isArray(s.rows)&&s.rows.length===24&&s.rows.every(r=>r&&HOTELS.includes(r.hotel)&&PERIODS.includes(r.period)&&SOURCES.includes(r.source)&&r.through===s.through&&cleanDate(r.start)&&METRICS.every(k=>r[k]==null||(typeof r[k]==='number'&&Number.isFinite(r[k]))))).map(([id,s])=>({...s,id})).sort((a,b)=>b.through.localeCompare(a.through)||String(b.importedAt??'').localeCompare(String(a.importedAt??'')));
}
export function composeCSV(rows){
 const encode=r=>r.map(x=>'"'+String(x??'').replaceAll('"','""')+'"').join(',');
 return '\uFEFF'+[[...COLUMNS,EXTRA],...rows.map(r=>[MODE,r.through,r.start,r.hotel,r.period,r.source,...METRICS.map(k=>r[k])])].map(encode).join('\r\n');
}
