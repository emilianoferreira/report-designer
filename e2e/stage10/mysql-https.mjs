import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { A, B, call, login } from '../support/security-contract.mjs';

const [, , mode, work] = process.argv;
const source = ['seed', 'original', 'maintenance'].includes(mode);
const url = 'https://localhost:' + (Number(process.env.G6_PORT || 18761) + (source ? 0 : 2));
const read = name => JSON.parse(readFileSync(work + '/' + name, 'utf8'));
const save = (name, value) => writeFileSync(work + '/' + name, JSON.stringify(value), { mode: 0o600 });
const { email, password } = read('source/user.json');
const ready = await fetch(url + '/health/ready');
assert.equal(ready.status, 200);
assert.ok(ready.headers.has('strict-transport-security'));
if (mode === 'seed') {
  const auth = await login(url, {email, password});
  assert.match(auth.header, /; secure/i);
  const advice = await fetch(url + '/api/fiscal/advice', {method:'POST', headers:{
    cookie:auth.cookie, 'X-CSRF-Token':auth.session.csrf_token, 'Content-Type':'application/json'
  }, body:JSON.stringify({ruleId:'PAP-01', status:'pending'})});
  assert.equal(advice.status, 200);
  assert.deepEqual(await advice.json(), {explanation:'Synthetic advice'});
  const templates = [];
  for (const name of ['report-a4', 'report-ticket-80', 'price-label']) {
    const payload = JSON.parse(readFileSync('e2e/stage0/fixtures/' + name + '.json'));
    const created = await call(url, auth, 'POST', '/api/templates', payload, 201);
    const template_json = {...created.template_json, backup: "G6 ñ 漢字 ' \\ \n"};
    const item = await call(url, auth, 'PUT', '/api/templates/' + created.id + '/design',
      {template_json}, 200, {'If-Match':'"1"'});
    assert.equal(item.version, 2);
    templates.push(item);
  }
  save('state', {auth, templates});
} else {
  const state = read('state');
  let auth = state.auth;
  if (mode === 'maintenance') {
    const res = await fetch(url + '/api/templates', {method:'POST', headers:{
      cookie:auth.cookie, 'X-CSRF-Token':auth.session.csrf_token, 'Content-Type':'application/json'
    }, body:'{}'});
    assert.equal(res.status, 503);
    assert.equal(res.headers.get('retry-after'), '30');
  }
  if (mode === 'restored') {
    await call(url, auth, 'GET', '/api/auth/session', undefined, 401);
    auth = await login(url, {email, password});
    assert.match(auth.header, /; secure/i);
    save('new-session', auth);
    assert.equal(auth.session.company_id, A);
    const invoices = await call(url, auth, 'GET', '/api/invoices');
    assert.equal(invoices.length, 1);
    await call(url, auth, 'GET', '/api/invoices/' + invoices[0].id + '/data');
    const second = await login(url, {email, password});
    const response = await fetch(url + '/api/auth/company', {method:'POST', headers:{
      cookie:second.cookie, 'X-CSRF-Token':second.session.csrf_token, 'Content-Type':'application/json'
    }, body:JSON.stringify({company_id:B})});
    assert.equal(response.status, 200);
    const viewer = {cookie:response.headers.get('set-cookie').split(';')[0], session:await response.json()};
    assert.equal(viewer.session.company_id, B);
    assert.deepEqual(await call(url, viewer, 'GET', '/api/templates'), []);
    assert.deepEqual(await call(url, viewer, 'GET', '/api/invoices'), []);
    await call(url, viewer, 'GET', '/api/templates/' + state.templates[0].id, undefined, 404);
    await call(url, viewer, 'GET', '/api/invoices/' + invoices[0].id + '/data', undefined, 404);
    const payload = JSON.parse(readFileSync('e2e/stage0/fixtures/report-a4.json'));
    await call(url, viewer, 'POST', '/api/templates', {...payload, company_id:B}, 403);
    await call(url, auth, 'POST', '/api/templates', {...payload, company_id:B}, 403);
  }
  if (mode === 'rollback') auth = read('new-session');
  for (const expected of state.templates) {
    const item = await call(url, auth, 'GET', '/api/templates/' + expected.id);
    assert.deepEqual(item.template_json, expected.template_json);
    assert.equal(item.version, 2);
  }
  if (mode === 'restored') {
    const copy = await call(url, auth, 'POST', '/api/templates/' + state.templates[0].id + '/duplicate', {}, 201);
    save('after-backup', copy);
    const {chromium, expect} = await import('@playwright/test');
    const browser = await chromium.launch({env: {...process.env, HOME: work + '/browser'}});
    try {
      const page = await browser.newPage();
      const response = await page.goto(url + '/templates');
      assert.match((await response.securityDetails()).protocol, /^TLS 1\.[23]$/);
      await page.locator('input[type=email]').fill(email);
      await page.locator('input[type=password]').fill(password);
      await page.getByRole('button', {name:'Ingresar'}).click();
      await expect(page.getByRole('navigation', {name:'Sesión'})).toBeVisible();
      await page.goto(url + '/designer/' + state.templates[0].id);
      await expect(page.getByTitle('Volver a la lista de moldes')).toBeVisible();
      const cookie = (await page.context().cookies()).find(item => item.name === 'rd_session');
      assert.ok(cookie.secure && cookie.httpOnly && cookie.sameSite === 'Strict');
    } finally {
      await browser.close();
    }
  }
  if (mode === 'rollback' || mode === 'original') {
    const copy = read('after-backup');
    const row = await call(url, auth, 'GET', '/api/templates/' + copy.id, undefined, source ? 404 : 200);
    if (!source) assert.deepEqual(row.template_json, copy.template_json);
  }
}
