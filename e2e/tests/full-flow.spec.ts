import { test, expect, Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const headers = { 'X-CSRF-Token': process.env['FLOW_CSRF']! };

async function openDesigner(page: Page) {
  const data = JSON.parse(readFileSync('e2e/stage0/fixtures/report-a4.json', 'utf8'));
  const response = await page.request.post('/api/templates', { headers, data });
  expect(response.status()).toBe(201);
  const created = await response.json();
  await page.goto('/designer/' + created.id);
  await expect(page.locator('app-design-canvas')).toBeVisible();
  return created.id;
}

test.describe('Template Management Flow', () => {
  test('should load the template list page', async ({ page }) => {
    await page.goto('/templates');
    await expect(page).toHaveURL(/\/templates/);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
  });

  test('should create a new template', async ({ page }) => {
    await page.goto('/templates');
    await expect(page.getByText('Cargando moldes…', {exact:true})).toBeHidden();
    await page.getByRole('button', {name:'+ Nuevo molde', exact:true}).click();
    const name = 'E2E ' + Date.now();
    await page.getByRole('textbox', {name:'Nombre', exact:true}).fill(name);
    await page.locator('#report-start').selectOption('example');
    const response = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/templates'));
    await page.getByRole('button', {name:'Crear molde', exact:true}).click();
    const result = await response;
    expect(result.status()).toBe(201);
    const created = await result.json();
    expect(created.nombre).toBe(name);
    await expect(page).toHaveURL('/designer/' + created.id);
  });

  test('should open the designer for a template', async ({ page }) => {
    const id = await openDesigner(page);
    await expect(page).toHaveURL('/designer/' + id);
  });

  test('should show toolbox with categories', async ({ page }) => {
    await openDesigner(page);
    const toolbox = page.locator('app-toolbox');
    await expect(toolbox.getByRole('button', {name:'Texto', exact:true})).toBeVisible();
    await expect(toolbox.locator('.category-label').first()).toBeVisible();
  });

  test('should toggle preview mode', async ({ page }) => {
    await openDesigner(page);
    await page.getByRole('button', {name:'Vista Previa', exact:true}).click();
    await expect(page.frameLocator('iframe').locator('body')).toContainText(/\S/);
  });

  test('should save template design', async ({ page }) => {
    const id = await openDesigner(page);
    const elements = page.locator('.element-wrapper');
    const count = await elements.count();
    expect(count).toBeGreaterThan(0);
    await elements.first().click();
    await page.keyboard.press('Delete');
    const saved = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().endsWith(id + '/design'));
    await page.getByRole('button', {name:'Guardar', exact:true}).click();
    expect((await saved).status()).toBe(200);
    await page.reload();
    await expect(elements).toHaveCount(count - 1);
  });
});

test.describe('API Integration', () => {

  test('should load invoice list from API', async ({ page }) => {
    const response = await page.request.get('/api/invoices?companyId=c1000000-0000-0000-0000-000000000001');
    expect(response.ok()).toBe(true);

    const invoices = await response.json();
    expect(Array.isArray(invoices)).toBe(true);
    expect(invoices.length).toBeGreaterThan(0);
  });

  test('should load invoice data for preview', async ({ page }) => {
    const response = await page.request.get('/api/invoices/f1000000-0000-0000-0000-000000000001/data');
    expect(response.ok()).toBe(true);

    const data = await response.json();
    expect(data).toHaveProperty('invoice');
    expect(data).toHaveProperty('invoiceLines');
    expect(data).toHaveProperty('company');
    expect(data).toHaveProperty('Total');
    expect(data.company.Nombre).toBeTruthy();
  });

  test('should load template list from API', async ({ page }) => {
    const response = await page.request.get('/api/templates?companyId=c1000000-0000-0000-0000-000000000001');
    expect(response.ok()).toBe(true);

    const templates = await response.json();
    expect(Array.isArray(templates)).toBe(true);
  });

  test('should CRUD a template via API', async ({ page }) => {
    // Create
    const createRes = await page.request.post('/api/templates', {
      headers,
      data: {
        nombre: `PW Test ${Date.now()}`,
        company_id: 'c1000000-0000-0000-0000-000000000001',
        template_json: { test: true },
      },
    });
    expect(createRes.ok()).toBe(true);
    const created = await createRes.json();
    expect(created.id).toBeTruthy();

    // Read
    const readRes = await page.request.get(`/api/templates/${created.id}`);
    expect(readRes.ok()).toBe(true);
    const read = await readRes.json();
    expect(read.nombre).toContain('PW Test');

    // Update
    const updateRes = await page.request.put(`/api/templates/${created.id}`, {
      headers,
      data: { nombre: 'PW Updated' },
    });
    expect(updateRes.ok()).toBe(true);

    // Delete
    const deleteRes = await page.request.delete(`/api/templates/${created.id}`, {headers});
    expect(deleteRes.ok()).toBe(true);

    // Verify deleted
    const verifyRes = await page.request.get(`/api/templates/${created.id}`);
    expect(verifyRes.status()).toBe(404);
  });
});
