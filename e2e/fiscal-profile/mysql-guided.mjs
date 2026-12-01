import assert from 'node:assert/strict';
import { runMySql } from '../mysql-a4/run.mjs';
import { checkBrowser } from '../mysql-a4/browser.mjs';
import { B } from '../stage8/check-security.mjs';
import { checkFiscalServer } from '../report-fiscal-server.mjs';
import { checkGuidedEFacturaA4 } from '../report-guided-a4.mjs';
import { checkGuidedETicket80 } from '../report-guided-ticket.mjs';

const report = await runMySql({ verify: async ({ urls, users, directory }) => {
  await checkFiscalServer(urls[1], users.viewer);
  await checkBrowser({ root: process.cwd(), url: urls[1], user: users.multi, company: B, directory,
    exercise: async ({ page, origin }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await checkGuidedEFacturaA4(page, origin);
      await checkGuidedETicket80(page, origin);
      assert.deepEqual(errors, []);
    }
  });
} });
assert.ok(report.passed, 'MySQL guided integration');
console.log('T-MY / T-FIX OK · MySQL ' + report.server + ' · Angular + ASP.NET · A4 + 80 mm');
