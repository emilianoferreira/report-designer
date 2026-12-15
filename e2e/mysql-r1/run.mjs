import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { runMySql } from '../mysql-a4/run.mjs';
import { checkBrowser } from '../mysql-a4/browser.mjs';
import { seedReference } from '../mysql-a5/seed.mjs';
import { B } from '../support/security-contract.mjs';

const reference = JSON.parse(await readFile(new URL('../mysql-a5/reference.json', import.meta.url)));
await runMySql({ wslLoopback: true, invoiceTimeZone: "UTC", async verify(mysql) {
  await seedReference(mysql, reference);
  const marker = randomBytes(24).toString('hex');
  await mysql.sql(`CREATE TABLE r1_guard (run_id CHAR(48) PRIMARY KEY);
    INSERT INTO r1_guard VALUES ('${marker}');`);
  await checkBrowser({ root: process.cwd(), url: mysql.urls[0], user: mysql.users.multi,
    company: B, directory: mysql.directory, async exercise({ page, origin }) {
      const session = await page.evaluate(() => fetch('/api/auth/session').then(r => r.json()));
      const state = await page.context().storageState();
      await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, ['node_modules/@playwright/test/cli.js', 'test',
          '--config', 'e2e/mysql-r1/playwright.config.ts'], {
          stdio: 'inherit', windowsHide: true, env: { ...process.env,
            FLOW_ORIGIN: origin, FLOW_STATE: JSON.stringify(state), FLOW_CSRF: session.csrf_token,
            FLOW_USERS: JSON.stringify(mysql.users), FLOW_OUTPUT: mysql.directory + '/historical',
            FLOW_DATABASE: mysql.database, FLOW_MARKER: marker }
        });
        child.on('error', reject);
        child.on('exit', code => code === 0 ? resolve() : reject(new Error('Historical suite failed: ' + code)));
      });
    }
  });
} });
