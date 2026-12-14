import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';
import {chromium} from '@playwright/test';
import {securityStore} from './security-store.mjs';
import {historicalContracts} from './historical-contracts.mjs';
import {runMySql} from '../mysql-a4/run.mjs';
import {checkSecurityContract,A,B,login,call} from '../support/security-contract.mjs';

export async function runA5({verify}={}) {
const root=fileURLToPath(new URL('../../',import.meta.url));
const directory=path.join(root,'e2e/test-results/mysql-a5-'+randomUUID());await mkdir(directory,{recursive:true});console.log('A5 evidence: '+directory);
const hash=x=>createHash('sha256').update(x).digest('hex');
const report={passed:false,checks:[],renders:[],historical:{}};
const check=(ok,label)=>{assert.ok(ok,label);report.checks.push(label);};
const literal=value=>value===null?'NULL':value===''?"''":`CONVERT(0x${Buffer.from(String(value),'utf8').toString('hex')} USING utf8mb4)`;
const bundle=await build({entryPoints:[path.join(root,'e2e/mysql-a1/renderer-entry.ts')],bundle:true,write:false,platform:'browser',format:'iife',tsconfig:path.join(root,'tsconfig.json')});
try {
    const reference=JSON.parse(await readFile(new URL('./reference.json',import.meta.url),'utf8'));
    const evidence=async name=>readFile(new URL('./evidence/'+name,import.meta.url),'utf8');
    const expectedInvoice=async id=>{
        assert.ok(id==='invoice-edge'||reference.tables.invoices.some(row=>row.id===id));
        return JSON.parse(await evidence(id+'.json')).postgres;
    };

    // R-09: long browser flows can lose pooled TLS connections on WSL's automatic port forwarder.
    const mysql=await runMySql({wslLoopback:true,verify:async my=>{
        report.mysqlEvidence=my.directory;
        // Frozen synthetic rows from the G1 reference. Keep decimal and timestamp text intact.
        const tables=['companies','branches','contacts','currencies','invoice_types','articles','invoices','invoice_lines','invoice_taxes','report_templates'];
        await my.sql('DELETE FROM report_templates');
        for(const table of tables) {
            const rows=reference.tables[table];
            if (rows.length) {
                const columns=Object.keys(rows[0]);
                for (const key of columns) assert.match(key,/^[a-z0-9_]+$/);
                const names=columns.map(key=>'`'+key+'`');
                const values=rows.map(row=>{
                    assert.deepEqual(Object.keys(row),columns);
                    return '('+columns.map(key=>literal(row[key])).join(',')+')';
                });
                // A4 has already created the companies referenced by the test identities.
                const update=names.filter(key=>key!=='`id`').map(key=>key+'=VALUES('+key+')');
                await my.sql(`INSERT INTO ${table} (${names.join(',')}) VALUES ${values.join(',')}
                    ON DUPLICATE KEY UPDATE ${update.join(',')}`);
            }
            check(Number(await my.sql(`SELECT COUNT(*) FROM ${table}`))===rows.length,'fixture transfer '+table);
        }
        await my.sql('DELETE FROM auth_login_limits');
        report.securityRequests=await checkSecurityContract({
            urls:my.urls, users:my.users, root, resultsDir:directory,
            store:securityStore(my.sql,expectedInvoice)
        });
        assert.equal(report.securityRequests,345);
        const m=await login(my.urls[0],my.users.alice),other=await login(my.urls[1],my.users.bob),viewer=await login(my.urls[1],my.users.viewer);
        for(const route of ['/api/templates','/api/invoices'])assert.deepEqual(await call(my.urls[0],m,'GET',route),reference.lists[route]);check(true,'seed lists match frozen reference including dates decimal strings and tags');
        await historicalContracts(my.urls[0],m,other,report.historical);
        const invoices=reference.tables.invoices;

        for(const invoice of invoices){const isA=invoice.company_id===A;const a=await expectedInvoice(invoice.id);const b=await call(my.urls[0],isA?m:other,'GET',`/api/invoices/${invoice.id}/data`);assert.deepEqual(b,a);await writeFile(path.join(directory,invoice.id+'.json'),JSON.stringify({reference:a,mysql:b},null,2));check(true,'InvoiceData parity '+invoice.id);}
        const fixture=JSON.parse(await readFile(path.join(root,'e2e/stage0/fixtures/report-a4.json'),'utf8'));
        for (const url of my.urls) {
            const identity = m;
            const original = await call(url, identity, 'POST', '/api/templates', { ...fixture, nombre: 'Molde para duplicar' }, 201);
            const route = '/api/templates/' + original.id + '/duplicate';
            const first = await call(url, identity, 'POST', route, {}, 201);
            const second = await call(url, identity, 'POST', route, {}, 201);
            assert.equal(first.nombre, 'Molde para duplicar (copia)');
            assert.equal(second.nombre, `Molde para duplicar (copia ${second.id.slice(0, 8)})`);
            for (const copy of [first, second]) {
                assert.deepEqual(copy.template_json, original.template_json);
                await call(url, identity, 'DELETE', '/api/templates/' + copy.id, undefined, 200);
            }
            await call(url, identity, 'DELETE', '/api/templates/' + original.id, undefined, 200);
        }
        check(true, 'Both MySQL replicas duplicate with distinct names and unchanged designs');
        for(const name of ['price-label','report-ticket-80']) {
            const item=JSON.parse(await readFile(path.join(root,'e2e/stage0/fixtures',name+'.json'),'utf8'));
            const stored=await call(my.urls[0],m,'POST','/api/templates',{nombre:name,template_json:item.template_json},201);
            const saved=await call(my.urls[1],m,'PUT',`/api/templates/${stored.id}/design`,{template_json:item.template_json},200,{'If-Match':'"1"'});
            assert.deepEqual(saved.template_json,item.template_json);assert.deepEqual((await call(my.urls[0],m,'GET',`/api/templates/${stored.id}`)).template_json,item.template_json);
            await call(my.urls[0],m,'DELETE',`/api/templates/${stored.id}`,undefined,200,{'If-Match':'"2"'});check(true,'real save/reload '+name);
        }
        const payload={nombre:'A5 ñ',descripcion:'',template_json:fixture.template_json};
        for(const url of my.urls)await call(url,m,'POST','/api/templates',{...payload,nombre:'invalid\u0000'},500);
        check(true,'creation rejects zero characters consistently');
        const normalized=row=>{const {id,created_at,updated_at,...rest}=row;return rest;};
        let right=await call(my.urls[0],m,'POST','/api/templates',payload,201);
        assert.deepEqual(normalized(right),reference.create);const route='/api/templates/'+right.id;
        let updateIndex=0;
        for(const fields of [{nombre:'Actualizado',descripcion:null,autor:'ñ',tags:['ñ',null,'ñ',''],estado:null},{descripcion:{long:1,a:'ñ'},tags:[1,true,{long:1,a:'ñ'}]},{version:10},{version:null},{version:0},{ignored:'property'},{}]) {
            right=await call(my.urls[0],m,'PUT',route,fields);
            assert.deepEqual(normalized(right),{...reference.updates[updateIndex++],template_json:reference.create.template_json});
        }
        assert.equal(updateIndex,reference.updates.length);
        check(true,'updates preserve nullable fields tags unknown fields and legacy version rules');
        const missingDesign=await call(my.urls[0],m,'PUT',route+'/design',{});check(!Object.hasOwn(missingDesign,'template_json'),'missing design is omitted in save response');right=await call(my.urls[0],m,'GET',route);
        const noOp=await call(my.urls[0],m,'PUT',route,{version:right.version-1});assert.deepEqual(noOp,right);check(true,'legacy no-op retains timestamp and revision');
        await call(my.urls[0],m,'PUT',route,{ignored:'\u0000'},500);
        await call(my.urls[0],m,'PUT',route,{tags:[['nested']]},500);check(true,'historical invalid text and multidimensional tags stay rejected');
        await call(my.urls[0],m,'PUT',route+'/design',{template_json:null},500);assert.deepEqual(await call(my.urls[0],m,'GET',route),right);check(true,'invalid design rolls back');
        const raw='{"template_json":{"exact":12345678901234567890.123456789,"huge":1e400,"key":1,"key":2,"array":[null,"ñ",false]}}';
        async function rawSave(url,identity,target){const r=await fetch(url+target+'/design',{method:'PUT',headers:{cookie:identity.cookie,'X-CSRF-Token':identity.session.csrf_token,'Content-Type':'application/json'},body:raw});assert.equal(r.status,200);return r.text();}
        const postgresRaw=await evidence('numeric-postgres.json'),mysqlRaw=await rawSave(my.urls[0],m,route);await writeFile(path.join(directory,'numeric-postgres.json'),postgresRaw);await writeFile(path.join(directory,'numeric-mysql.json'),mysqlRaw);
        check(postgresRaw.includes('12345678901234567890.123456789')&&postgresRaw.includes('1'+'0'.repeat(400))&&mysqlRaw.includes('12345678901234567890123456789e-9')&&mysqlRaw.includes('1e400')&&!mysqlRaw.includes('"key":1'),'exact numeric value, huge exponent and last duplicate key preserved');
        right=await call(my.urls[0],m,'GET',route);
        const race=await Promise.all(my.urls.map((url,i)=>fetch(url+route,{method:'PUT',headers:{cookie:m.cookie,'X-CSRF-Token':m.session.csrf_token,'Content-Type':'application/json','If-Match':JSON.stringify(String(right.version))},body:JSON.stringify({nombre:'race-'+i,version:900})})));
        assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);const current=await call(my.urls[0],m,'GET',route);assert.equal(current.version,right.version+1);
        await call(my.urls[1],m,'DELETE',route,undefined,409,{'If-Match':JSON.stringify(String(right.version))});
        await call(my.urls[0],m,'PUT',route+'/design',{template_json:{}},409,{'If-Match':JSON.stringify(String(right.version))});
        await call(my.urls[0],m,'PUT',route,{},400,{'If-Match':'bad'});check(true,'cross-replica If-Match one winner stale saves and deletes rejected');
        const legacy=await Promise.all(my.urls.map((url,i)=>call(url,m,'PUT',route,{nombre:'legacy-'+i})));assert.deepEqual(legacy.map(x=>x.version).sort((a,b)=>a-b),[current.version+1,current.version+2]);check(true,'legacy concurrent writes serialize and each advances revision');
        const before=await call(my.urls[0],m,'GET',route);
        for(const [method,suffix,body] of [['GET','',undefined],['PUT','',{nombre:'denied'}],['PUT','/design',{template_json:{}}],['DELETE','',undefined],['POST','/duplicate',{}]])await call(my.urls[1],other,method,route+suffix,body,404);
        await call(my.urls[0],viewer,'PUT',route,{},403);await call(my.urls[0],m,'PUT',route,{company_id:B},403);await call(my.urls[0],m,'GET','/api/templates?companyId='+B,undefined,403);
        assert.deepEqual(await call(my.urls[0],m,'GET',route),before);check(true,'tenant and viewer denials leave row unchanged');
        const copy=await call(my.urls[1],m,'POST',route+'/duplicate',{},201);assert.equal(copy.version,1);assert.deepEqual(copy.template_json,before.template_json);assert.equal(copy.nombre,before.nombre+' (copia)');check(true,'duplicate preserves content and resets revision');
        await call(my.urls[0],m,'PUT',route,{based_on:copy.id});await call(my.urls[0],m,'DELETE','/api/templates/'+copy.id,undefined,500);check(true,'referenced parent deletion remains protected by FK');
        await call(my.urls[0],m,'PUT',route,{based_on:null});await call(my.urls[0],m,'DELETE','/api/templates/'+copy.id,undefined,200,{'If-Match':'"1"'});
        const latest=await call(my.urls[0],m,'GET',route);await call(my.urls[1],m,'DELETE',route,undefined,200,{'If-Match':JSON.stringify(String(latest.version))});await call(my.urls[0],m,'GET',route,undefined,404);
        const deletionRace=await call(my.urls[0],m,'POST','/api/templates',payload,201);
        const competing=await Promise.all([['PUT',my.urls[0]],['DELETE',my.urls[1]]].map(([method,url])=>fetch(url+'/api/templates/'+deletionRace.id,{method,headers:{cookie:m.cookie,'X-CSRF-Token':m.session.csrf_token,'Content-Type':'application/json','If-Match':'"1"'},...(method==='PUT'?{body:'{"nombre":"race-save"}'}:{})})));
        const statuses=competing.map(r=>r.status).sort();check(JSON.stringify(statuses)==='[200,409]'||JSON.stringify(statuses)==='[200,404]','save/delete race commits exactly one operation');
        const owned=invoices.find(x=>x.company_id===A).id;
        for(const [column,table] of [['contact_id','contacts'],['branch_id','branches'],['type_id','invoice_types']]) {
            const old=await my.sql(`SELECT ${column} FROM invoices WHERE id='${owned}'`),foreign=await my.sql(`SELECT id FROM ${table} WHERE company_id='${B}' LIMIT 1`);
            await my.sql(`UPDATE invoices SET ${column}='${foreign}' WHERE id='${owned}'`);await call(my.urls[0],m,'GET',`/api/invoices/${owned}/data`,undefined,404);await my.sql(`UPDATE invoices SET ${column}=${old==='NULL'?'NULL':"'"+old+"'"} WHERE id='${owned}'`);
        }check(true,'foreign invoice relationships cannot leak data');
        for(const target of ['/api/templates/not-a-uuid','/api/invoices/not-a-uuid/data'])await call(my.urls[0],m,'GET',target,undefined,500);
        const browser=await chromium.launch({channel:'chrome',headless:true});
        try {
            const invoice=invoices.find(x=>x.id.endsWith('0002')).id;
            for(const name of ['report-a4','report-ticket-80']) {
                const mold=JSON.parse(await readFile(path.join(root,'e2e/stage0/fixtures',name+'.json'),'utf8'));const evidence=[];
                for(const engine of ['reference','mysql']) {
                    const data=engine==='reference'?await expectedInvoice(invoice):await call(my.urls[0],m,'GET',`/api/invoices/${invoice}/data`);const page=await browser.newPage({viewport:{width:1100,height:900}});
                    await page.goto('about:blank');await page.addScriptTag({content:bundle.outputFiles[0].text});
                    const result=await page.evaluate(({template,data})=>window.renderInvoice(template,data),{template:mold.template_json.template,data});
                    await page.setContent(result.html);const prefix=name+'-'+engine;await writeFile(path.join(directory,prefix+'.html'),result.html);
                    const png=await page.screenshot({path:path.join(directory,prefix+'.png'),fullPage:true});const pdf=await page.pdf({path:path.join(directory,prefix+'.pdf'),preferCSSPageSize:true,printBackground:true});assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
                    evidence.push({html:hash(result.html),png:hash(png),pages:(pdf.toString('latin1').match(/\/Type \/Page\b/g)||[]).length});await page.close();
                }assert.deepEqual(evidence[0],evidence[1]);report.renders.push({fixture:name,...evidence[0]});
            }
        }finally{await browser.close();}
        const edge=invoices.find(x=>x.id.endsWith('0002')).id;

        await my.sql(`UPDATE invoices SET fecha='2026-03-31 18:19:05.123987',cae_fecha_vto='2028-02-29',contact_id=NULL,branch_id=NULL,total=NULL,redondeo=NULL,porcentaje_desc_global=NULL,is_consumo_final=NULL,is_imp_incluidos=NULL WHERE id='${edge}'`);
        const referenceEdge=await expectedInvoice('invoice-edge'),mysqlEdge=await call(my.urls[0],m,'GET',`/api/invoices/${edge}/data`);assert.deepEqual(mysqlEdge,referenceEdge);
        await writeFile(path.join(directory,'invoice-edge.json'),JSON.stringify({reference:referenceEdge,mysql:mysqlEdge},null,2));check(true,'invoice microseconds offset leap-day nullable amounts flags and relations match');
        if(verify)report.functional=await verify({mysql:my,directory});
    }});
    assert.equal(mysql.passed,true,'MySQL suite completed');
    report.passed=true;

if(process.exitCode)report.passed=false;
}finally{await writeFile(path.join(directory,'report.json'),JSON.stringify(report,null,2));}
assert.equal(report.passed,true,'A5 completed');
return {report,directory};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await runA5();
