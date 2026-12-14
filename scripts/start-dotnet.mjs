import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { apiEnvironment, exists } from './study-lab.mjs';

// Reuse the same private profile as F5. Explicit connections and profiles take priority.
const configured = ['Database__Provider', 'ConnectionStrings__MySql', 'ConnectionStrings__Postgres']
  .some(key => process.env[key] !== undefined);
const study = !configured && await exists(new URL('../.local/study/api.env', import.meta.url));
const env = study ? { ...process.env, ...await apiEnvironment() } : process.env;
if (study) console.log('Using the local MySQL study profile.');

const child = spawn(process.env.DOTNET_HOST_PATH || 'dotnet', [
  'run', '--project', 'src/ReportDesigner.Api', '--launch-profile', 'http', ...process.argv.slice(2),
], {
  cwd: fileURLToPath(new URL('../backend-dotnet/', import.meta.url)),
  env, stdio: 'inherit', windowsHide: true,
});
child.once('error', error => {
  console.error(`Cannot launch the .NET SDK (${error.code}). Install .NET 10 or set DOTNET_HOST_PATH.`);
  process.exitCode = 1;
});
child.once('exit', (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal));
