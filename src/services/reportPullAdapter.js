import {HOTELS,SOURCES} from './trustYouHistory';
// Mock pull adapter. It never contacts TrustYou or Firebase and returns invented
// figures so the picker can be built and tested. A real adapter must expose the
// same members, be backed by an authorized route (approved TrustYou API key or
// scheduled export), and return rows in this same shape.
const METRICS={
 'kpi-overview':{sources:['All sources'],keys:['rps','reviews']},
 'kpi-sources':{sources:SOURCES.slice(1),keys:['rps','reviews']},
 'survey-submitted':{sources:['All sources'],keys:['surveys']},
 'nps-summary':{sources:['All sources'],keys:['nps','npsResponses']},
 'response-rate':{sources:['All sources'],keys:['responseRate']},
 'review-list':{sources:['All sources'],keys:['reviews']},
};
const value=(key,h,i,p)=>({rps:80.5+h*1.5+i+p,reviews:20+h*7+i*3+p*40,surveys:6+h+p*30,nps:40-h*5+p,npsResponses:9+h*2+p*20,responseRate:30+h*4+p*5})[key];
export const mockAdapter={
 connected:false,
 label:'Sample data only',
 async listEntitled(){return Object.keys(METRICS);},
 async pull(def,{periods,range,through='2026-02-10'},{fail=[]}={}){
  if(fail.includes(def.id))throw Error('Sample failure: report did not load.');
  const spec=METRICS[def.id];
  const spans=range?[{period:'Custom',start:range.from,through:range.to,p:0}]:periods.map((period,p)=>({period,start:period==='MTD'?through.slice(0,8)+'01':through.slice(0,5)+'01-01',through,p}));
  const rows=[];
  HOTELS.forEach((hotel,h)=>spans.forEach(sp=>spec.sources.forEach((source,i)=>{
   const row={report:def.id,through:sp.through,start:sp.start,hotel,period:sp.period,source};
   spec.keys.forEach(k=>{row[k]=value(k,h,i,sp.p);});
   rows.push(row);
  })));
  return {id:def.id,keys:spec.keys,rows};
 }
};
