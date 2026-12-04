import {zipSync,strToU8} from 'fflate';
import {REPORT_NOTE} from './reputationTemplate.js';
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const draw='http://schemas.openxmlformats.org/drawingml/2006';
const types='application/vnd.openxmlformats-officedocument.spreadsheetml.';
const xml=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const letter=i=>String.fromCharCode(65+i);
const relationships=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([id,type,target])=>'<Relationship Id="rId'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
const cell=(ri,ci,v,style=0)=>{
 const s=' r="'+letter(ci)+ri+'" s="'+style+'"';
 if(v==null)return '<c'+s+'/>';
 if(typeof v==='number')return '<c'+s+'><v>'+v+'</v></c>';
 return '<c'+s+' t="inlineStr"><is><t>'+xml(v)+'</t></is></c>';
};
const styleDefs=[
 [0,0,0,0],[2,0,0,0],[0,2,1,0],[1,3,1,0],[0,2,1,0],[0,4,1,0],[0,5,1,0],
 [1,0,1,2],[0,0,1,0],[0,0,1,165],[1,0,1,165],[3,0,1,2],[3,0,1,165],[0,0,0,0]
];
const colors=['F5C7AB','D9E8F6','DADADA','111111'];
const stylesheet='<styleSheet xmlns="'+main+'"><numFmts count="1"><numFmt numFmtId="165" formatCode="0.0"/></numFmts><fonts count="4">'+[
 '<sz val="10"/>','<b/><sz val="10"/>','<sz val="18"/>','<sz val="10"/><color rgb="FF117124"/>'
].map(s=>'<font>'+s+'<name val="Arial"/></font>').join('')+'</fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+colors.map(c=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+c+'"/><bgColor indexed="64"/></patternFill></fill>').join('')+'</fills><borders count="2"><border/><border>'+['left','right','top','bottom'].map(k=>'<'+k+' style="thin"><color rgb="FF202020"/></'+k+'>').join('')+'</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+styleDefs.length+'">'+styleDefs.map(([f,l,b,n],i)=>'<xf xfId="0" fontId="'+f+'" fillId="'+l+'" borderId="'+b+'" numFmtId="'+n+'" applyAlignment="1" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"><alignment horizontal="'+([0,3,4,5,6,13].includes(i)?'left':'center')+'" vertical="center"/></xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

function sheet(data){
 const rows=[];
 const put=(n,items,h)=>rows.push('<row r="'+n+'"'+(h?' ht="'+h+'" customHeight="1"':'')+'>'+items.join('')+'</row>');
 put(1,[cell(1,0,'Online Reputation',1)],42);
 put(3,['',...data.header].map((v,i)=>cell(3,i,v,2)),24);
 const merged=['A1:R2'];
 data.rows.forEach(({kind,label,values,digits},i)=>{
  const n=i+4,group={group:3,peach:4,gray:5,separator:6}[kind];
  if(!values){
   put(n,Array.from({length:18},(_,j)=>cell(n,j,j?null:label,group)),kind==='separator'?6:14);
   if(kind!=='separator')merged.push('A'+n+':R'+n);
  }else{
   const left=kind==='ota'?4:8;
   put(n,[cell(n,0,label,left),...data.header.map((_,j)=>{
    const comparison=j===12||j>=14;
    const nfmt=digits===2?(comparison?11:7):digits===1?(comparison?12:kind==='ota'?10:9):8;
    return cell(n,j+1,values[j]??'–',nfmt);
   })],14);
  }
 });
 put(44,[cell(44,0,'Through '+data.through+' (Dubai). Dash = not available; 0 = verified zero. '+REPORT_NOTE,13)]);
 merged.push('A44:R44');
 put(46,[cell(46,0,'Survey response counts and reporting sources',3)]);
 put(47,['Metric',...data.header.slice(0,12)].map((v,i)=>cell(47,i,v,2)));
 put(48,['Reporting source',...data.sources].map((v,i)=>cell(48,i,v??'–',8)));
 data.counts.forEach(({label,values},i)=>put(i+49,[label,...values].map((v,j)=>cell(i+49,j,v??'–',8))));
 return '<worksheet xmlns="'+main+'" xmlns:r="'+rel+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="1" ySplit="3" topLeftCell="B4" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="1" width="26" customWidth="1"/><col min="2" max="13" width="10" customWidth="1"/><col min="14" max="18" width="22" customWidth="1"/><col min="19" max="19" width="3" customWidth="1"/></cols><sheetData>'+rows.join('')+'</sheetData><mergeCells count="'+merged.length+'">'+merged.map(m=>'<mergeCell ref="'+m+'"/>').join('')+'</mergeCells><pageMargins left="0.25" right="0.25" top="0.25" bottom="0.25" header="0.1" footer="0.1"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="1"/><drawing r:id="rId1"/></worksheet>';
}
function chart(chart){
 const font=(text)=>'<c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:t>'+xml(text)+'</a:t></a:r></a:p></c:rich></c:tx>';
 const pts=(arr,number=false)=>'<c:ptCount val="'+arr.length+'"/>'+arr.map((v,i)=>v==null?'':'<c:pt idx="'+i+'"><c:v>'+xml(v)+'</c:v></c:pt>').join('');
 const series=chart.series.map((s,i)=>'<c:ser><c:idx val="'+i+'"/><c:order val="'+i+'"/><c:tx><c:v>'+xml(s.name.replace(/^- /,''))+'</c:v></c:tx><c:spPr><a:solidFill><a:srgbClr val="'+s.color+'"/></a:solidFill></c:spPr><c:cat><c:strLit>'+pts(chart.labels)+'</c:strLit></c:cat><c:val><c:numLit><c:formatCode>General</c:formatCode>'+pts(s.values,true)+'</c:numLit></c:val></c:ser>').join('');
 return '<c:chartSpace xmlns:c="'+draw+'/chart" xmlns:a="'+draw+'/main"><c:chart><c:title>'+font(chart.name)+'<c:overlay val="0"/></c:title><c:plotArea><c:layout/><c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>'+series+'<c:dLbls><c:dLblPos val="outEnd"/><c:showVal val="1"/></c:dLbls><c:gapWidth val="80"/><c:overlap val="0"/><c:axId val="123"/><c:axId val="456"/></c:barChart><c:catAx><c:axId val="123"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:tickLblPos val="nextTo"/><c:crossAx val="456"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/></c:catAx><c:valAx><c:axId val="456"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines/><c:tickLblPos val="nextTo"/><c:crossAx val="123"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx></c:plotArea><c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart></c:chartSpace>';
}
const at=(tag,col,row)=>'<xdr:'+tag+'><xdr:col>'+col+'</xdr:col><xdr:colOff>38100</xdr:colOff><xdr:row>'+row+'</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:'+tag+'>';
function drawing(data,i){
 let blocks='';
 const frame=(j,x1,y1,x2,y2)=>'<xdr:twoCellAnchor>'+at('from',x1,y1)+at('to',x2,y2)+'<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="'+(j+2)+'" name="Chart '+(j+1)+'"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="'+draw+'/chart"><c:chart xmlns:c="'+draw+'/chart" r:id="rId'+(j+1)+'"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
 [[0,24,8,42],[8,24,16,42],[19,0,27,14],[19,14,27,28],[19,28,27,42]].forEach((pos,j)=>{blocks+=frame(j,...pos);});
 if(data.logo?.length){
  const [w,h]=data.subheading==='ibis Styles'?[54,52]:data.subheading==='Mercure'?[100,54]:[96,51];
  blocks+='<xdr:oneCellAnchor>'+at('from',0,0)+'<xdr:ext cx="'+(w*9525)+'" cy="'+(h*9525)+'"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="9" name="'+xml(data.name)+'"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="rId6"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>';
 }
 return '<xdr:wsDr xmlns:xdr="'+draw+'/spreadsheetDrawing" xmlns:a="'+draw+'/main" xmlns:r="'+rel+'">'+blocks+'</xdr:wsDr>';
}
export function buildBrandedReputationExcel(sheets){
 if(!sheets.length)throw Error('No reports to export.');
 const entries={},put=(file,body)=>entries[file]=strToU8(header+body);
 const overrides=[['/xl/workbook.xml',types+'sheet.main+xml'],['/xl/styles.xml',types+'styles+xml']];
 sheets.forEach((data,n)=>{
  const i=n+1;
  put('xl/worksheets/sheet'+i+'.xml',sheet(data));
  put('xl/worksheets/_rels/sheet'+i+'.xml.rels',relationships([[1,'drawing','../drawings/drawing'+i+'.xml']]));
  put('xl/drawings/drawing'+i+'.xml',drawing(data,i));
  overrides.push(['/xl/worksheets/sheet'+i+'.xml',types+'worksheet+xml'],['/xl/drawings/drawing'+i+'.xml','application/vnd.openxmlformats-officedocument.drawing+xml']);
  const links=data.charts.map((c,j)=>{
   const id=i+'_'+(j+1);
   put('xl/charts/chart'+id+'.xml',chart(c));
   overrides.push(['/xl/charts/chart'+id+'.xml','application/vnd.openxmlformats-officedocument.drawingml.chart+xml']);
   return [j+1,'chart','../charts/chart'+id+'.xml'];
  });
  if(data.logo?.length){entries['xl/media/logo'+i+'.png']=data.logo;links.push([6,'image','../media/logo'+i+'.png']);}
  put('xl/drawings/_rels/drawing'+i+'.xml.rels',relationships(links));
 });
 put('xl/workbook.xml','<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>');
 put('xl/_rels/workbook.xml.rels',relationships([...sheets.map((_,i)=>[i+1,'worksheet','worksheets/sheet'+(i+1)+'.xml']),[sheets.length+1,'styles','styles.xml']]));
 put('_rels/.rels',relationships([[1,'officeDocument','xl/workbook.xml']]));
 put('xl/styles.xml',stylesheet);
 put('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'+overrides.map(([name,type])=>'<Override PartName="'+name+'" ContentType="'+type+'"/>').join('')+'</Types>');
 return zipSync(entries);
}
