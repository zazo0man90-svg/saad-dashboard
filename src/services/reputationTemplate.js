import {METRICS,monthHeaders,reportMatrix} from './reputationReport.js';

export const REPORT_HOTELS={
 adagio:{name:'Adagio',short:'Adagio',sheet:'Adagio Gold District'},
 mercure:{name:'Mercure',short:'Mercure DD',sheet:'Mercure Dubai Deira'},
 ibis:{name:'ibis Styles',short:'ibis DD',sheet:'ibis Styles Dubai Deira'}
};
const basic=[['accommodation','Accomodation'],['breakfast','Breakfast'],['cleanliness','Cleanliness'],['checkin','Check in'],['checkout','Check out']];
const sources=[['trip','TripAdvisor','Overall Rating'],['booking','Booking.com','Overall Score'],['google','Google','Overall Score']];
const months=12;

export function normalizeComparisons(raw){
 const clean={};
 for(const hotel of Object.keys(REPORT_HOTELS)){
  const data=raw?.[hotel];if(!data)continue;
  const out={};clean[hotel]=out;
  for(const [metric,,max] of METRICS){
   const row=data[metric];if(!row)continue;
   const valid=x=>Number.isFinite(x)&&x>=0&&x<=max?x:null;
   const month=row.priorMonths??{};
   out[metric]={target:valid(row.target),prior:valid(row.prior),achieved:valid(row.achieved),priorMonths:Array.from({length:months},(_,i)=>valid(month[String(i+1).padStart(2,'0')]))};
  }
 }
 return clean;
}
const diff=(a,b)=>a!=null&&b!=null?Math.round((a-b)*100)/100:null;

export function templateFor(report,id,comparisons={}){
 const year=report.year;
 const statistics=reportMatrix(report,id);
 const metrics=Object.fromEntries(METRICS.map(([key],i)=>[key,{score:statistics[i*2+1].values,count:statistics[i*2+2].values,...comparisons[key]}]));
 const metricsHead=['Achieved '+year,'Target '+year,'Variance '+year,'Achieved '+(year-1),'Variance '+(year-1)+' vs '+year];
 const header=[...monthHeaders(report).map(x=>x.toUpperCase()),...metricsHead];
 const group=(id,label,kind='group')=>({id,label,kind});
 const score=(key,label,kind='score',digits=1)=>{
  const m=metrics[key];
  return {id:key,label,kind,digits,values:[...m.score,m.achieved,m.target,diff(m.target,m.achieved),m.prior,diff(m.achieved,m.prior)]};
 };
 const count=(key,label,kind='count')=>({id:key+'-count',label,kind,digits:0,values:metrics[key].count});
 const rows=[
  group('trustyou','TrustYou RPS'),
  group('overall','Overall Rating '+year,'peach'),
  score('rps','Score','score',2),count('rps','No. of Reviews'),
  group('basic','Basic Categories '+year,'gray'),
  ...basic.map(([key,label])=>score(key,label,'basic')),
  ...sources.flatMap(([key,label,rank])=>[group(key+'-separator','','separator'),group(key+'-heading',label),score(key,rank+' '+year,'ota'),count(key,'No. of Reviews')])
 ];
 let make=(key,label)=>({
  name:REPORT_HOTELS[id].short+' '+label+' '+(year-1)+' Vs. '+year,
  labels:[...monthHeaders(report),'Achieved','Target'],
  series:[
   {name:label+' '+(year-1),color:'176887',values:[...(metrics[key].priorMonths||Array(months).fill(null)),metrics[key].prior??null,null]},
   {name:label+' '+year,color:'E96E31',values:[...metrics[key].score,metrics[key].achieved??null,metrics[key].target??null]}
  ]
 });
 const categories={
  name:REPORT_HOTELS[id].short+' Sentiment Comparison '+(year-1)+' Vs. '+year,
  labels:basic.map(x=>x[1]),
  series:[
   {name:'Achieved '+(year-1),color:'E96E31',values:basic.map(([key])=>metrics[key].prior??null)},
   {name:'Achieved '+year,color:'236B2A',values:basic.map(([key])=>metrics[key].achieved??null)}
  ]
 };
 return {
  name:REPORT_HOTELS[id].sheet,subheading:REPORT_HOTELS[id].name,header,rows,charts:[make('rps','TrustYou RPS'),categories,make('booking','Booking.com'),make('trip','Tripadvisor'),make('google','- Google')],
  sources:statistics[0].values,counts:basic.map(([key,label])=>count(key,label)),year,through:report.through
 };
}
export const REPORT_NOTE='Monthly figures come from your templates or TrustYou as labeled in the reporting sources. Booking.com, Tripadvisor and Google use monthly review averages for TrustYou-checked months. Comparison targets and 2025 data are from the supplied examples. GSS Achieved comes from the example snapshot; official report scores are not recalculated from it.';
