#!/usr/bin/env node
/* Offline for real (BUG-C02): the server is STOPPED, not emulated. CDP's offline flag does not
   reach a service worker's own fetches, so it passed while the real thing failed: a guide page
   never opened before showed the app stuck on "data.js failed to load".

       node tools/offline_check.mjs

   Serves this folder on 127.0.0.1, opens the app once so the worker installs and controls the
   page, kills the server, then opens guide pages never visited. Each must reach the working app.
   Overpass, Nominatim and OSRM are NXDOMAIN. Exit code is the number of failing pages. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find(p => existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
// [guide page, what the app must have been asked]
const PAGES = [['/trip/atlanta-to-nashville/', 'atlanta to nashville'], ['/near/ihop/', 'ihop'], ['/in/austin-tx/', 'austin tx']];

async function main() {
  if (!CHROME) { console.log('SKIP: Chrome not found'); return 0; }
  const srv = spawn('python3', ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1'], { cwd: ROOT });
  const port = await new Promise((res, rej) => { const hit = d => { const m = String(d).match(/port (\d+)/); if (m) res(+m[1]); };
    srv.stdout.on('data', hit); srv.stderr.on('data', hit); setTimeout(() => rej(new Error('server did not start')), 8000); });
  const prof = mkdtempSync(join(tmpdir(), 'cc-offline-'));
  const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--host-resolver-rules=MAP *overpass* ~NOTFOUND, MAP overpass-api.de ~NOTFOUND, MAP nominatim.openstreetmap.org ~NOTFOUND, MAP router.project-osrm.org ~NOTFOUND', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => { ch.stderr.on('data', d => { const m = String(d).match(/DevTools listening on (ws:\/\/\S+)/); if (m) res(m[1]); });
    setTimeout(() => rej(new Error('chrome did not start')), 15000); });
  const ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId: S } = await send('Target.attachToTarget', { targetId, flatten: true });
  const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }, S);
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text); return r.result.value; };
  await send('Page.enable', {}, S); await send('Runtime.enable', {}, S);
  await send('Emulation.setTimezoneOverride', { timezoneId: 'America/Los_Angeles' }, S);
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `navigator.geolocation.getCurrentPosition = (ok, er) => setTimeout(() => er && er({ code: 1, message: 'denied', PERMISSION_DENIED: 1 }), 5);` }, S);
  const origin = `http://127.0.0.1:${port}`;
  let fails = 0;
  const booted = async () => { for (let i = 0; i < 150; i++) { await sleep(100);
    if (await ev(`!!window.PITSTOP_DATA && typeof window.__ccState === 'function' && window.__ccState().ready`).catch(() => false)) return true; } return false; };
  // Online: the worker installs, and a reload puts the page under it (data.js then cached too).
  await send('Page.navigate', { url: origin + '/' }, S);
  await booted();
  for (let i = 0; i < 100 && !(await ev(`navigator.serviceWorker && navigator.serviceWorker.ready.then(r => !!r.active)`).catch(() => false)); i++) await sleep(100);
  await send('Page.reload', {}, S); await booted();
  const ctl = await ev(`!!navigator.serviceWorker.controller`).catch(() => false);
  if (!ctl) { console.log('FAIL  the service worker never controlled the page'); fails++; }
  srv.kill('SIGKILL'); await sleep(500);
  const down = await fetch(origin + '/').then(() => false, () => true);
  if (!down) { console.log('FAIL  the server is still answering'); fails++; }
  for (const [path, q] of PAGES) {
    const why = [];
    try {
      await send('Page.navigate', { url: origin + path }, S);
      await sleep(600);
      if (!(await booted())) why.push('the app never booted');
      const st = await ev(`({ path: location.pathname, box: document.getElementById('placeIn').value,
        stuck: /failed to load/.test(document.body.innerText) })`);
      if (st.path !== '/') why.push(`still at ${st.path}`);
      if (st.stuck) why.push('"data.js failed to load"');
      if (st.box !== q) why.push(`asked "${st.box}", want "${q}"`);
    } catch (e) { why.push('error: ' + e.message); }
    if (why.length) { fails++; console.log(`FAIL  ${path}\n        ${why.join('; ')}`); } else console.log(`ok    ${path} -> the app, asking "${q}"`);
  }
  ws.close(); ch.kill();
  await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch (e) { /* Chrome still closing */ }
  console.log(fails ? `offline: ${fails} failing` : `offline: ${PAGES.length}/${PAGES.length} guide pages reach the app`);
  return fails;
}
main().then(n => process.exit(n), e => { console.error(e); process.exit(99); });
