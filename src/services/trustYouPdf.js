// Dependency-free PDF export for the TrustYou History table.
// Takes the same filtered rows and columns as the Excel/CSV export, so all
// three downloads always show the same snapshot and selection.
import {HOTELS} from './trustYouHistory';

export const PDF_MIME='application/pdf';
const PAGE={w:842,h:595,m:36}; // A4 landscape, points
const ROW=17, HEAD=22, TOP=PAGE.m+58;
const BASE=[['hotel','Hotel',190,'l'],['period','Period',42,'l'],['source','Source',72,'l'],['start','From',62,'l']];
const WIDTH={rps:52,reviews:52,responseRate:78,surveys:92,nps:46,npsResponses:80};
const LABEL={rps:'RPS',reviews:'Reviews',responseRate:'Response rate',surveys:'Survey submitted',nps:'NPS',npsResponses:'NPS responses'};
const DECIMALS=new Set(['rps','nps','responseRate']);
const toLatin=s=>String(s).replace(/[^\x20-\x7e]/g,'-');
const esc=s=>toLatin(s).replace(/[\\()]/g,m=>'\\'+m);
const num=(x,id)=>x.toLocaleString('en-US',{minimumFractionDigits:DECIMALS.has(id)?2:0,maximumFractionDigits:2})+(id==='responseRate'?'%':'');

export function formatCell(row,id){
 if(id==='rps'&&row.reviews===0||id==='nps'&&row.npsResponses===0)return 'N/A';
 const v=row[id];
 return typeof v==='number'&&Number.isFinite(v)?num(v,id):'-';
}

function pageStream(items){
 return items.join('\n');
}
// Digits in Helvetica are 0.556 em wide, so numeric right-alignment needs no font table.
const textWidth=(s,size)=>[...toLatin(s)].reduce((a,c)=>a+(/[0-9]/.test(c)?0.556:c==='.'||c===','?0.278:c==='%'?0.889:c==='-'?0.333:c==='/'?0.278:0.58),0)*size;

export function buildTrustYouPdf(rows,columns,meta={}){
 if(!rows.length)throw Error('No matching TrustYou rows to export.');
 const metricCols=columns.map(([id])=>[id,LABEL[id]||id,WIDTH[id]||60,'r']);
 const cols=[...BASE,...metricCols];
 const used=cols.reduce((a,c)=>a+c[2],0);
 if(used>PAGE.w-2*PAGE.m)throw Error('Too many columns for one page width.');
 const through=[...new Set(rows.map(r=>r.through))];
 const order=(a,b)=>HOTELS.indexOf(a.hotel)-HOTELS.indexOf(b.hotel);
 const sorted=[...rows].sort((a,b)=>order(a,b));
 const perPage=Math.floor((PAGE.h-TOP-PAGE.m-HEAD)/ROW);
 const pages=[];
 for(let i=0;i<sorted.length;i+=perPage)pages.push(sorted.slice(i,i+perPage));
 const y=top=>PAGE.h-top; // PDF origin is bottom-left
 const streams=pages.map((chunk,pi)=>{
  const o=[];
  const text=(s,x,top,size=8,font='F1')=>o.push('BT /'+font+' '+size+' Tf '+x.toFixed(2)+' '+y(top).toFixed(2)+' Td ('+esc(s)+') Tj ET');
  text('TrustYou KPI report',PAGE.m,PAGE.m+14,16,'F2');
  text('Data through '+(through.length===1?through[0]:'several dates')+' (Dubai)'+(meta.filters?'  |  '+meta.filters:''),PAGE.m,PAGE.m+30,9);
  text('Source: official TrustYou CXP figures saved in SaaD Dashboard history. N/A = no reviews or NPS responses in that period.',PAGE.m,PAGE.m+42,8);
  // header band
  o.push('0.07 0.28 0.25 rg '+PAGE.m+' '+y(TOP+HEAD-4)+' '+used+' '+HEAD+' re f');
  o.push('1 1 1 rg');
  let x=PAGE.m;
  for(const [,label,w,al] of cols){
   text(label,al==='r'?x+w-4-textWidth(label,8):x+4,TOP+HEAD-10,8,'F2');x+=w;
  }
  o.push('0 0 0 rg');
  chunk.forEach((r,i)=>{
   const top=TOP+HEAD+i*ROW;
   if(i%2===1)o.push('0.94 0.96 0.95 rg '+PAGE.m+' '+y(top+ROW-4)+' '+used+' '+ROW+' re f 0 0 0 rg');
   let cx=PAGE.m;
   for(const [id,,w,al] of cols){
    const v=BASE.some(b=>b[0]===id)?String(r[id]??'-'):formatCell(r,id);
    text(v,al==='r'?cx+w-4-textWidth(v,8):cx+4,top+ROW-8,8);cx+=w;
   }
  });
  text('Page '+(pi+1)+' of '+pages.length,PAGE.w-PAGE.m-50,PAGE.h-18,8);
  return pageStream(o);
 });
 // assemble objects: 1 catalog, 2 pages, 3 F1, 4 F2, then page/content pairs
 const objs=[];
 const add=s=>{objs.push(s);return objs.length;};
 add('<< /Type /Catalog /Pages 2 0 R >>');
 add(''); // placeholder for pages
 add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
 add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
 const kids=[];
 streams.forEach(s=>{
  const c=add('<< /Length '+s.length+' >>\nstream\n'+s+'\nendstream');
  const p=add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+PAGE.w+' '+PAGE.h+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+c+' 0 R >>');
  kids.push(p+' 0 R');
 });
 objs[1]='<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>';
 let out='%PDF-1.4\n';const offs=[];
 objs.forEach((b,i)=>{offs.push(out.length);out+=(i+1)+' 0 obj\n'+b+'\nendobj\n';});
 const xref=out.length;
 out+='xref\n0 '+(objs.length+1)+'\n0000000000 65535 f \n'+offs.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('');
 out+='trailer\n<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
 const bytes=new Uint8Array(out.length);
 for(let i=0;i<out.length;i++)bytes[i]=out.charCodeAt(i)&255; // content is Latin-1 only
 return bytes;
}
