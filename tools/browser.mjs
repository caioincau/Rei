// Finds Playwright and starts a browser for the checks of the page.
import { existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';

export const address = process.env.GAME ?? 'http://localhost:8123/';

const npx = `${homedir()}/.npm/_npx`;
const kept = [import.meta.url, ...(existsSync(npx) ? readdirSync(npx).map((name) => `${npx}/${name}/node_modules/`) : [])];
const playwright = kept.map((from) => { try { return createRequire(from)('playwright-core'); } catch { return null; } }).find(Boolean);
if (!playwright) throw new Error('Playwright is not there: run "npx -y playwright-core --version" once');

/** `kind`: chrome, the installed one, or webkit, Safari's engine. */
export async function browser(kind = 'chrome', options = {}) {
  if (kind === 'chrome') return playwright.chromium.launch({ channel: 'chrome', ...options });
  const cache = `${homedir()}/Library/Caches/ms-playwright`;
  const [newest] = readdirSync(cache).filter((name) => name.startsWith('webkit')).sort().reverse();
  return playwright.webkit.launch({ executablePath: `${cache}/${newest}/pw_run.sh`, ...options });
}
