import { spawn } from 'node:child_process';
import { runA5 } from '../mysql-a5/run.mjs';
import { checkBrowser } from '../mysql-a4/browser.mjs';
import { B } from '../support/security-contract.mjs';

// Use the A5 data and the real Angular login. Never reuse a developer's servers.
await runA5({ verify: ({ mysql, directory }) => checkBrowser({
  root: process.cwd(), url: mysql.urls[0], user: mysql.users.multi, company: B, directory,
  async exercise({page, origin}) {
    const session = await page.evaluate(() => fetch('/api/auth/session').then(r => r.json()));
    const state = await page.context().storageState();
    await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['node_modules/@playwright/test/cli.js', 'test',
        '--config', 'e2e/playwright.config.ts', ...process.argv.slice(2)], {
        stdio: 'inherit', windowsHide: true, env: {...process.env,
          FLOW_ORIGIN: origin, FLOW_STATE: JSON.stringify(state), FLOW_CSRF: session.csrf_token,
          FLOW_OUTPUT: directory + '/full-flow'}
      });
      child.on('error', reject);
      child.on('exit', code => code === 0 ? resolve() : reject(new Error('Full flow failed: ' + code)));
    });
  }
}) });
