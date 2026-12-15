import { test as base, expect, APIRequestContext, APIResponse } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const Ajv = require('ajv');
const document = JSON.parse(readFileSync(path.resolve(__dirname, '../../contracts/openapi.json'), 'utf8'));
const ajv = new Ajv({ strict: false, allErrors: true });
ajv.addSchema(document, 'urn:report-designer:api');

export const COMPANY_1 = 'c1000000-0000-0000-0000-000000000001';
export const COMPANY_2 = 'c1000000-0000-0000-0000-000000000002';
export const MISSING = '00000000-0000-0000-0000-000000000000';
export const invoiceId = (number: number) => `f1000000-0000-0000-0000-${String(number).padStart(12, '0')}`;

export function fixture(name: string): any {
  return JSON.parse(readFileSync(path.join(__dirname, '../stage0/fixtures', `${name}.json`), 'utf8'));
}

function docker(args: string[], input?: string) {
  const wsl = process.platform === 'win32';
  return execFileSync(wsl ? 'wsl' : 'docker', wsl ? ['-u','root','--exec','docker',...args] : args,
    { input, encoding: 'utf8', windowsHide: true }).trim();
}

function isolatedDatabase() {
  const { FLOW_DATABASE: database, FLOW_MARKER: marker } = process.env;
  if (!database || !/^a4_[a-f0-9]{32}$/.test(database) || !marker || !/^[a-f0-9]{48}$/.test(marker))
    throw new Error('Missing isolated A4 run');
  const name = database.replace('_','-');
  expect(docker(['inspect','--format','{{index .Config.Labels "a4.owner"}}',name])).toBe(database.slice(3));
  function sql(query: string, ...values: string[]) {
    const parts = query.split('?');
    expect(parts.length).toBe(values.length + 1);
    const statement = values.reduce((out,v,i) =>
      out + "CONVERT(0x" + Buffer.from(v).toString('hex') + " USING utf8mb4)" + parts[i+1], parts[0]);
    return docker(['exec','-i',name,'sh','-ec',
      'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot --protocol=TCP --ssl-mode=REQUIRED --default-character-set=utf8mb4 -BrN "$MYSQL_DATABASE"'], statement);
  }
  expect(sql('SELECT DATABASE(),run_id FROM r1_guard')).toBe(database + '\t' + marker);
  return {
    sql,
    template(id: string) {
      const result = sql('SELECT version,HEX(template_json) FROM report_templates WHERE id=?', id);
      const [version, hex] = result.split('\t');
      return {version: Number(version), template_json: JSON.parse(Buffer.from(hex,'hex').toString('utf8'))};
    },
    assertInvoice(id: string, data: any) {
      // The historical SQL projection is frozen independently of the .NET builder.
      const frozen = JSON.parse(readFileSync(path.join(__dirname,'../mysql-a5/evidence',id+'.json'),'utf8'));
      // A5 used Montevideo. The original stage 0 reference and this API use UTC.
      const utc = sql("SELECT DATE_FORMAT(fecha,'%Y-%m-%dT%H:%i:%s+00:00') FROM invoices WHERE id=?",id);
      expect(Date.parse(utc)).toBe(Date.parse(frozen.postgres.invoice.Fecha));
      expect(data).toEqual({...frozen.postgres,invoice:{...frozen.postgres.invoice,Fecha:utc}});
      const row = sql('SELECT id,company_id,numero,(SELECT COUNT(*) FROM invoice_lines WHERE invoice_id=i.id) FROM invoices i WHERE id=?',id);
      const reference = require('../mysql-a5/reference.json').tables.invoices.find((r: any) => r.id === id);
      expect(row).toBe([id,reference.company_id,reference.numero,data.invoiceLines.length].join('\t'));
    }
  };
}

export const test = base.extend<{ api: APIRequestContext; otherApi: APIRequestContext; db: ReturnType<typeof isolatedDatabase> }>({
  api: async ({ playwright }, use) => {
    const api = await playwright.request.newContext({ baseURL: process.env['FLOW_ORIGIN'],
      storageState: JSON.parse(process.env['FLOW_STATE']!),
      extraHTTPHeaders: { 'X-CSRF-Token': process.env['FLOW_CSRF']! } });
    try { await use(api); } finally { await api.dispose(); }
  },
  otherApi: async ({ playwright }, use) => {
    // A login revokes any session sent with it. Never inherit the editor cookie here.
    const auth = await playwright.request.newContext({ baseURL: process.env['FLOW_ORIGIN'],
      storageState: {cookies:[],origins:[]} });
    try {
      const response = await auth.post('/api/auth/login',{data: JSON.parse(process.env['FLOW_USERS']!).bob,
        headers:{'X-CSRF-Token':'login'}});
      expect(response.status()).toBe(200);
      const api = await playwright.request.newContext({baseURL:process.env['FLOW_ORIGIN'],
        storageState:await auth.storageState(),extraHTTPHeaders:{'X-CSRF-Token':(await response.json()).csrf_token}});
      try { await use(api); } finally { await api.dispose(); }
    } finally { await auth.dispose(); }
  },
  db: [async ({}, use) => { await use(isolatedDatabase()); }, {auto:true}]
});
export { expect };

function resolveRef(value: any): any {
  if (!value?.$ref) return value;
  return value.$ref.slice(2).split('/').reduce((current: any, key: string) => current[key], document);
}

export async function responseContract(response: APIResponse, route: string, method: string, status: number): Promise<any> {
  expect(response.status(), `${method.toUpperCase()} ${route}: ${await response.text()}`).toBe(status);
  const definition = resolveRef(document.paths[route][method].responses[String(status)]);
  expect(definition, `Missing documented response: ${method} ${route} ${status}`).toBeTruthy();
  if (!definition.content) {
    expect(await response.text()).toBe('');
    return undefined;
  }
  expect(response.headers()['content-type']).toMatch(/^application\/json\b/);
  const body = await response.json();
  const schema = definition.content['application/json'].schema;
  // Local references are resolved against the checked-in OpenAPI document.
  const validate = ajv.compile({ ...schema, ...(schema.$ref ? { $ref: `urn:report-designer:api${schema.$ref}` } : {}) ,
    ...(schema.items?.$ref ? { items: { $ref: `urn:report-designer:api${schema.items.$ref}` } } : {}) });
  expect(validate(body), JSON.stringify(validate.errors, null, 2)).toBe(true);
  return body;
}

export function stableJson(value: any): string {
  const sort = (input: any): any => Array.isArray(input) ? input.map(sort)
    : input && typeof input === 'object'
      ? Object.fromEntries(Object.keys(input).sort().map(key => [key, sort(input[key])]))
      : input;
  return JSON.stringify(sort(value), null, 2) + '\n';
}

export function normalizeTemplate(row: any): any {
  expect(row.id).toMatch(/^[0-9a-f]{8}-[0-9a-f-]{27}$/);
  for (const key of ['created_at', 'updated_at']) {
    expect(row[key]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  }
  // Only server-generated row identity/timestamps vary. Nested document fields are untouched.
  return { ...row, id: '<generated-uuid>', created_at: '<generated-utc>', updated_at: '<generated-utc>' };
}

export async function createTemplate(api: APIRequestContext, name: string, suffix = ''): Promise<any> {
  const payload = fixture(name);
  payload.nombre += suffix;
  return responseContract(await api.post('/api/templates', { data: payload }), '/api/templates', 'post', 201);
}

export async function deleteTemplate(api: APIRequestContext, id: string): Promise<void> {
  await responseContract(await api.delete(`/api/templates/${id}`), '/api/templates/{id}', 'delete', 200);
}

export async function assertStored(db: ReturnType<typeof isolatedDatabase>, api: APIRequestContext, id: string, expected: any) {
  const row = await db.template(id);
  expect(row?.template_json).toEqual(expected);
  const read = await responseContract(await api.get(`/api/templates/${id}`), '/api/templates/{id}', 'get', 200);
  expect(read.template_json).toEqual(expected);
}
