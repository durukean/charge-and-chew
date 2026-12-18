#!/usr/bin/env node
/* The map and the list after the 2026-12-18 speed audit, in the real app, offline.

       node tools/map_check.mjs [part of a case name]

   1. A charger the filters hide is neither painted nor tappable.
   2. A zoom that changes the clusters restyles the map without rebuilding the list.
   3. The list's first rows come with the tap and the rest follow: all of them, once each, in
      order, with working stars and taps; a newer list stops an older one's rows.
   4. html.nogap (browsers without flex gap) keeps chips and rows apart.
   Exit code = failing cases. */
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TRIPS = Object.values(JSON.parse(readFileSync(join(ROOT, 'data', 'trips.json'), 'utf8')));
const STATE = {};
const until = async (T, x, what) => { for (let i = 0; i < 150; i++) { if (await T.ev(x).catch(() => false)) return; await sleep(100); } throw new Error('never happened: ' + what); };
const IDS = `[...document.querySelectorAll('#list .row')].map(r => +r.dataset.id)`;
const LA = '/?nosw=1&at=34.05,-118.24&r=25';

const CASES = [
  ['hidden chargers are not painted or tappable', async T => {
    await T.open(LA + '&chain=IHOP'); await until(T, `document.querySelectorAll('#list .row').length > 0 && __ccMap.getZoom() > 7`, 'the IHOP list');
    await sleep(600);
    const r = await T.ev(`(async () => { const m = __ccMap; let cv; m.eachLayer(l => { if (l._drawFirst) cv = l; });
      const all = Object.values(cv._layers).filter(l => l._sid != null), hid = all.filter(l => l.options.hid), vis = all.filter(l => !l.options.hid);
      const at = l => l._containsPoint(l._point), arcs = [], real = cv._ctx.arc; cv._ctx.arc = function () { arcs.push(1); return real.apply(this, arguments); };
      cv._redrawBounds = null; cv._redraw(); delete cv._ctx.arc;
      return { hid: hid.length, hidTap: hid.filter(at).length, vis: vis.length, visTap: vis.filter(at).length, arcs: arcs.length }; })()`);
    if (r.hid < 5000) return `only ${r.hid} chargers hidden around Los Angeles`;
    if (r.hidTap) return `${r.hidTap} hidden chargers take a tap`;
    if (!r.vis || r.visTap !== r.vis) return `shown chargers that take no tap: ${JSON.stringify(r)}`;
    return r.arcs && r.arcs <= r.vis + 5 ? '' : `painted ${r.arcs} discs for ${r.vis} shown chargers`; }],
  ['zooming out to clusters keeps the list', async T => {
    await T.open(LA); await until(T, `document.querySelectorAll('#list .row').length === 300`, '300 rows'); await sleep(600);
    await T.ev(`document.querySelector('#list .row').__mine = 1; __ccMap.setZoom(5, { animate: false }); 0`); await sleep(500);
    const a = await T.ev(`({ same: document.querySelector('#list .row').__mine === 1, clus: document.querySelectorAll('.clus').length })`);
    if (!a.same) return 'the list was rebuilt by a zoom';
    if (!a.clus) return 'no cluster bubbles at zoom 5';
    await T.ev(`__ccMap.setZoom(10, { animate: false }); 0`); await sleep(500);
    const b = await T.ev(`(() => { let cv; __ccMap.eachLayer(l => { if (l._drawFirst) cv = l; }); return { clus: document.querySelectorAll('.clus').length, shown: Object.values(cv._layers).filter(l => l._sid != null && !l.options.hid).length }; })()`);
    return !b.clus && b.shown > 100 ? '' : `back at zoom 10: ${JSON.stringify(b)}`; }],
  ['the whole list arrives, in order, and works', async T => {
    await T.open(LA); await until(T, `document.querySelectorAll('#list .row').length === 300`, '300 rows');
    const ids = await T.ev(IDS); if (new Set(ids).size !== 300) return 'a stop is listed twice';
    if (!await T.ev(`document.querySelector('#list').lastElementChild.classList.contains('empty')`)) return 'the "Showing the first 300" line is not last';
    const far = ids[250];
    await T.ev(`(() => { const l = document.getElementById('list'); l.scrollTop = l.scrollHeight; })()`); await sleep(200);
    const top = await T.ev(`document.getElementById('list').scrollTop`);
    await T.ev(`document.querySelector('#list .row[data-id="${far}"] .star').click()`); await sleep(200);
    const g = await T.ev(`({ on: !!document.querySelector('#list .row[data-id="${far}"] .star.on'), top: document.getElementById('list').scrollTop, n: document.querySelectorAll('#list .row').length, pop: !!document.querySelector('.leaflet-popup') })`);
    if (!g.on || g.n !== 300) return `starring a late row: ${JSON.stringify(g)}`;
    if (Math.abs(g.top - top) > 400) return `starring a late row moved the list from ${top} to ${g.top}`;
    if (g.pop) return 'a star opened the stop';
    if (JSON.stringify(await T.ev(IDS)) !== JSON.stringify(ids)) return 'the order changed after a re-render';
    await T.ev(`document.querySelector('#list .row[data-id="${far}"] .rowname').click()`);
    await until(T, `!!document.querySelector('.leaflet-popup')`, 'the stop opened from a late row'); return ''; }],
  ['a newer list stops the older rows', async T => {
    await T.open(LA); await until(T, `document.querySelectorAll('#list .row').length === 300`, '300 rows');
    await T.ev(`(() => { const c = () => document.querySelector('#chips .chip[data-k]'); c().click(); c().click(); c().click(); })()`); await sleep(1200);
    const r = await T.ev(`({ ids: ${IDS}, title: document.getElementById('sheetTitle').textContent })`);
    if (new Set(r.ids).size !== r.ids.length) return 'rows doubled after three quick taps';
    const n = Math.min(300, parseInt(r.title.replace(/,/g, ''), 10));
    return r.ids.length === n ? '' : `${r.ids.length} rows under "${r.title}"`; }],
  ['older browsers keep the spacing', async T => {
    await T.open(LA + '&nogap=1'); await until(T, `document.querySelectorAll('#list .row').length > 20`, 'the list');
    const r = await T.ev(`(() => { const st = document.createElement('style'); st.textContent = '*{gap:0!important}'; document.head.append(st);
      const d = s => { const k = [...document.querySelector(s).children].filter(x => x.getBoundingClientRect().width).slice(0, 2).map(x => x.getBoundingClientRect()); return k.length < 2 ? 99 : Math.round(k[1].left - k[0].right); };
      return { chips: d('#catchips') , row: d('#list .row'), pill: d('.searchpill'), wide: document.documentElement.scrollWidth - innerWidth }; })()`);
    if (r.row < 10 || r.pill < 4) return `too close without gap: ${JSON.stringify(r)}`;
    return r.wide > 0 ? `the page is ${r.wide} px too wide` : ''; }]
];

async function main() {
  if (!CHROME) { console.log('SKIP: Chrome not found'); return 0; }
  const srv = spawn('python3', ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1'], { cwd: ROOT });
  const port = await new Promise((res, rej) => { const hit = d => { const m = String(d).match(/port (\d+)/); if (m) res(+m[1]); };
    srv.stdout.on('data', hit); srv.stderr.on('data', hit); setTimeout(() => rej(new Error('server did not start')), 8000); });
  const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'cc-map-'))}`, '--no-first-run',
    // overpass-api.de has banned this machine: no run may reach it.
    '--host-resolver-rules=MAP *overpass* ~NOTFOUND, MAP overpass-api.de ~NOTFOUND, MAP gc.zgo.at ~NOTFOUND, MAP *.goatcounter.com ~NOTFOUND', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => { ch.stderr.on('data', d => { const m = String(d).match(/DevTools listening on (ws:\/\/\S+)/); if (m) res(m[1]); });
    setTimeout(() => rej(new Error('chrome did not start')), 15000); });
  const ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map(); let onEvent = () => {};
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } else if (m.method) onEvent(m); };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  let fails = 0;
  const only = (process.argv[2] || '').toLowerCase();
  for (const [name, run] of CASES.filter(c => c[0].toLowerCase().includes(only))) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId: S } = await send('Target.attachToTarget', { targetId, flatten: true });
    const errors = [];
    onEvent = m => {
      if (m.sessionId !== S) return;
      if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
      if (m.method !== 'Fetch.requestPaused') return;
      const { requestId, request } = m.params, u = new URL(request.url);
      const reply = o => send('Fetch.fulfillRequest', { requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }],
        body: Buffer.from(JSON.stringify(o)).toString('base64') }, S).catch(() => {});
      if (u.hostname === '127.0.0.1') return send('Fetch.continueRequest', { requestId }, S).catch(() => {});
      if (u.hostname === 'router.project-osrm.org') {
        // The trip whose ends are nearest the asked ones.
        const [a, b] = u.pathname.split('/').pop().split(';').map(p => p.split(',').map(Number));
        const off = t => Math.hypot(t.alon - a[0], t.alat - a[1]) + Math.hypot(t.blon - b[0], t.blat - b[1]);
        const t = TRIPS.slice().sort((x, y) => off(x) - off(y))[0];
        return reply({ code: 'Ok', routes: [{ geometry: { type: 'LineString', coordinates: t.pts.map(([la, lo]) => [lo, la]) }, distance: t.mi * 1609.34, duration: t.hr * 3600 }] });
      }
      if (u.hostname === 'nominatim.openstreetmap.org' && u.pathname === '/search') {
        const q = (u.searchParams.get('q') || '').split(',')[0].trim().toLowerCase();
        for (const t of TRIPS) for (const [n, la, lo] of [[t.a, t.alat, t.alon], [t.b, t.blat, t.blon]]) if (n.split(',')[0].toLowerCase() === q)
          return reply([{ lat: String(la), lon: String(lo), class: 'boundary', type: 'administrative', importance: 0.8, display_name: `${n.split(',')[0]}, ${STATE[n.slice(-2)]}, United States`, address: { city: n.split(',')[0], state: STATE[n.slice(-2)], country_code: 'us' } }]);
        return reply([]);
      }
      send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }, S).catch(() => {});
    };
    const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }, S);
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text); return r.result.value; };
    let clockId = null;
    const T = { ev, tz: z => send('Emulation.setTimezoneOverride', { timezoneId: z }, S),
      clock: async source => { if (clockId) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: clockId }, S); clockId = (await send('Page.addScriptToEvaluateOnNewDocument', { source }, S)).identifier; },
      open: async (path, seed, geo) => {
        if (geo) { await send('Browser.grantPermissions', { permissions: ['geolocation'], origin: `http://127.0.0.1:${port}`, browserContextId });
          await send('Emulation.setGeolocationOverride', { latitude: geo[0], longitude: geo[1], accuracy: 20 }, S); }
        if (seed) { await send('Page.navigate', { url: `http://127.0.0.1:${port}/robots.txt` }, S); await sleep(150); await ev(seed); }
        await send('Page.navigate', { url: `http://127.0.0.1:${port}${path}` }, S);
        for (let i = 0; i < 100; i++) { await sleep(60); if (await ev(`document.readyState === 'complete' && !!window.PITSTOP_DATA`).catch(() => false)) break; }
      },
      plan: async () => { for (let i = 0; i < 100; i++) { if (await ev(`!!document.querySelector('.breaks')`).catch(() => false)) { await sleep(250); return; } await sleep(100); } throw new Error('no plan was drawn: ' + await ev(`location.href + ' / ' + (document.getElementById('routeInfo') || {}).textContent`)); } };
    let why = '';
    try {
      await send('Page.enable', {}, S); await send('Runtime.enable', {}, S); await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, S);
      await send('Emulation.setFocusEmulationEnabled', { enabled: true }, S);
      await send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true }, S);
      await send("Page.navigate", { url: `http://127.0.0.1:${port}/robots.txt` }, S); await sleep(250); await ev(`localStorage.clear(); localStorage.setItem('cc_hero', '0')`);
      why = await run(T);
      if (!why && errors.length) why = 'page error: ' + errors[0].slice(0, 300);
    } catch (e) { why = 'error: ' + e.message.slice(0, 300) + (errors.length ? ' / ' + errors[0].slice(0, 200) : ''); }
    await send('Target.closeTarget', { targetId }); await send('Target.disposeBrowserContext', { browserContextId });
    if (why) { fails++; console.log(`FAIL  ${name}\n        ${why}`); } else console.log(`ok    ${name}`);
  }
  ws.close(); ch.kill(); srv.kill();
  console.log(fails ? `map and list: ${fails} cases fail` : `map and list: all cases pass`);
  return fails;
}
main().then(n => process.exit(n), e => { console.error(e); process.exit(1); });
