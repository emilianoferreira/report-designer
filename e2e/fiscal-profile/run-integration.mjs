import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import path from 'node:path';

// Run from the repository root. Every invocation gets fresh artifacts and logs.
const parent = path.resolve('tmp/dgi-r08');
mkdirSync(parent, { recursive: true });
const output = mkdtempSync(path.join(parent, 'run-'));
const fiscal = 'e2e/fiscal-profile/';
const node = process.execPath;
const python = process.env.DGI_PYTHON || 'python';
console.log('Evidencia: ' + output);

function run(name, bin, ...args) {
  console.log(name);
  const result = spawnSync(bin, args, { encoding: 'utf8', windowsHide: true, maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONOPTIMIZE: '' } });
  const log = (result.stdout || '') + (result.stderr || '') + (result.error?.message || '');
  writeFileSync(path.join(output, name + '.log'), log);
  if (result.status !== 0) throw new Error(name + ' falló. Ver ' + path.join(output, name + '.log'));
}

run('build-angular', node, 'node_modules/@angular/cli/bin/ng.js', 'build');
for (const [label, project] of [
  ['api', 'backend-dotnet/src/ReportDesigner.Api/ReportDesigner.Api.csproj'],
  ['provision', 'backend-dotnet/tools/ProvisionMySqlUser/ProvisionMySqlUser.csproj']
]) run('build-' + label, 'dotnet', 'build', project, '-p:RestoreLockedMode=true', '-m:1');

const baseline = path.join(output, 'baseline');
mkdirSync(baseline);
const archive = path.join(output, 'baseline.tar');
run('archive', 'git', 'archive', '--format=tar', '-o', archive,
  '21136e45e25320d106c8ab6b6894adb7ae5ae1a0', 'src', 'contracts', 'tsconfig.json');
run('extract', 'tar', '-xf', archive, '-C', baseline);
run('T-PAR', node, fiscal + 'print-parity.cjs', baseline);
run('T-HIST', node, 'e2e/wysiwyg/geometry.cjs');
run('T-PRINT-html', node, 'e2e/wysiwyg/prepared-html.cjs');
run('T-PRINT-pages', node, 'e2e/wysiwyg/blocks-and-pages.cjs');
run('T-PRINT-policy', node, fiscal + 'regression.cjs');
run('T-FIX-session', node, 'node_modules/@angular/cli/bin/ng.js', 'test', '--watch=false',
  '--browsers=ChromeHeadless', '--progress=false', '--include=**/validation-session.service.spec.ts',
  '--include=**/dgi-layout-proposal.spec.ts');
run('T-MUT', node, fiscal + 'seal-issuer.cjs', output);
run('T-MULTI', python, fiscal + 'check-seal-pdf.py', output);
for (const attempt of [1, 2]) {
  const samples = path.join(output, 'pdf-' + attempt);
  run('T-PDF-export-' + attempt, node, fiscal + 'recipe-pdf.cjs', samples);
  run('T-PDF-ink-' + attempt, python, fiscal + 'measure-recipe-pdf.py', samples);
  run('T-API-VIG-' + attempt, node, fiscal + 'server-contract.cjs');
}
run('T-MY-FIX', node, fiscal + 'mysql-guided.mjs');
console.log('R-08 OK · ' + output);
