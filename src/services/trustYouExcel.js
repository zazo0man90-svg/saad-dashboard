import {strToU8,zipSync} from 'fflate';
import {HOTELS} from './trustYouHistory';

export const EXCEL_MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const xml=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const base=[['through','Through (Dubai)',18],['start','From (Dubai)',18],['hotel','Hotel',42],['period','Period',12],['source','Source',19]];
const widths={rps:13,reviews:13,responseRate:17,surveys:21,nps:13,npsResponses:19};
const hotelTabs=['Mercure Dubai Deira','Adagio Gold District','ibis Styles Dubai Deira'];
const letter=i=>String.fromCharCode(65+i);
function cell(v,ref,style=0){
 if(v==null)return '';
 const fmt=style?' s="'+style+'"':'';
 if(typeof v==='number'&&Number.isFinite(v))return '<c r="'+ref+'"'+fmt+'><v>'+v+'</v></c>';
 return '<c r="'+ref+'"'+fmt+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
}
function sheet(rows,columns){
 const fields=[...base,...columns.map(([key,label])=>[key,label,widths[key]||17])];
 const line=(i,values)=>'<row r="'+i+'">'+values.join('')+'</row>';
 const data=[line(1,fields.map(([,label],i)=>cell(label,letter(i)+'1',1)))];
 rows.forEach((row,j)=>data.push(line(j+2,fields.map(([key],i)=>{
  const v=row[key];
  const style=key==='responseRate'?3:key==='rps'||key==='nps'?2:0;
  return cell(key==='responseRate'&&typeof v==='number'?v/100:v,letter(i)+(j+2),style);
 }))));
 const columnsXml=fields.map(([, ,w],i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('');
 const range='A1:'+letter(fields.length-1)+(rows.length+1);
 return '<worksheet xmlns="'+NS+'"><dimension ref="'+range+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+columnsXml+'</cols><sheetData>'+data.join('')+'</sheetData><autoFilter ref="'+range+'"/></worksheet>';
}
const styles='<styleSheet xmlns="'+NS+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF124741"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="2" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
export function buildTrustYouExcel(rows,columns){
 if(!rows.length)throw Error('No matching TrustYou rows to export.');
 const sets=[['Selected data',rows]];
 const groups=HOTELS.map((hotel,i)=>[hotelTabs[i],rows.filter(row=>row.hotel===hotel)]).filter(([,matches])=>matches.length);
 if(groups.length>1)sets.push(...groups);
 return makeWorkbook(sets.map(([name,values])=>[name,sheet(values,columns)]));
}

function makeWorkbook(sets){
 const entries={};
 const put=(name,body)=>{entries[name]=strToU8(header+body);};
 const sheets=sets.map(([name,values],i)=>{
  const id=i+1;
  put('xl/worksheets/sheet'+id+'.xml',values);
  return {id,name};
 });
 const rels=(items)=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([id,type,target])=>'<Relationship Id="rId'+id+'" Type="'+REL+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
 const ct='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 put('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="'+ct+'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="'+ct+'styles+xml"/>'+sheets.map(({id})=>'<Override PartName="/xl/worksheets/sheet'+id+'.xml" ContentType="'+ct+'worksheet+xml"/>').join('')+'</Types>');
 put('_rels/.rels',rels([[1,'officeDocument','xl/workbook.xml']]));
 put('xl/_rels/workbook.xml.rels',rels([...sheets.map(({id})=>[id,'worksheet','worksheets/sheet'+id+'.xml']),[sheets.length+1,'styles','styles.xml']]));
 put('xl/workbook.xml','<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><sheets>'+sheets.map(({id,name})=>'<sheet name="'+xml(name)+'" sheetId="'+id+'" r:id="rId'+id+'"/>').join('')+'</sheets></workbook>');
 put('xl/styles.xml',styles);
 return zipSync(entries);
}

export function buildReputationExcel(report,sheets){
 const result=sheets.map(({name,rows,months})=>{
  const content=[
   [name+' | Reputation Report '+report.year],
   ['Through '+report.through+' (Dubai). Template = provided figures, not portal-verified. Blank = missing.'],
   ['Metric',...months],
   ...rows.map(({label,values})=>[label,...values])
  ];
  const data=content.map((values,i)=>'<row r="'+(i+1)+'">'+values.map((v,j)=>cell(v,letter(j)+(i+1),i===0||i===2?1:0)).join('')+'</row>').join('');
  const cols='<cols><col min="1" max="1" width="34" customWidth="1"/><col min="2" max="13" width="12" customWidth="1"/></cols>';
  const pane='<sheetViews><sheetView workbookViewId="0"><pane xSplit="1" ySplit="3" topLeftCell="B4" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>';
  return [name,'<worksheet xmlns="'+NS+'">'+pane+cols+'<sheetData>'+data+'</sheetData><mergeCells count="2"><mergeCell ref="A1:M1"/><mergeCell ref="A2:M2"/></mergeCells></worksheet>'];
 });
 return makeWorkbook(result);
}
