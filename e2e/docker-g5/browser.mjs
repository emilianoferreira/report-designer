import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkGuidedEFacturaA4 } from '../report-guided-a4.mjs';
import { checkGuidedETicket80 } from '../report-guided-ticket.mjs';

const origin = 'http://127.0.0.1:' + Number(process.env.HTTP_PORT);
const user = JSON.parse(readFileSync(0, 'utf8'));
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  page.on('dialog', dialog => dialog.accept());
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin + '/templates');
  await page.locator('input[type=email]').fill(user.email);
  await page.locator('input[type=password]').fill(user.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('navigation', {name:'Sesi\u00f3n'})).toBeVisible();
  await expect(page).toHaveURL(origin + '/templates');
  await checkGuidedEFacturaA4(page, origin);
  await checkGuidedETicket80(page, origin);
  assert.deepEqual(errors, []);
  console.log('PASS Angular login, guided A4 and ticket 80 on Docker');
} finally {
  await browser.close();
}
