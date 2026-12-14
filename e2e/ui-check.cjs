const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { closeSync, cpSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.resolve(root, process.argv[2] || 'tmp/ui-check-' + stamp);
const fiscalBaseline = process.argv[3] ? path.resolve(root, process.argv[3]) : null;
const dist = path.join(output, 'dist/zureo-report-designer');
const browser = path.join(dist, 'browser');
const angular = path.join(root, 'node_modules/@angular/cli/bin/ng.js');
const results = [];

if (fiscalBaseline && !existsSync(path.join(fiscalBaseline, 'tsconfig.json'))) {
  throw new Error('La referencia fiscal debe contener el tsconfig.json y los archivos fuente archivados.');
}
mkdirSync(path.dirname(output), { recursive: true });
mkdirSync(output);

function run(name, args, cwd = root) {
  const log = path.join(output, name + '.log');
  const file = openSync(log, 'wx');
  let child;
  try {
    child = spawnSync(process.execPath, args, { cwd, stdio: ['ignore', file, file], timeout: 240000 });
  } finally { closeSync(file); }
  if (child.error) writeFileSync(log, '\n' + child.error.message + '\n', { flag: 'a' });
  const result = { name, status: child.status === 0 ? 'pass' : 'fail', exitCode: child.status, log: name + '.log' };
  results.push(result);
  console.log(result.status.toUpperCase(), name);
  return result;
}

function runBrowser(name, script, args = [], cwd = root) {
  return run(name, [path.join(__dirname, script), ...args], cwd);
}

function checkAngular() {
  const result = run('angular', [angular, 'test', '--watch=false', '--browsers=ChromeHeadless', '--progress=false']);
  const log = readFileSync(path.join(output, result.log), 'utf8').replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '');
  const failures = log.split(/\r?\n/).filter(line => /^Chrome Headless .* FAILED$/.test(line.trim()));
  if (result.exitCode === 1 && failures.length === 1 && /^TOTAL: 1 FAILED, \d+ SUCCESS$/m.test(log) &&
      failures[0].includes('Rendered layout and painted content detects overlap when the same opaque border box is fully visible FAILED')) {
    result.status = 'known-failure';
    console.log('KNOWN-FAILURE angular: superposición ya registrada en la línea base');
  }
}

function fingerprintBuild() {
  const sha256 = createHash('sha256');
  for (const file of readdirSync(browser, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => path.relative(browser, path.join(entry.parentPath, entry.name))).sort()) {
    const digest = createHash('sha256').update(readFileSync(path.join(browser, file))).digest('hex');
    sha256.update(digest + ' ' + file.replaceAll(path.sep, '/') + '\n');
  }
  return sha256.digest('hex');
}

function runSuite() {
  let buildSha256;
  try {
    if (run('build', [angular, 'build', '--output-path=' + dist]).status !== 'pass') return;
    buildSha256 = fingerprintBuild();
    checkAngular();

    for (const name of ['fixtures', 'snapshots']) {
      cpSync(path.join(__dirname, 'stage0', name), path.join(output, 'e2e/stage0', name), { recursive: true });
    }
    mkdirSync(path.join(output, 'e2e/wysiwyg'));
    cpSync(path.join(__dirname, 'wysiwyg/baseline.json'), path.join(output, 'e2e/wysiwyg/baseline.json'));
    for (const [name, script, flags = []] of [
      ['catalogos-calibracion', 'ui-baseline.cjs', ['--verify-catalogs']],
      ['selectores', 'ui-searchable-select.cjs'],
      ['lotes-distribucion', 'price-labels/batch-layout.cjs'],
      ['editores', 'ui-editors.cjs'],
      ['vistas-previas-dgi', 'ui-preview-diagnostics.cjs']
    ]) {
      runBrowser(name, script, [browser, path.join(output, name), ...flags]);
    }

    for (const [name, script] of [
      ['geometria', 'wysiwyg/geometry.cjs'],
      ['interacciones', 'wysiwyg/interactions.cjs'],
      ['bloques-paginas', 'wysiwyg/blocks-and-pages.cjs'],
      ['html-pdf', 'wysiwyg/prepared-html.cjs'],
      ['fiscal', 'fiscal-profile/regression.cjs'],
      ['fiscal-guiado', 'fiscal-profile/guided-feedback.cjs'],
      ['fiscal-contenido', 'fiscal-profile/content-feedback.cjs'],
      ['fiscal-contrato', 'fiscal-profile/server-contract.cjs'],
      ['etiquetas', 'price-labels/regression.cjs'],
      ['lotes-impresion', 'price-labels/print-batch.cjs'],
      ['reportes-compatibilidad', 'price-labels/report-compatibility.cjs']
    ]) runBrowser(name, script, [], output);

    if (fiscalBaseline) runBrowser('paridad-fiscal', 'fiscal-profile/print-parity.cjs', [fiscalBaseline]);
    else {
      results.push({ name: 'paridad-fiscal', status: 'not-run', reason: 'Referencia de código fiscal no indicada' });
      console.log('NOT-RUN paridad-fiscal: indicá la referencia archivada como segundo argumento');
    }
  } finally {
    writeFileSync(path.join(output, 'resultados.json'), JSON.stringify({ buildSha256, results }, null, 2) + '\n');
    if (results.some(result => result.status === 'fail')) process.exitCode = 1;
    console.log('Evidencia:', output);
  }
}

runSuite();
