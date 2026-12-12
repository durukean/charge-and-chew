#!/usr/bin/env node
/* The plan and the car, and your drives, in the real app (2026-12-11).

       node tools/drives_check.mjs            # offline: the route comes from data/trips.json

   1. With no car the plan asks "Driving a Tesla?"; an answer sets the car, re-plans, and the
      question stays gone after a reload. A CCS car is sent to a Tesla-only site only when its
      plan has nothing as good, and the row says an adapter is needed; a CHAdeMO car never gets a
      stop it cannot plug into. Every row names its network.
   2. A planned drive is listed in the search box and on the welcome card, opens again from there,
      can be saved, survives "Clear recent" once saved, and a start taken from the device's
      location is never stored as coordinates.
   3. Located at lunch time, three different places to eat near you lead the list; not at 3:30 pm.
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
const trip = (a, b) => TRIPS.find(t => t.a.startsWith(a) && t.b.startsWith(b));
const D = JSON.parse(readFileSync(join(ROOT, 'data.js'), 'utf8').match(/JSON\.parse\('([^]*)'\)/)[1].replace(/\\(['\\])/g, '$1'));
const SITE = new Map(D.sites.map(s => [s.id, s]));
const STATE = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana',
  IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan',
  MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire',
  NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas',
  UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
const url = t => `/?nosw=1&from=${encodeURIComponent(t.a)}&to=${encodeURIComponent(t.b)}&c=5&leave=0800`;
const ROWS = `[...document.querySelectorAll('.brk[data-brk]')].map(b => ({ id: +b.dataset.brk, net: (b.querySelector('.bp small') || {}).textContent || '', ad: /adapter needed/.test(b.textContent) }))`;
const SUGG = `(() => { const i = document.getElementById('placeIn'); i.blur(); i.value = ''; i.focus(); return [...document.querySelectorAll('#sugg [data-drive]')].map(b => b.textContent.trim()); })()`;
const PICK = `document.querySelector('#sugg [data-drive]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))`;
const store = `JSON.parse(localStorage.getItem('cc_drives') || '[]')`;
const LV = trip('Los Angeles', 'Las Vegas');
// Long drives, where the plan has several stops to choose.
const LONG = [trip('Los Angeles', 'Las Vegas'), ...TRIPS.filter(t => t.mi > 300).slice(0, 24)].filter(Boolean);

const CASES = [
  ['asks once, answer re-plans', async T => {
    await T.open(url(LV)); await T.plan();
    if (!await T.ev(`!!document.querySelector('.carask')`)) return 'no "Driving a Tesla?" on a plan with no car';
    const r = await T.ev(ROWS); if (!r.length || r.some(x => !x.net)) return `rows without a network: ${JSON.stringify(r)}`;
    if (r.some(x => x.ad)) return 'an adapter warning with no car set';
    await T.ev(`document.querySelector('.carask [data-ca*="CCS"]').click()`); await sleep(400);
    const g = await T.ev(`({ car: localStorage.getItem('cc_car'), ask: !!document.querySelector('.carask'), f: document.activeElement && document.activeElement.className })`);
    if (g.car !== 'Other CCS EV' || g.ask) return `after the answer: ${JSON.stringify(g)}`;
    if (g.f !== 'bh') return `focus went to "${g.f}", not the plan's heading`;
    await T.open(url(LV)); await T.plan();
    return await T.ev(`!document.querySelector('.carask') && localStorage.getItem('cc_car') === 'Other CCS EV'`) ? '' : 'asked again after a reload'; }],
  ['hiding the question keeps it hidden', async T => {
    await T.open(url(LV)); await T.plan(); await T.ev(`document.querySelector('.carask .cax').click()`); await sleep(300);
    await T.open(url(LV)); await T.plan();
    return await T.ev(`!document.querySelector('.carask') && !localStorage.getItem('cc_car')`) ? '' : 'asked again, or a car was set'; }],
  ['CCS, Tesla and CHAdeMO plans', async T => {
    let none = 0, ccs = 0, n = 0; const bad = [];
    for (const t of LONG) {
      const by = {};
      for (const car of ['', 'Other CCS EV', 'Other Tesla/NACS EV', 'Nissan Leaf']) {
        await T.open(url(t), `localStorage.setItem('cc_car', ${JSON.stringify(car)})`); await T.plan(); by[car] = await T.ev(ROWS);
        const bit = { 'Other CCS EV': 1, 'Other Tesla/NACS EV': 2, 'Nissan Leaf': 4 }[car];
        for (const r of by[car]) { const c = SITE.get(r.id).conn;
          if (bit === 4 && !(c & 4)) bad.push(`${t.a} -> ${t.b}: a Leaf sent to ${r.id}, no CHAdeMO`);
          if (bit && bit !== 4 && r.ad !== !(c & bit)) bad.push(`${t.a} -> ${t.b}: ${car} at ${r.id} (conn ${c}) adapter=${r.ad}`); }
      }
      const only = l => l.filter(r => !(SITE.get(r.id).conn & 1)).length;
      none += only(by['']); ccs += only(by['Other CCS EV']); n += by[''].length;
    }
    console.log(`        ${LONG.length} drives, ${n} stops: no CCS plug at ${none} with no car, ${ccs} with a CCS car`);
    if (ccs >= none) bad.push(`a CCS car gets as many Tesla-only stops (${ccs}) as no car (${none})`);
    return bad.slice(0, 4).join('\n        '); }],
  ['a drive comes back from the search box', async T => {
    await T.open(url(LV)); await T.plan();
    // With a drive open on a phone the route card is where the search box was.
    await T.open('/?nosw=1'); await sleep(800);
    const s = await T.ev(SUGG); if (s.length !== 1 || !/^LA → Las Vegas/.test(s[0])) return `listed: ${JSON.stringify(s)}`;
    await T.ev(PICK); await T.plan();
    const u = await T.ev('location.search'); return /from=Los\+Angeles/.test(u) && /to=Las\+Vegas/.test(u) ? '' : `opened ${u}`; }],
  ['saved outlives Clear recent', async T => {
    await T.open(url(LV)); await T.plan();
    await T.ev(`document.querySelector('[data-savedrive]').click()`); await sleep(300);
    if (!await T.ev(`document.querySelector('[data-savedrive]').getAttribute('aria-pressed') === 'true' && ${store}[0].star === 1`)) return 'Save did not save';
    const o = LONG.find(t => t !== LV); await T.open(url(o)); await T.plan();
    await T.open('/?nosw=1'); await sleep(800);
    let s = await T.ev(SUGG); if (s.length !== 2 || !/Las Vegas/.test(s[0])) return `saved drive not first of two: ${JSON.stringify(s)}`;
    await T.ev(`document.querySelector('[data-cleardrives]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))`);
    s = await T.ev(store); return s.length === 1 && s[0].star === 1 ? '' : `after Clear recent: ${JSON.stringify(s)}`; }],
  ['a day to come is kept, a past one is not', async T => {
    const iso = n => { const d = new Date(Date.now() + n * 864e5); return d.toISOString().slice(0, 10); };
    const seed = day => `localStorage.setItem('cc_drives', JSON.stringify([{ f: ${JSON.stringify(LV.a)}, t: ${JSON.stringify(LV.b)}, day: '${day}', min: 540 }]))`;
    await T.open('/?nosw=1', seed(iso(5))); await sleep(800);
    let s = await T.ev(SUGG); if (!/9:00 am/.test(s[0] || '')) return `no day and time on the row: ${JSON.stringify(s)}`;
    await T.ev(PICK); await T.plan(); let u = await T.ev('location.search');
    if (!u.includes('day=' + iso(5)) || !/leave=0900/.test(u)) return `the kept day was not restored: ${u}`;
    await T.open('/?nosw=1', seed(iso(-3))); await sleep(800); s = await T.ev(SUGG); if (/am/.test(s[0] || '')) return `a past day is shown: ${s[0]}`;
    await T.ev(PICK); await T.plan(); u = await T.ev('location.search'); return /day=/.test(u) ? `a past day was restored: ${u}` : ''; }],
  ['your location is never stored as coordinates', async T => {
    await T.open('/?nosw=1&near=1', '', [LV.alat, LV.alon]); await sleep(1800);
    await T.ev(`(() => { const b = document.getElementById('useLoc'); document.getElementById('toIn').value = ${JSON.stringify(LV.b)}; b.click(); })()`); await sleep(900);
    await T.ev(`document.getElementById('goBtn').click()`); await T.plan();
    const raw = await T.ev(`localStorage.getItem('cc_drives') || ''`);
    return /"f":"me"/.test(raw) && !/\d\d\.\d/.test(raw) ? '' : `stored: ${raw}`; }],
  ['welcome card lists your drives', async T => {
    await T.open('/?nosw=1', `localStorage.removeItem('cc_hero'); localStorage.setItem('cc_drives', JSON.stringify([{ f: ${JSON.stringify(LV.a)}, t: ${JSON.stringify(LV.b)} }]))`);
    for (let i = 0; i < 40 && !await T.ev(`document.getElementById('hero').classList.contains('show')`); i++) await sleep(150);
    const s = await T.ev(`document.getElementById('heroEx').textContent`); if (!/^Your drives/.test(s)) return `the card says "${s}"`;
    await T.ev(`document.querySelector('#heroEx [data-mine]').click()`); await T.plan(); return ''; }],
  ['largest text: the new rows fit, no skip link showing', async T => {
    await T.clock(`document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.webkitTextSizeAdjust = '310%'; document.documentElement.classList.add('bigtext'); });`);
    await T.open(url(LV)); await T.plan();
    const v = await T.ev(`({ skip: document.querySelector('.skip').getBoundingClientRect().bottom, over: [...document.querySelectorAll('.carask, .carask *, .bcal *, .brk .bp *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1).map(e => e.textContent.slice(0, 30)) })`);
    if (v.skip > 0) return `"Skip to search" shows ${Math.round(v.skip)} px at the top of the screen`;
    if (v.over.length) return 'past the edge: ' + v.over.join(' | ');
    const star = await T.ev(`(() => { const b = document.querySelector('.row .star'), r = document.createRange(); r.selectNodeContents(b); const g = r.getBoundingClientRect(), l = document.getElementById('list').getBoundingClientRect(); return { w: Math.round(g.width), past: Math.round(g.right - l.right) }; })()`);
    if (star.w > 48 || star.past > 0) return `the save star is cut off: ${JSON.stringify(star)}`;
    await T.ev(`document.querySelector('.skip').focus()`); await sleep(300);
    return await T.ev(`document.querySelector('.skip').getBoundingClientRect().top >= 0`) ? '' : 'focused, the skip link stays hidden'; }],
  ['a meal near you, at meal hours only', async T => {
    const at = (h, m) => `(() => { const RD = Date, off = new RD(2026, 11, 9, ${h}, ${m}).getTime() - RD.now(); class D extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + off); } static now() { return RD.now() + off; } } window.Date = D; })();`;
    const SM = [34.0195, -118.4912], READ = `[...document.querySelectorAll('.mealnow .brk')].map(b => ({ id: +b.dataset.brk, k: b.dataset.k }))`;
    await T.tz('America/Los_Angeles'); await T.clock(at(12, 15));
    await T.open('/?nosw=1&near=1', '', SM); await sleep(2500);
    const l = await T.ev(READ), h = await T.ev(`(document.querySelector('.mealnow .bh') || {}).textContent`);
    if (!/^Lunch near you/.test(h || '') || l.length !== 3 || new Set(l.map(x => x.k)).size !== 3) return `at 12:15: "${h}" ${JSON.stringify(l)}`;
    if (l.some(x => /Starbucks|Dunkin/.test(x.k) || SITE.get(x.id).kw < 50)) return `not a meal, or a slow charger: ${JSON.stringify(l)}`;
    await T.ev(`localStorage.setItem('cc_car', 'Nissan Leaf')`); await T.open('/?nosw=1&near=1', '', SM); await sleep(2500);
    const c = await T.ev(READ); if (c.some(x => !(SITE.get(x.id).conn & 4))) return `a Leaf sent to a stop without CHAdeMO: ${JSON.stringify(c)}`;
    await T.ev(`localStorage.removeItem('cc_car')`); await T.open('/?nosw=1&near=1', '', SM); await sleep(2500);
    await T.ev(`document.querySelector('[data-mealhide]').click()`); await sleep(300);
    if ((await T.ev(READ)).length) return 'the x did not hide it';
    await T.clock(at(15, 30)); await T.ev(`localStorage.removeItem('cc_mealhide')`); await T.open('/?nosw=1&near=1', '', SM); await sleep(2500);
    return (await T.ev(READ)).length ? 'shown at 3:30 pm' : ''; }],
];

async function main() {
  if (!CHROME) { console.log('SKIP: Chrome not found'); return 0; }
  const srv = spawn('python3', ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1'], { cwd: ROOT });
  const port = await new Promise((res, rej) => { const hit = d => { const m = String(d).match(/port (\d+)/); if (m) res(+m[1]); };
    srv.stdout.on('data', hit); srv.stderr.on('data', hit); setTimeout(() => rej(new Error('server did not start')), 8000); });
  const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${mkdtempSync(join(tmpdir(), 'cc-drv-'))}`, '--no-first-run',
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
  console.log(fails ? `drives: ${fails} cases fail` : `drives: all cases pass`);
  return fails;
}
main().then(n => process.exit(n), e => { console.error(e); process.exit(1); });
