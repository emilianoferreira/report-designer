import { randomBytes } from 'node:crypto';
import { provisionUser } from '../../scripts/provision-user.mjs';
import { A, B, checkSecurityContract } from '../support/security-contract.mjs';
export { A, B, login, call } from '../support/security-contract.mjs';
export async function seedIdentities(db) {
  const password = randomBytes(24).toString('hex');
  const users = {};
  for (const [name, companies] of Object.entries({ alice: [{ id:A, role:'editor' }], bob: [{ id:B, role:'editor' }],
    multi: [{ id:A, role:'editor' },{ id:B, role:'editor' }], viewer: [{ id:A, role:'viewer' }] })) {
    users[name] = { email: `${name}@stage8.invalid`, password,
      id: await provisionUser(db, { email: `${name}@stage8.invalid`, password, companies }) };
  }
  return users;
}

export async function checkSecurity(options) {
  const {db} = options;
  return checkSecurityContract({...options, store: {
    query: (sql, params) => db.query(sql, params),
    snapshot: async table => (await db.query(`SELECT jsonb_agg(t ORDER BY id) AS rows FROM ${table} t`)).rows[0].rows,
    invoice: async id => (await db.query('SELECT build_invoice_data($1) AS data',[id])).rows[0].data,
    design: async id => (await db.query('SELECT template_json FROM report_templates WHERE id=$1',[id])).rows[0].template_json,
    expire: id => db.query("UPDATE auth_sessions SET expires_at=now()-interval '1 second' WHERE user_id=$1",[id]),
    cleanup: ids => db.query('DELETE FROM report_templates WHERE id=ANY($1::uuid[])',[ids])
  }});
}
