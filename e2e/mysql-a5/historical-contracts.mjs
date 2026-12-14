import assert from 'node:assert/strict';
import { A, B, call } from '../support/security-contract.mjs';

function fields(object, names) {
  for (const name of names.split(' ')) assert.ok(Object.hasOwn(object, name), 'Missing ' + name);
}

// IDs correspond to server/test/{templates,invoices}.e2e-spec.ts in e17c8fe.
// Use real authenticated HTTP requests, with no runtime dependency on server/.
export async function historicalContracts(url, alice, bob, results) {
  const templates = '/api/templates';
  const missing = '00000000-0000-0000-0000-000000000000';
  const invoice = (number, user = alice) =>
    call(url, user, 'GET', '/api/invoices/f1000000-0000-0000-0000-00000000000' + number + '/data');
  async function test(id, run) {
    try {
      await run();
      results[id] = 'passed';
    } catch (error) {
      results[id] = 'failed';
      throw new Error(id + ': ' + error.message, { cause: error });
    }
  }

  const payload = {
    nombre: 'Test Template E2E', company_id: A, descripcion: 'Created by e2e test',
    template_json: { documentType: 'A4', template: { sections: {}, elements: [] } }
  };
  let original, copy;
  // Populate the catalog before T01 so its item assertions always execute.
  await test('T02', async () => {
    original = await call(url, alice, 'POST', templates, payload, 201);
    assert.ok(original.id);
    assert.equal(original.nombre, payload.nombre);
    assert.equal(original.company_id, A);
    assert.equal(original.version, 1);
    assert.deepEqual(original.template_json, payload.template_json);
  });
  const route = templates + '/' + original.id;
  await test('T01', async () => {
    const list = await call(url, alice, 'GET', templates + '?companyId=' + A);
    assert.ok(Array.isArray(list) && list.some(t => t.id === original.id));
    for (const t of list) {
      fields(t, 'id nombre company_id');
      assert.equal(t.company_id, A);
    }
  });
  await test('T03', async () => {
    const row = await call(url, alice, 'GET', route);
    assert.equal(row.id, original.id);
    assert.equal(row.nombre, payload.nombre);
    assert.equal(row.descripcion, payload.descripcion);
  });
  await test('T04', async () => {
    const changes = { nombre: 'Test Template E2E Updated', descripcion: 'Updated desc' };
    const row = await call(url, alice, 'PUT', route, changes);
    assert.equal(row.nombre, changes.nombre);
    assert.equal(row.descripcion, changes.descripcion);
    assert.equal(row.version, 2);
  });
  await test('T05', async () => {
    const design = { documentType: 'A4', template: {
      sections: { header: { height: 40 } }, elements: [{ id: 'el-1', type: 'text', content: 'Hello' }]
    } };
    const row = await call(url, alice, 'PUT', route + '/design', { template_json: design });
    assert.deepEqual(row.template_json, design);
    assert.equal(row.version, 3);
  });
  await test('T06', async () => {
    copy = await call(url, alice, 'POST', route + '/duplicate', undefined, 201);
    assert.ok(copy.id && copy.id !== original.id);
    assert.ok(copy.nombre.includes('(copia)'));
    assert.equal(copy.version, 1);
    assert.equal(copy.company_id, A);
  });
  await test('T07', async () => {
    await call(url, alice, 'DELETE', route);
    await call(url, alice, 'GET', route, undefined, 404);
  });
  await test('T08', () => call(url, alice, 'DELETE', templates + '/' + copy.id));
  await test('T09', () => call(url, alice, 'GET', templates + '/' + missing, undefined, 404));

  await test('I01', async () => {
    const rows = await call(url, alice, 'GET', '/api/invoices?companyId=' + A);
    assert.ok(Array.isArray(rows) && rows.length >= 3);
    fields(rows[0], 'id serie numero fecha total');
  });
  await test('I02', async () => {
    const rows = await call(url, bob, 'GET', '/api/invoices?companyId=' + B);
    assert.ok(Array.isArray(rows) && rows.length >= 1);
  });
  await test('I03', async () => {
    const d = await invoice(1);
    fields(d, 'invoice invoiceLines company Moneda Contacto Articulos Impuestos Subtotal Total');
    fields(d.invoice, 'Tipo Numero Fecha Empresa');
    fields(d.invoice.Tipo, 'Nombre');
    fields(d.invoice.Numero, 'Serie Numero');
    fields(d.company, 'Nombre RUT');
    assert.equal(d.company.Nombre, 'Soluciones Tech S.A.');
    assert.equal(d.Moneda.ISO4217, 'UYU');
    assert.equal(d.Moneda.Simbolo, '$');
    assert.equal(d.hasContacto, false);
    assert.equal(d.Contacto.GuardarComo, '');
    assert.ok(Array.isArray(d.invoiceLines) && d.invoiceLines.length > 0);
    fields(d.invoiceLines[0], 'Articulo Cantidad PrecioUnitario SubTotal');
    fields(d.invoiceLines[0].Articulo, 'Codigo Nombre');
    assert.ok(Array.isArray(d.Impuestos) && d.Impuestos.length > 0);
    fields(d.Impuestos[0], 'Nombre Valor');
    assert.equal(typeof d.Subtotal, 'number');
    assert.equal(typeof d.Total, 'number');
    assert.ok(d.Total > 0);
    for (const key of ['isCFE','isConsumoFinal','isImpIncluidos','hasDtoGlobal','hasRedondeo'])
      assert.equal(typeof d[key], 'boolean');
  });
  await test('I04', async () => {
    const d = await invoice(2);
    assert.equal(d.hasContacto, true);
    assert.ok(d.Contacto.GuardarComo);
    assert.ok(d.invoiceLines.length >= 4);
    assert.equal(d.invoice.Tipo.Clasificacion.OperaContado, false);
  });
  await test('I05', async () => {
    const d = await invoice(3);
    assert.equal(d.hasDtoGlobal, true);
    assert.ok(d.invoice.PorcentajeDescGlobal > 0);
    assert.ok(d.MontoDtoGlobal > 0);
  });
  await test('I06', async () => {
    const d = await invoice(5);
    assert.equal(d.Moneda.ISO4217, 'USD');
    assert.equal(d.Moneda.Simbolo, 'US$');
    assert.ok(d.invoice.TipoCambio > 1);
    assert.equal(d.hasRedondeo, true);
    assert.notEqual(d.Redondeo, 0);
  });
  await test('I07', async () => {
    const d = await invoice(4, bob);
    assert.equal(d.company.Nombre, 'Distribuidora del Este S.R.L.');
    assert.ok(d.company.RUT);
  });
  await test('I08', () => call(url, alice, 'GET', '/api/invoices/' + missing + '/data', undefined, 404));
  await test('I09', async () => {
    const d = await invoice(2);
    fields(d, 'invoice invoiceLines company Moneda Contacto CFE Articulos Impuestos SubtotalesDesglosados Subtotal Total Redondeo MontoDtoGlobal isCFE isConsumoFinal isImpIncluidos hasContacto hasDtoGlobal hasRedondeo logoBase64 QRBase64');
    fields(d.invoice, 'Tipo Numero Fecha Comentario TipoCambio PorcentajeDescGlobal DireccionFactura Empresa Sucursal');
    fields(d.invoice.Numero, 'Serie Numero CAEIdentificador CAEDesde CAEHasta CAEFechaVto');
  });
  assert.equal(Object.keys(results).length, 18);
}
