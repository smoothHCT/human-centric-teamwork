// Playwright from wherever this computer has it.
import { createRequire } from 'node:module';

export function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const from of ['playwright', '/opt/node-tools/node_modules/playwright']) {
    try {
      return require(from);
    } catch { /* the next */ }
  }
  throw new Error('Playwright fehlt: npm install playwright');
}
