import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';

const { SECRETS_DIR, HTTPS_PORT, REDIRECT_PORT } = process.env;
const tls = 'https://localhost:' + Number(HTTPS_PORT);
const http = 'http://127.0.0.1:' + Number(REDIRECT_PORT);
const user = JSON.parse(readFileSync(0, 'utf8'));
const launch = home => chromium.launch({
  env: { ...process.env, HOME: SECRETS_DIR + '/' + home },
  args: ['--no-proxy-server', '--host-resolver-rules=MAP wrong.stage9.invalid 127.0.0.1']
});
const browser = await launch('trusted');
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: false });
  const page = await context.newPage();
  const cleartext = [];
  page.on('request', request => {
    if (request.url().startsWith('http:')) cleartext.push(request.url());
  });
  const login = await context.request.post(tls + '/api/auth/login', {
    headers: { 'X-CSRF-Token': 'login' }, data: {email: user.email, password: user.password}
  });
  assert.equal(login.status(), 200);
  const response = await page.goto(tls + '/templates');
  const details = await response.securityDetails();
  assert.match(details.protocol, /^TLS 1\.[23]$/);
  assert.ok(details.issuer.includes('Designer development'));
  assert.equal(await page.evaluate(() => window.isSecureContext), true);
  await expect(page.getByRole('navigation', {name:'Sesión'})).toBeVisible();
  const cookie = (await context.cookies()).find(c => c.name === 'rd_session');
  assert.ok(cookie.secure && cookie.httpOnly);
  assert.equal(cookie.sameSite, 'Strict');
  assert.ok(!(await page.evaluate(() => document.cookie)).includes('rd_session'));
  assert.equal((await context.request.get(tls + '/api/auth/session')).status(), 200);
  assert.deepEqual(cleartext, []);
  console.log('PASS HTTPS browser trust, session and no cleartext requests');

  const wrong = await browser.newContext({ignoreHTTPSErrors:false});
  const probe = await wrong.newPage();
  await assert.rejects(probe.goto(tls.replace('localhost','wrong.stage9.invalid')), /ERR_CERT_COMMON_NAME_INVALID/);
  await wrong.close();
  const untrusted = await launch('untrusted');
  try {
    const fresh = await untrusted.newPage({ignoreHTTPSErrors:false});
    await assert.rejects(fresh.goto(tls), /ERR_CERT_AUTHORITY_INVALID/);
  } finally { await untrusted.close(); }
  console.log('PASS HTTPS browser rejects wrong host and untrusted CA');

  const redirect = await context.request.get(http + '/price-labels?https=required', {maxRedirects:0});
  assert.equal(redirect.status(),308);
  assert.equal(redirect.headers().location,tls + '/price-labels?https=required');
  const blocked = await context.request.post(http + '/api/auth/login', {
    headers: {'X-CSRF-Token':'login'}, maxRedirects:0,
    data: {email:'not-forwarded@stage9.invalid',password:'not-forwarded'}
  });
  assert.equal(blocked.status(),426);
  assert.equal(blocked.headers()['set-cookie'],undefined);
  assert.deepEqual(await blocked.json(), {statusCode:426,message:'HTTPS required'});
} finally { await browser.close(); }
