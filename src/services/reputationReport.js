import {HOTELS} from './trustYouHistory.js';

export const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const HOTELS_BY_ID={mercure:HOTELS[0],adagio:HOTELS[1],ibis:HOTELS[2]};
export const METRICS=[
 ['rps','TrustYou RPS',100],['accommodation','Accommodation',100],['breakfast','Breakfast selection',100],['cleanliness','Cleanliness',100],
 ['checkin','Check-in',100],['checkout','Check-out',100],['trip','Tripadvisor',5],['booking','Booking.com',10],['google','Google',5]
];
const record=v=>v && typeof v==='object' && !Array.isArray(v);
const inRange=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max;
export function normalizeReputationReport(raw,year){
 if(!record(raw)||raw.year!==Number(year)||!/^(20[0-9]{2})$/.test(String(year))||typeof raw.through!=='string'||!new RegExp('^'+year+'-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$').test(raw.through)||!record(raw.hotels))throw Error('Invalid year or reporting date.');
 let latestMonth=Number(raw.through.slice(5,7));
 if(Number(raw.through.slice(8))>new Date(Date.UTC(Number(year),latestMonth,0)).getUTCDate())throw Error('Invalid reporting date.');
 const hotels={};
 for(const id of Object.keys(HOTELS_BY_ID)){
  if(!record(raw.hotels[id])) throw Error('The report must include all three hotels.');
  const input=raw.hotels[id];
  hotels[id]={};
  for(const [month,data] of Object.entries(input)){
   if(!/^(0[1-9]|1[0-2])$/.test(month)||Number(month)>latestMonth||!record(data)||!['template','portal'].includes(data.source))throw Error('Invalid month or data source.');
   let clean={source:data.source};
   for(const [key,,max] of METRICS){
    const value=data[key];
    if(value==null)continue;
    if(!record(value)||!(value.score==null||inRange(value.score,max))||!(value.count==null||(Number.isSafeInteger(value.count)&&value.count>=0)))throw Error('Invalid '+key+' value for '+id+' in '+month+'.');
    clean[key]={};
    if(value.score!=null) clean[key].score=value.score;
    if(value.count!=null) clean[key].count=value.count;
   }
   hotels[id][month]=clean;
  }
 }
 return {year:Number(year),through:raw.through,hotels};
}

export function reportMatrix(report,id){
 const months=report.hotels[id];
 return [
  {label:'Reporting source',values:MONTHS.map((_,i)=>{const s=months[String(i+1).padStart(2,'0')]?.source;return s==='portal'?'TrustYou':s==='template'?'Template':null;})},
  ...METRICS.flatMap(([key,label,max])=>[
   {label:label+' /'+max,score:true,digits:max===100?2:1,values:MONTHS.map((_,i)=>months[String(i+1).padStart(2,'0')]?.[key]?.score??null)},
   {label:max===100&&key!=='rps'?label+' responses':label+' reviews',values:MONTHS.map((_,i)=>months[String(i+1).padStart(2,'0')]?.[key]?.count??null)}
  ])
 ];
}

export function monthHeaders(report){
 let month=Number(report.through.slice(5,7));
 let day=Number(report.through.slice(8));
 let last=new Date(Date.UTC(report.year,month,0)).getUTCDate();
 return MONTHS.map((label,i)=>i+1===month&&day<last?label+' MTD':label);
}
