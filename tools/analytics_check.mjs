#!/usr/bin/env node
/* Visits count only once a person touches the page (2026-12-10): a scraper that loads the app,
   even with a route in the URL, sends nothing; a script-made event sends nothing; a real tap
   sends the visit and the app events queued before it, once each.

       node tools/analytics_check.mjs

   Headless Chrome on 127.0.0.1; gc.zgo.at, Overpass and Nominatim are NOTFOUND, and count.js
   is stood in for by a recorder on window.goatcounter. Exit code = failing cases. */
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
// count.js "arrives": the page's own settings object gains a count() that records its calls.
const REC = `(function arm() { if (!window.goatcounter) return setTimeout(arm, 20); window.__gc = [];
  window.goatcounter.count = o => window.__gc.push(o ? o.path : 'pageview'); })();`;
const GOT = `JSON.stringify(window.__gc || null)`;

const CASES = [
  // The app with a search in the URL (a search-chain event at boot), never touched: nothing sent.
  ['app, untouched', '/?nosw=1&q=ihop', async (ev) => { await sleep(2500); const g = JSON.parse(await ev(GOT));
    return g && g.length === 0 ? '' : `sent ${JSON.stringify(g)} with no person on the page`; }],
  // A script-made pointerdown is not a person.
  ['app, synthetic event', '/?nosw=1&q=ihop', async (ev) => { await sleep(2000);
    await ev(`document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), 1`); await sleep(400);
    const g = JSON.parse(await ev(GOT)); return g && g.length === 0 ? '' : `a script-made event sent ${JSON.stringify(g)}`; }],
  // A real tap: the visit, then the queued boot event, once.
  ['app, real tap', '/?nosw=1&q=ihop', async (ev, tap) => { await sleep(2000); await tap(); await tap(); await sleep(600);
    const g = JSON.parse(await ev(GOT)) || [];
    return g[0] === 'pageview' && g.filter(x => x === 'pageview').length === 1 && g.some(x => /^e-/.test(x)) ? '' : `after a tap: ${JSON.stringify(g)}`; }],
  // A generated guide page: the same rule.
  ['guide page, untouched then tapped', '/trip/los-angeles-to-las-vegas/', async (ev, tap) => { await sleep(1200);
    const a = JSON.parse(await ev(GOT)); await tap(); await sleep(400); const b = JSON.parse(await ev(GOT));
    return a && a.length === 0 && b && b.length === 1 && b[0] === 'pageview' ? '' : `guide: before ${JSON.stringify(a)}, after ${JSON.stringify(b)}`; }],
];

async function main() {
  if (!CHROME) { console.log('SKIP: Chrome not found'); return 0; }
  const srv = spawn('python3', ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1'], { cwd: ROOT });
  const port = await new Promise((res, rej) => { const hit = d => { const m = String(d).match(/port (\d+)/); if (m) res(+m[1]); };
    srv.stdout.on('data', hit); srv.stderr.on('data', hit); setTimeout(() => rej(new Error('server did not start')), 8000); });
  const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'cc-gc-'))}`, '--no-first-run',
    '--host-resolver-rules=MAP *overpass* ~NOTFOUND, MAP overpass-api.de ~NOTFOUND, MAP nominatim.openstreetmap.org ~NOTFOUND, MAP gc.zgo.at ~NOTFOUND, MAP *.goatcounter.com ~NOTFOUND', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => { ch.stderr.on('data', d => { const m = String(d).match(/DevTools listening on (ws:\/\/\S+)/); if (m) res(m[1]); });
    setTimeout(() => rej(new Error('chrome did not start')), 15000); });
  const ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  let fails = 0;
  for (const [name, path, run] of CASES) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId: S } = await send('Target.attachToTarget', { targetId, flatten: true });
    const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }, S);
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result.value; };
    // A real (trusted) tap in an empty corner of the page.
    const tap = async () => { for (const type of ['mousePressed', 'mouseReleased'])
      await send('Input.dispatchMouseEvent', { type, x: 5, y: 300, button: 'left', clickCount: 1 }, S); };
    let why = '';
    try {
      await send('Page.enable', {}, S); await send('Runtime.enable', {}, S);
      await send('Emulation.setFocusEmulationEnabled', { enabled: true }, S);
      await send('Page.addScriptToEvaluateOnNewDocument', { source: REC + `if (!sessionStorage.__s) { sessionStorage.__s = 1; localStorage.clear(); localStorage.setItem('cc_hero', '0'); }` }, S);
      await send('Page.navigate', { url: `http://127.0.0.1:${port}${path}` }, S);
      for (let i = 0; i < 100; i++) { await sleep(100); if (await ev(`document.readyState === 'complete'`).catch(() => false)) break; }
      why = await run(ev, tap);
    } catch (e) { why = 'error: ' + e.message; }
    await send('Target.closeTarget', { targetId }); await send('Target.disposeBrowserContext', { browserContextId });
    if (why) { fails++; console.log(`FAIL  ${name}\n        ${why}`); } else console.log(`ok    ${name}`);
  }
  ws.close(); ch.kill(); srv.kill();
  console.log(fails ? `analytics: ${fails}/${CASES.length} cases fail` : `analytics: ${CASES.length}/${CASES.length} cases pass`);
  return fails;
}
main().then(n => process.exit(n), e => { console.error(e); process.exit(99); });
