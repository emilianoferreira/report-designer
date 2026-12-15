import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { reviewRelease } from '../../deployment/operations/review-mysql.mjs';

export async function checkPlan() {
  const root=fileURLToPath(new URL('../../',import.meta.url));
  const pending=JSON.parse(await readFile(new URL('../../deployment/mysql.review.json',import.meta.url),'utf8'));
  assert.equal(reviewRelease(pending).readyForOperatorReview,false);
  const complete={...pending,status:'reviewed',applicationCommit:'a'.repeat(40),previousSchemaCompatible:true,
    previousImages:{web:'repo/web@sha256:'+'b'.repeat(64),dotnet:'repo/api@sha256:'+'b'.repeat(64)},server:'reviewed-host',publicHost:'reports.internal',bindAddress:'127.0.0.1',
    secretsDirectory:'/private/secrets',tlsCertificateFile:'/private/tls.pem',tlsPrivateKeyFile:'/private/tls.key',
    maintenanceWindow:'operator window',currentIngress:'operator gateway',writerDrainProcedure:'operator procedure',
    rollbackCriteria:'operator criteria',operator:'operator',monitoringOwner:'operator',rpo:'approved RPO',rto:'approved RTO',
    images:Object.fromEntries(['web','dotnet','gateway'].map(name=>[name,`registry.internal/${name}@sha256:${'a'.repeat(64)}`])),
    mysql:{host:'source.internal',serverUuid:'11111111-1111-4111-8111-111111111111',port:3306,database:'reports',version:'8.4',applicationRole:'app',caFile:'/private/mysql-ca.pem'},
    backup:{directory:'/private/backups',recipient:'age1'+'a'.repeat(58),passfile:'/private/source.cnf',role:'backup',offsiteDestination:'private offsite',retentionDays:30},
    restoreValidation:{host:'restore.internal',serverUuid:'22222222-2222-4222-8222-222222222222',port:3306,administrativeRole:'restore',caFile:'/private/mysql-ca.pem',passfile:'/private/restore.cnf',ageIdentityFile:'/private/identity',evidence:'operator evidence'}};
  const ready=reviewRelease(complete);
  assert.deepEqual(ready.pending,[]);assert.deepEqual(ready.automaticActions,[]);assert.equal(ready.productionExecuted,false);
  for(const image of ['web','dotnet','gateway']) {
    const invalid=structuredClone(complete);invalid.images[image]='registry.internal/'+image+':latest';
    assert.ok(reviewRelease(invalid).pending.includes('images.'+image));
  }
  for(const section of ['mysql','restoreValidation']) {
    const invalid=structuredClone(complete);invalid[section].port=70000;
    assert.ok(reviewRelease(invalid).pending.includes(section+'.port'));
  }
  assert.ok(reviewRelease({...complete,status:'pending-review'}).pending.some(key=>key.startsWith('status:')));
  assert.ok(reviewRelease({...complete,previousSchemaCompatible:false}).pending.includes('previousSchemaCompatible'));
  assert.ok(reviewRelease({...complete,previousImages:{}}).pending.includes('previousImages.web'));
  const sameUuid = {...complete.restoreValidation,serverUuid:complete.mysql.serverUuid};
  assert.ok(reviewRelease({...complete,restoreValidation:sameUuid}).pending.includes('distinct server UUIDs'));
  const sameHost = {...complete.restoreValidation,host:complete.mysql.host};
  assert.ok(reviewRelease({...complete,restoreValidation:sameHost}).pending.includes('isolated restore server'));
  const invoke=(...args)=>spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',windowsHide:true});
  const review=invoke('deployment/operations/review-mysql.mjs');
  assert.equal(review.status,2);assert.equal(JSON.parse(review.stdout).productionExecuted,false);
  for(const operation of ['backup','restore-check']) {
    const args=['deployment/operations/mysql_recovery.py',operation,'deployment/operations/mysql.example.json'];
    const python = flags => spawnSync('python3',flags,{cwd:root,encoding:'utf8'});
    const plan=python(args);
    assert.equal(plan.status,0,plan.stderr);assert.equal(JSON.parse(plan.stdout).mode,'plan-only');
    const blocked=python([...args,'--execute']);
    assert.equal(blocked.status,1);assert.match(blocked.stderr,/configuration not reviewed/);
  }
}

if(process.argv[1]===fileURLToPath(import.meta.url)) {
  await checkPlan();console.log('Offline configuration and plan-only operation guards passed.');
}
