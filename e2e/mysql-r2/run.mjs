// Matched experiments on a disposable A4 server. Never use a configured connection.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createServer, connect } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { runMySql } from '../mysql-a4/run.mjs';

const win = process.platform === 'win32';
const output = path.resolve('e2e/test-results', 'r2-' + randomUUID());
mkdirSync(output, { recursive: true });
console.log('R2 evidence:', output);
const exec = (file, args) => execFileSync(file, args, { encoding: 'utf8', windowsHide: true }).trim();
const docker = (...args) => win ? exec('wsl',['-u','root','--exec','docker',...args]) : exec('docker',args);
const git = (...args) => exec('git',args);
const revisions = ['08ead330c5716e3a7d21f0d1733f1ad6f2004e89','620143eab341f2388af73dfc975e038baa621f3d'];
const pressure = process.argv.includes('--pressure');
const fault = process.argv.includes('--hold-greeting');
assert.ok(!(pressure && fault), 'Separate fault injection from load tests');
const report = { revisions, pressure, fault, runner: git('rev-parse','HEAD'), platform: process.platform,
  node: process.version, sdk: exec('dotnet',['--version']), processors: os.availableParallelism(),
  totalMiB: Math.round(os.totalmem()/1048576), batches: [] };
const save = () => writeFileSync(path.join(output,'results.json'),JSON.stringify(report,null,2));
save();
const apps = revisions.map(sha => {
  const dir = path.join(output,sha.slice(0,7));
  mkdirSync(dir);
  const archive = path.join(dir,'source.tar');
  git('archive','-o',archive,sha,'--','contracts','backend-dotnet/src','backend-dotnet/global.json','backend-dotnet/Directory.Build.props');
  exec('tar',['-xf',archive,'-C',dir]);
  const api = path.join(dir,'backend-dotnet/src/ReportDesigner.Api');
  console.log('Building',sha);
  execFileSync('dotnet',['build','-p:RestoreLockedMode=true','-c','Debug'],{cwd:api,stdio:'inherit'});
  return path.join(api,'bin/Debug/net10.0/ReportDesigner.Api.dll');
});

// Observe timings only. The driver negotiates TLS directly with the same MySQL server.
async function observe(target) {
  const events = [], sockets = new Set();
  const server = createServer(client => {
    const start = performance.now();
    const event = {at:Date.now()};
    events.push(event);
    const upstream = connect(target,'127.0.0.1');
    for (const [socket,peer] of [[client,upstream],[upstream,client]]) {
      sockets.add(socket);
      socket.on('error', e => {event.error = e.code; socket.destroy();});
      socket.on('close', () => { sockets.delete(socket); peer.destroy(); });
    }
    upstream.once('data', () => {event.greetingMs = Math.round(performance.now()-start);});
    client.once('data', () => {event.replyMs = Math.round(performance.now()-start);});
    // Hold the first eight server greetings only in the explicit fault experiment.
    // No TLS termination, credentials, synthetic responses or timeout changes.
    if (fault && events.length <= 8) {
      event.held = true;
      // Match the lower bound of the original 31.5 s incident. Release the
      // packet even if MySQL has already closed its end during the delay.
      upstream.once('data', packet => {
        upstream.pause();
        const timer = setTimeout(() => {
          event.releaseMs = Math.round(performance.now()-start);
          client.write(packet);
          client.pipe(upstream).pipe(client);
        }, 31_500);
        client.once('close', () => clearTimeout(timer));
      });
    } else {
      client.pipe(upstream).pipe(client);
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {port:server.address().port, events, close() {
    server.close();
    for(const socket of sockets) socket.destroy();
  }};
}

async function launch(dll,connection,children) {
  const listener=createServer();
  listener.listen(0,'127.0.0.1');
  await once(listener,'listening');
  const url='http://127.0.0.1:'+listener.address().port;
  await new Promise(resolve=>listener.close(resolve));
  const child=spawn('dotnet',[dll],{windowsHide:true,stdio:['ignore','pipe','pipe'],
    env:{...process.env,ASPNETCORE_URLS:url,ASPNETCORE_ENVIRONMENT:'Development',
      Database__Provider:'MySql',ConnectionStrings__MySql:connection,Auth__SecureCookie:'false',
      InvoiceData__TimeZone:'America/Montevideo'}});
  const app={child,url,log:''};
  children.push(app);
  for(const stream of [child.stdout,child.stderr]) stream.on('data',chunk=>app.log+=chunk);
  for(let i=0;i<120 && child.exitCode===null;i++) {
    try { if((await fetch(url+'/health/live')).ok) return; } catch {}
    await new Promise(resolve=>setTimeout(resolve,250));
  }
  throw Error('API failed to start');
}

await runMySql({wslLoopback:true, async verify({sql,database,connection,directory}) {
  assert.match(database,/^a4_[a-f0-9]{32}$/);
  const container=database.replace('_','-');
  assert.equal(docker('inspect','--format','{{index .Config.Labels "a4.owner"}}',container),database.slice(3));
  const published=docker('port',container,'3306/tcp');
  assert.match(published,/^127\.0\.0\.1:\d+$/);
  const normal=Number(/;Port=(\d+);/.exec(connection)[1]);
  const direct=Number(published.split(':')[1]);
  report.fixture=path.basename(directory);
  report.mysql=await sql('SELECT VERSION(),@@max_connections,@@connect_timeout,@@wait_timeout');
  const status=async()=>Object.fromEntries((await sql("SHOW GLOBAL STATUS WHERE Variable_name IN ('Connections','Aborted_connects','Connection_errors_max_connections','Threads_connected','Threads_running','Max_used_connections','Innodb_row_lock_time','Innodb_row_lock_waits','Innodb_deadlocks')")).split('\n').map(line=>line.trim().split('\t')));
  const profiles=fault ? [['hold-greeting',2,'',normal]] : pressure ? [
    ['dual',2,'',normal], ['bounded',2,';MaximumPoolSize=4',normal], ...(win?[['direct',2,'',direct]]:[])
  ] : [
    ['dual',2,'',normal], ['single',1,'',normal], ['bounded',2,';MaximumPoolSize=4',normal],
    ['no-pool',2,';Pooling=false',normal], ...(win?[['direct',2,'',direct]]:[])
  ];
  for(const [index,[profile,count,options,target]] of profiles.entries()) {
    for(const version of index%2?[1,0]:[0,1]) {
      const children=[], wire=await observe(target);
      try {
        const cs=connection.replace(';Port='+normal+';', ';Port='+wire.port+';')+options;
        for(let i=0;i<count;i++) await launch(apps[version],cs,children);
        for(const phase of fault?['cold']:['cold','warm']) {
          const batch={sha:revisions[version].slice(0,7),profile,phase,count,options,passed:false};
          report.batches.push(batch);
          await sql('DELETE FROM auth_login_limits');
          batch.before=await status();
          batch.host = win ? exec('wsl',['-u','root','--exec','sh','-c','head -1 /proc/loadavg && grep MemAvailable /proc/meminfo']) : os.loadavg();
          const offset=wire.events.length;
          for(const app of children) app.log='';
          const start=performance.now();
          batch.minFreeMiB=os.freemem()/1048576;
          const sample=setInterval(()=>batch.minFreeMiB=Math.min(batch.minFreeMiB,os.freemem()/1048576),100);
          try {
            batch.requests=await Promise.all(Array.from({length:pressure?40:20},async(_,i)=>{
              const replica=i%count;
              const group=Math.floor(i/20);
              const result={replica,group};
              try {
                const response=await fetch(children[replica].url+'/api/auth/login',{method:'POST',
                  headers:{'Content-Type':'application/json','X-CSRF-Token':'login'},
                  body:JSON.stringify({email:group?'second@a4.invalid':'rate@a4.invalid',password:'wrong'})});
                result.status=response.status;
                await response.arrayBuffer();
              } catch(e) {result.error=e.cause?.code || e.name;}
              result.ms=Math.round(performance.now()-start);
              return result;
            }));
          } finally {clearInterval(sample);}
          batch.elapsedMs=Math.round(performance.now()-start);
          batch.after=await status();
          batch.connections=wire.events.slice(offset);
          batch.counters=(await sql('SELECT attempts FROM auth_login_limits ORDER BY attempts')).split('\n').map(Number);
          batch.errors=children.map(({log})=>({timeouts:(log.match(/TimeoutException: Timeout in IO operation/g)||[]).length,
            opening:log.includes('NativeDriver.OpenAsync'),limiter:log.includes('SessionStore.AllowLoginAsync')}));
          const statuses=code=>batch.requests.filter(r=>r.status===code).length;
          batch.passed=(pressure?[0,1]:[0]).every(group=>[401,429].every(code=>
            batch.requests.filter(r=>r.group===group && r.status===code).length===10)) &&
            JSON.stringify(batch.counters)===(pressure?'[20,20,40]':'[20,20]');
          if (fault) {
            // Preserve a failing acceptance verdict even when the mechanism is reproduced.
            batch.reproduced = statuses(500)===8 && statuses(401)===10 && statuses(429)===2 &&
              batch.errors.reduce((n,e)=>n+e.timeouts,0)===8 &&
              batch.errors.filter(e=>e.timeouts).every(e=>e.opening && e.limiter);
          }
          console.log(batch.sha,profile,phase,'401/429/500',statuses(401),statuses(429),statuses(500),
            'connections',batch.connections.length,'ms',batch.elapsedMs,'passed',batch.passed);
          save();
        }
      } finally {
        for(const {child} of children) if(child.exitCode===null && !child.signalCode){
          const done=once(child,'exit');child.kill();await done;
        }
        wire.close();
      }
    }
  }
  assert.ok(report.batches.every(batch=>batch.passed),'Unexpected concurrent login results. See results.json');
}});
