import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { login, call, B } from '../support/security-contract.mjs';

const { HTTP_PORT, HTTPS_PORT, REDIRECT_PORT, SECRETS_DIR } = process.env;
const http = 'http://127.0.0.1:' + Number(HTTP_PORT);
const tls = 'https://localhost:' + Number(HTTPS_PORT);
const redirect = 'http://127.0.0.1:' + Number(REDIRECT_PORT);
const state = SECRETS_DIR + '/session.json';
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const mode = process.argv[2];
for (const origin of [http, tls]) {
  for (const path of ['/health/live', '/health/ready']) {
    const res = await fetch(origin + path);
    assert.equal(res.status, mode === 'offline' && path.endsWith('ready') ? 503 : 200);
  }
}
if (mode === 'initial') {
  const user = read(SECRETS_DIR + '/user.json');
  delete user.companies;
  const moved = await fetch(redirect + '/templates', { redirect: 'manual' });
  assert.equal(moved.status, 308);
  assert.equal(moved.headers.get('location'), tls + '/templates');
  assert.equal((await fetch(redirect + '/api/auth/login', {method:'POST'})).status, 426);
  const spa = await fetch(tls + '/templates');
  assert.match(spa.headers.get('strict-transport-security'), /max-age/);
  assert.match(await spa.text(), /<app-root/);
  const local = await login(http, user);
  assert.doesNotMatch(local.header, /; secure/i);
  assert.equal((await call(http, local, 'GET', '/api/label-print/price-lists')).items.length, 2);
  await call(tls, null, 'GET', '/api/templates', undefined, 401);
  await call(tls, null, 'POST', '/api/auth/login', user, 403);
  const auth = await login(tls, user);
  assert.match(auth.header, /; secure/i);
  await call(tls, auth, 'GET', '/api/label-print/price-lists', undefined, 503);
  const invoices = await call(tls, auth, 'GET', '/api/invoices');
  assert.equal(invoices.length, 1);
  await call(tls, auth, 'GET', '/api/invoices/' + invoices[0].id + '/data');
  const saved = [];
  for (const fixture of ['report-a4', 'report-ticket-80', 'price-label']) {
    const body = read('e2e/stage0/fixtures/' + fixture + '.json');
    await call(tls, auth, 'POST', '/api/templates', {...body, company_id:B}, 403);
    const item = await call(tls, auth, 'POST', '/api/templates', body, 201);
    const design = {template_json: {...body.template_json, g5: 'ñ 漢字'}};
    const revision = {'If-Match':'"1"'};
    const path = '/api/templates/' + item.id + '/design';
    const updated = await call(tls, auth, 'PUT', path, design, 200, revision);
    assert.equal(updated.version, 2);
    assert.deepEqual(updated.template_json, design.template_json);
    await call(tls, auth, 'PUT', path, design, 409, revision);
    saved.push(updated);
  }
  writeFileSync(state, JSON.stringify({auth, saved}), {mode:0o600});
} else if (mode === 'persisted') {
  const {auth, saved} = read(state);
  for (const item of saved) {
    const current = await call(tls, auth, 'GET', '/api/templates/' + item.id);
    assert.equal(current.version, 2);
    assert.deepEqual(current.template_json, item.template_json);
  }
} else assert.equal(mode, 'offline');
console.log('PASS HTTP + HTTPS', mode);
