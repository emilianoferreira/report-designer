import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { isIP } from 'node:net';

export function reviewRelease(config) {
  const pending = [];
  const need = (key, value, predicate = v => typeof v === 'string' && !!v.trim() && !/example|REVIEW_REQUIRED|replace-with/i.test(v)) => {
    if (!predicate(value)) pending.push(key);
  };
  for (const key of ['server','publicHost','secretsDirectory','tlsCertificateFile','tlsPrivateKeyFile','maintenanceWindow','currentIngress','writerDrainProcedure','rollbackCriteria','operator','monitoringOwner','rpo','rto']) need(key,config[key]);
  need('applicationCommit',config.applicationCommit,v=>/^[a-f0-9]{40}$/.test(v||''));
  for (const key of ['web','dotnet','gateway']) need('images.'+key,config.images?.[key],v=>/^[a-zA-Z0-9._:/-]+@sha256:[a-f0-9]{64}$/.test(v||''));
  need('bindAddress',config.bindAddress,v=>typeof v==='string'&&isIP(v)!==0);
  for (const key of ['host','database','applicationRole','caFile']) need('mysql.'+key,config.mysql?.[key]);
  need('mysql.version',config.mysql?.version,v=>v==='8.4');
  for (const key of ['directory','recipient','passfile','role','offsiteDestination']) need('backup.'+key,config.backup?.[key]);
  need('backup.retentionDays',config.backup?.retentionDays,v=>Number.isInteger(v)&&v>0);
  for (const key of ['host','administrativeRole','caFile','passfile','ageIdentityFile','evidence']) need('restoreValidation.'+key,config.restoreValidation?.[key]);
  for (const section of ['mysql','restoreValidation']) need(section+'.port',config[section]?.port,v=>Number.isInteger(v)&&v>=1&&v<=65535);
  for (const section of ['mysql','restoreValidation']) {
    need(section+'.serverUuid',config[section]?.serverUuid,
      id => /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id) && /[1-9a-f]/.test(id));
  }
  if (config.mysql?.serverUuid === config.restoreValidation?.serverUuid) pending.push('distinct server UUIDs');
  if (config.project!=='report-designer-production') pending.push('project');
  for (const key of ['web','dotnet']) need('previousImages.'+key,config.previousImages?.[key],
    v=>/^[a-zA-Z0-9._:/-]+@sha256:[a-f0-9]{64}$/.test(v||''));
  if (config.previousSchemaCompatible !== true) pending.push('previousSchemaCompatible');
  if (config.mysql?.host === config.restoreValidation?.host) pending.push('isolated restore server');
  if (config.mysql?.applicationRole === config.backup?.role) pending.push('separate backup user');
  if (!/^age1[a-z0-9]{58}$/.test(config.backup?.recipient || '')) pending.push('age recipient');
  for (const key of ['httpsPort','redirectPort']) if (!Number.isInteger(config[key])||config[key]<1||config[key]>65535) pending.push(key);
  if (config.httpsPort===config.redirectPort) pending.push('distinct ports');
  if (config.status!=='reviewed') pending.push('status: requires final human configuration review');
  return { readyForOperatorReview:pending.length===0,pending,
    automaticActions:[],productionExecuted:false,
    phases:['verify digests and schema compatibility','block writes and drain writers',
      'encrypt snapshot and retain manifest hash separately','verify isolated restore and revoke sessions',
      'verify HTTPS and permissions before reopening writes'],
    rollback:'Use the previous compatible web and API images with the current database. No automatic promotion.' };
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const file=process.argv[2]||fileURLToPath(new URL('../mysql.review.json',import.meta.url));
  const result=reviewRelease(JSON.parse(await readFile(file,'utf8')));
  console.log(JSON.stringify(result,null,2));
  // This command only reviews public configuration; it cannot deploy or connect to MySQL.
  process.exitCode=result.readyForOperatorReview?0:2;
}
