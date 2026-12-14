import assert from 'node:assert/strict';
import { call, login } from './support/security-contract.mjs';

export async function checkFiscalServer(url, viewer) {
  const path = '/api/fiscal/validation';
  const body = {
    schemaVersion: '1.0',
    page: { width: 210, height: 297 },
    profile: { schemaVersion: '1.0', jurisdiction: 'UY', output: 'browser', medium: 'sheet', cfeType: 111 },
    fiscal: { schemaVersion: '1.0', isCfe: true, cfeType: 111 }
  };
  const identity = await login(url, viewer);
  assert.equal(identity.session.role, 'viewer');
  await call(url, null, 'POST', path, body, 401);
  await call(url, identity, 'POST', path, body, 403, { 'X-CSRF-Token': 'invalid' });
  await call(url, identity, 'POST', path, { ...body, schemaVersion: '2.0' }, 400);
  const check = async (input, reportStatus, sheet, roll) => {
    const result = await call(url, identity, 'POST', path, input);
    assert.equal(result.scope, 'server-declared-design');
    assert.equal(result.schemaVersion, '1.0');
    assert.equal(result.status, reportStatus);
    assert.deepEqual(result.findings.map(row => [row.ruleId, row.status, row.category]), [
      ['PAP-01', sheet, 'normative'], ['PAP-02', roll, 'normative'],
      ['COB-REP', reportStatus === 'not-applicable' ? 'not-applicable' : 'pending', 'technical'],
      ['COB-FIS', reportStatus === 'not-applicable' ? 'not-applicable' : 'pending', 'technical']
    ]);
    assert.equal(result.findings[0].reference, 'p. 79');
    assert.match(result.findings[0].source, /^https:\/\/www\.efactura\.dgi\.gub\.uy\//);
  };
  await check(body, 'incomplete', 'pass', 'not-applicable');
  for (const [width, height] of [[57, 150], [150, 57], [216, 356], [356, 216]]) {
    await check({ ...body, page: { width, height } }, 'incomplete', 'pass', 'not-applicable');
  }
  for (const [width, height] of [[56.99, 150], [149.99, 57], [216.01, 356], [356.01, 216]]) {
    await check({ ...body, page: { width, height } }, 'violations', 'fail', 'not-applicable');
  }
  const ticket = { ...body, profile: { ...body.profile, medium: 'roll', cfeType: 101 }, fiscal: { ...body.fiscal, cfeType: 101 } };
  await check({ ...ticket, page: { width: 57, height: 3000 } }, 'incomplete', 'not-applicable', 'pass');
  await check({ ...ticket, page: { width: 56.99, height: 3000 } }, 'violations', 'not-applicable', 'fail');
  await check({ ...body, page: { width: '210', height: 297 } }, 'incomplete', 'pending', 'pending');
  await check({ ...body, fiscal: undefined, profile: undefined, legacyIsCfe: false }, 'not-applicable', 'not-applicable', 'not-applicable');
  await check({ ...body, fiscal: undefined, legacyIsCfe: true }, 'incomplete', 'pending', 'pending');
  await check({ ...body, fiscal: { ...body.fiscal, isCfe: undefined }, legacyIsCfe: true }, 'incomplete', 'pass', 'not-applicable');
  await check({ ...body, legacyIsCfe: false }, 'incomplete', 'pending', 'pending');
  await check({ ...body, fiscal: { ...body.fiscal, cfeType: 101 } }, 'incomplete', 'pending', 'pending');
  await check({ ...body, fiscal: { ...body.fiscal, schemaVersion: '2.0' } }, 'incomplete', 'pending', 'pending');
  await check({ ...body, fiscal: { ...body.fiscal, cfeType: 999 }, profile: { ...body.profile, cfeType: 999 } },
    'incomplete', 'pending', 'pending');
}
