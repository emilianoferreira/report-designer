const root='/workspace/report-designer', load=id=>require(root+'/node_modules/'+id);
const fs=require('fs');
(async()=>{
const bundle=await load('esbuild').build({bundle:true,write:false,platform:'browser',tsconfig:root+'/tsconfig.json',stdin:{resolveDir:root+'/src/app/features/template-designer',loader:'ts',contents:`
import '@angular/compiler';
import {createReportStartingPoint as base} from './data/blank-report';
import {sampleETicket80 as ticket} from './data/sample-e-ticket-80';
import {sampleEFacturaA4 as invoice} from './data/sample-e-factura-a4';
import {sampleFiscalInvoice as generic} from './data/sample-fiscal-invoice';
import {HtmlRendererService} from './services/html-renderer.service';
import {PAPER_PRESETS} from './utils/coordinate-utils';
import {buildValidationContext} from './utils/fiscal-context';
import {prepareBrowserPrint} from './utils/prepare-browser-print';
import {decideBrowserPrint} from './utils/print-validation-policy';
window.run=async({code=111,paper='a4',op='normal',num=1,blank=false})=>{
let t=structuredClone(base(blank?'a4':paper==='ticket-80'?'dgi-ticket-80':'dgi-a4'));
let roll=paper.startsWith('ticket');if(blank){let p=PAPER_PRESETS.find(p=>p.type===paper);Object.assign(t.page,{paperType:paper,width:p.width,height:p.height,dynamicHeight:p.dynamicHeight,margins:p.defaultMargins});t.compliance={schemaVersion:'1.0',jurisdiction:'UY',output:'browser',cfeType:code,medium:roll?'roll':'sheet'}}
let d=blank?generic(t.compliance,false):roll?ticket(num):invoice(op==='carga'?1:num);
let el=t.sections.header.elements[0], f=t.sections.footer;
if(op==='sin-leyenda')f.elements=f.elements.filter(e=>!(e.type==='text' && e.content==='Código de seguridad'));
if(op==='sin-emisor')t.sections.header.elements.shift();
if(op==='duplicado'){let e=structuredClone(el);e.id+='-copia';t.sections.header.elements.push(e)}
if(op==='fuente')el.style.font.size=1;
if(op==='sin-qr')f.elements=f.elements.filter(e=>e.type!=='qrCode');
if(op==='texto-largo')d.fiscal.issuerName='EMPRESA '.repeat(140);
if(op==='sin-dato')delete d.fiscal.receiverName;
if(op==='secreto')d.fiscal.professionalSecrecy=true;
if(op==='posicion')el.position.x=-15;
if(op==='cambio-papel'){t.page.paperType='ticket-58';t.page.width=58;t.page.dynamicHeight=true}
if(op==='carga'){for(let i=0;i<num;i++){let v=structuredClone(el);v.id+='-perf-'+i;t.sections.header.elements.push(v)}}
let start=performance.now();let ctx=buildValidationContext(t.compliance,d),artifact=new HtmlRendererService().renderWithEvidence(t,d,true),frame=document.createElement('iframe');frame.style.cssText='position:fixed;left:-20000px;top:0;width:'+t.page.width*96/25.4+'px;height:1000px;border:0';document.body.append(frame);
let doc=frame.contentDocument;doc.open();doc.write(artifact.html);doc.close();let now=performance.now();let r=await prepareBrowserPrint(doc,t,ctx,artifact.evidence,()=>true);let ms=Math.round(performance.now()-now);
let metrics=[];if(!blank && op==='normal'){for(const element of doc.querySelectorAll('[data-render-element]')){let txt=element.textContent.trim();if(!['e-Ticket','e-Factura','RUC COMPRADOR','CONSUMO FINAL','Fecha de vencimiento'].includes(txt))continue;let leaf=[element,...element.querySelectorAll('*')].filter(e=>e.textContent.trim()===txt).pop(),st=doc.defaultView.getComputedStyle(leaf),c=doc.createElement('canvas').getContext('2d');c.font=st.fontWeight+' '+st.fontSize+' '+st.fontFamily;let m=c.measureText(txt);metrics.push({txt,font:c.font,inkMm:((m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)*25.4/96).toFixed(2)});}}
let verdict=decideBrowserPrint(ctx,r.report,'sample','sample');frame.remove();return {code,paper,op,blank,num,ms,metrics,totalMs:Math.round(performance.now()-start),pages:r.pages,decision:verdict.state,blocking:verdict.failures.map(f=>f.ruleId),rows:r.report.results.map(v=>[v.ruleId,v.status,v.category,v.title,v.reference])};
}`}});const browser=await load('@playwright/test').chromium.launch({executablePath:'/usr/bin/chromium'});try{const p=await browser.newPage();await p.addScriptTag({content:bundle.outputFiles[0].text});const inputs=[];for(const code of [101,102,103,111,112,113,181,182])for(const paper of ['a4','a5','ticket-80','ticket-58','custom'])inputs.push({code,paper,blank:true});
for(const [paper,code] of [['a4',111],['ticket-80',101]])for(const op of ['normal','sin-leyenda','sin-emisor','duplicado','fuente','sin-qr','texto-largo','sin-dato','secreto','posicion','cambio-papel','muchos'])inputs.push({paper,code,op,num:op==='muchos'?25:1});
for(let k=0;k<3;k++)for(const num of [1,100])inputs.push({op:'carga',num});
for(const input of inputs){const result=await p.evaluate(x=>window.run(x),input);fs.appendFileSync(__dirname+'/motor.jsonl',JSON.stringify(result)+'\n')}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1})
