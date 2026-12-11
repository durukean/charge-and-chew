#!/usr/bin/env node
/* The first minute, offline (first-run 2026-11-28): what a brand-new visitor sees while the
   location prompt is up, after they answer it, after a chain tile with no location, and the
   leaving row of a drive planned at night on a phone.

       node tools/first_run_check.mjs

   Headless Chrome, served from this folder on 127.0.0.1; no network (the night drive's road
   comes from data/trips.json through the app's own route cache, Overpass is NXDOMAIN).
   Geolocation is a stub the page cannot tell from the real thing: a prompt nobody has answered
   until the case answers it. Exit code is the number of failing cases. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find(p => existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* An unanswered prompt: permissions say `state`, getCurrentPosition waits for __geo.grant() or
   __geo.deny(); once answered, every later call gets the same answer (the app's second,
   high-accuracy try included). `answer` answers at load, as a browser that already knows. */
const GEO = (state, answer) => `(() => { const cbs = []; let ans = ${JSON.stringify(answer || null)};
  const fire = () => { if (!ans) return; cbs.splice(0).forEach(([ok, er]) => ans.ok
    ? ok({ coords: { latitude: ans.la, longitude: ans.lo, accuracy: 30 }, timestamp: Date.now() })
    : er && er({ code: 1, message: 'denied', PERMISSION_DENIED: 1 })); };
  window.__geo = { asked: 0, grant: (la, lo) => { ans = { ok: 1, la, lo }; fire(); }, deny: () => { ans = { ok: 0 }; fire(); } };
  navigator.geolocation.getCurrentPosition = (ok, er) => { window.__geo.asked++; cbs.push([ok, er]); setTimeout(fire, 5); };
  if (navigator.permissions) navigator.permissions.query = () => { window.__geo.qAt = performance.now(); return Promise.resolve({ state: ${JSON.stringify(state)} }); }; })();`;
/* When the welcome card first showed, on the page's own clock: a check "no card yet at 600 ms"
   timed from outside failed whenever a loaded machine was slow to get there (2026-12-10). */
const HERO_AT = `new MutationObserver((_, o) => { const h = document.getElementById('hero');
  if (h && h.classList.contains('show')) { window.__heroAt = performance.now(); o.disconnect(); } })
  .observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });`;
// The iOS shell: its message handler, which is how the page knows it is in the app.
const NATIVE = `window.__ccMsgs = []; window.webkit = { messageHandlers: { cc: { postMessage: m => window.__ccMsgs.push(m) } } };`;
const HERO = `({ hero: document.getElementById('hero').classList.contains('show'), fromPh: document.getElementById('heroFrom').placeholder,
  ex: !document.getElementById('heroEx').hidden, asked: window.__geo.asked, title: document.getElementById('sheetTitle').textContent })`;

// The night drive: LA -> Las Vegas between two pinned points, its road put in the route cache.
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const fnvSrc = html.slice(html.indexOf('function fnv(body, seed) {'), html.indexOf('\n}\n', html.indexOf('function fnv(body, seed) {')) + 3);
const trip = JSON.parse(readFileSync(join(ROOT, 'data', 'trips.json'), 'utf8'))['Los Angeles, CA -> Las Vegas, NV'];
const A = `${(+trip.alat).toFixed(4)},${(+trip.alon).toFixed(4)}`, B = `${(+trip.blat).toFixed(4)},${(+trip.blon).toFixed(4)}`;
const ROUTE = `${fnvSrc}; (() => { const rk = ${JSON.stringify(A + ',' + B)};
  localStorage.setItem('cc_rte_' + fnv(rk, 2166136261), JSON.stringify({ t: Date.now(), s: fnv(rk, 991), d: ${JSON.stringify({ v: trip.pts, mi: +trip.mi, hr: +trip.hr })} })); })();`;
const LEAVE = `(async () => { for (let i = 0; i < 80 && !document.getElementById('leaveSel'); i++) await new Promise(r => setTimeout(r, 100));
  const bl = document.querySelector('.bleave .bl'), ls = document.getElementById('leaveSel');
  if (!bl) return null;
  return { day: document.querySelector('#leaveDaySel option:checked').textContent, time: ls.options[ls.selectedIndex].textContent, value: ls.value,
    m: (ls.querySelector('option[value="m"]') || {}).textContent || '',
    one: new Set([...bl.children].map(e => { const b = e.getBoundingClientRect(); return Math.round(b.top + b.height / 2); })).size === 1,
    overflow: document.documentElement.scrollWidth > innerWidth }; })()`;

// What the list shows: sort, toast, and the state of its first five rows.
const NEAREST = `({ sort: document.getElementById('sortLbl').textContent, toast: document.getElementById('toast').textContent,
  rows: [...document.querySelectorAll('#list .row')].slice(0, 5).map(r => (r.textContent.match(/ · ([^·]+), ([A-Z]{2})\\s*$/) || [])[2] || r.textContent.slice(-4)) })`;

/* [name, page options, steps]. A step is [ms to wait, expression, check(value) -> '' or why]. */
const CASES = [
  // While the prompt is up the welcome card is already there to use, not 9 s later.
  ['prompt pending: the welcome card at once', { geo: GEO('prompt') }, [
    [900, HERO, v => v.hero && v.asked >= 1 ? '' : `card ${v.hero}, asked ${v.asked} at 0.9 s (want the card while the prompt is up)`]]],
  // ...allowed: the card stays and starts from "Your location"; the map is about you.
  ['prompt pending, then allowed', { geo: GEO('prompt') }, [
    [900, `(window.__geo.grant(34.0195, -118.4912), 1)`, () => ''],
    [1500, HERO, v => v.hero && v.fromPh === 'Your location' && !v.ex && /stops/.test(v.title) ? '' : `after allowing: ${JSON.stringify(v)}`]]],
  // ...refused: the card stays as it is, with the example drives.
  ['prompt pending, then refused', { geo: GEO('prompt') }, [
    [900, `(window.__geo.deny(), 1)`, () => ''],
    [1000, HERO, v => v.hero && v.fromPh === 'City or address' && v.ex ? '' : `after refusing: ${JSON.stringify(v)}`]]],
  // Unchanged: allowed before, so no card; refused before, so the card at once.
  ['already allowed: no welcome card', { geo: GEO('granted', { ok: 1, la: 34.0195, lo: -118.4912 }) }, [
    [2500, HERO, v => !v.hero && /stops/.test(v.title) ? '' : `already allowed: ${JSON.stringify(v)}`]]],
  ['already refused: the welcome card', { geo: GEO('denied') }, [
    [900, HERO, v => v.hero && v.ex ? '' : `already refused: ${JSON.stringify(v)}`]]],
  // The iOS app: WebKit's permission state is not CoreLocation's, so a short grace, not 9 s.
  ['iOS app, system sheet up', { geo: GEO('prompt'), native: true }, [
    [2200, `({ at: window.__heroAt, q: window.__geo.qAt })`, v => v.at && v.q && v.at - v.q >= 1400 ? ''
      : v.at ? `the card came ${Math.round(v.at - v.q)} ms after the permission check, before the 1.5 s grace (an allowed app answers in it)`
      : 'no card 2.2 s into a first run with the location sheet up']]],
  // WebKit's own state says nothing about CoreLocation: even "granted" there, the sheet may be up.
  ['iOS app, sheet up, WebKit says granted', { geo: GEO('granted'), native: true }, [
    [2200, HERO, v => v.hero ? '' : 'no card 2.2 s into a first run with the location sheet up (WebKit said granted)']]],
  ['iOS app, already allowed', { geo: GEO('prompt', { ok: 1, la: 34.0195, lo: -118.4912 }), native: true }, [
    [2500, HERO, v => !v.hero && /stops/.test(v.title) ? '' : `allowed in the app: ${JSON.stringify(v)}`]]],
  // The iOS app, Don't Allow: the page remembers it, and the next launch does not ask again (the
  // quiet ask at launch raised the native "Location is off -> Open Settings" alert every time).
  ["iOS app, Don't Allow is remembered", { geo: GEO('prompt'), native: true }, [
    [600, `(window.__geo.deny(), 1)`, () => ''],
    [600, `localStorage.getItem('cc_locoff')`, v => v === '1' ? '' : `after Don't Allow, cc_locoff is ${v}`]]],
  ["iOS app, launch after Don't Allow: no ask", { geo: GEO('prompt'), native: true, seed: `localStorage.setItem('cc_locoff', '1');` }, [
    [1800, HERO, v => v.asked === 0 && v.hero ? '' : `asked ${v.asked} times at launch (want 0, the card shown): ${JSON.stringify(v)}`]]],
  // Allowed again (in Settings), then the locate button: the record is cleared.
  ['iOS app, allowed again clears it', { geo: GEO('prompt', { ok: 1, la: 34.0195, lo: -118.4912 }), native: true, seed: `localStorage.setItem('cc_locoff', '1');` }, [
    [900, `(document.getElementById('heroSkip').click(), document.getElementById('locBtn').click(), 1)`, () => ''],
    [900, `localStorage.getItem('cc_locoff')`, v => v === null ? '' : `after a position, cc_locoff is ${v}`]]],
  // A chain tile with no location: nearest the visitor's time zone (Los Angeles), not a
  // national list by walk that opened in Carbondale, IL.
  ['no location: IHOP tile', { geo: GEO('denied') }, [
    [900, `(document.querySelector('#hero.show .heropick[data-k="IHOP"]').click(), 1)`, () => ''],
    [900, NEAREST,
      v => v.sort === 'Nearest' && /time zone/.test(v.toast) && v.rows.length === 5 && v.rows.every(s => s === 'CA')
        ? '' : `IHOP with no location: ${JSON.stringify(v)} (want nearest Los Angeles, all CA)`]]],
  // The same from a chain chip, the "Any food" chip and the All-chains picker, after the card
  // is closed ("Just explore the map"): they opened the national list by walk.
  ...[['chain chip', `document.querySelector('#chips .chip[data-k="Starbucks"]').click()`, 'Starbucks'],
      ['Any food chip', `document.querySelector('#catchips .chip[data-cat="food"]').click()`, 'food'],
      ['picker', `(document.getElementById('moreChip').click(), document.querySelector('#pkGrid [data-k="IHOP"]').click(), document.getElementById('pkDone').click())`, 'IHOP'],
     ].map(([how, click, what]) => [`no location: ${how}`, { geo: GEO('denied') }, [
    [900, `(document.getElementById('heroSkip').click(), ${click}, 1)`, () => ''],
    [900, NEAREST, v => v.sort === 'Nearest' && v.toast.includes(`${what} stops nearest your time zone`) && v.rows.length === 5 && v.rows.every(s => s === 'CA')
      ? '' : `${how} with no location: ${JSON.stringify(v)} (want nearest Los Angeles, all CA)`]]]),
  // A drive planned at 10:30 pm on a phone: "Tomorrow" beside "morning", on one line.
  ...[375, 320].map(w => [`night drive, leaving row at ${w} px`, { w, at: '2026-11-27T22:30:00-08:00', seed: ROUTE, path: `/?from=${A}&to=${B}&nosw=1` }, [
    [1500, LEAVE, v => v && v.day === 'Tomorrow' && v.value === 'm' && v.time === 'morning' && v.one && !v.overflow
      ? '' : `leaving row ${JSON.stringify(v)} (want Tomorrow + morning on one line)`]]]),
];

async function main() {
  if (!CHROME) { console.log('SKIP: Chrome not found'); return 0; }
  const srv = spawn('python3', ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1'], { cwd: ROOT });
  const port = await new Promise((res, rej) => { const hit = d => { const m = String(d).match(/port (\d+)/); if (m) res(+m[1]); };
    srv.stdout.on('data', hit); srv.stderr.on('data', hit); setTimeout(() => rej(new Error('server did not start')), 8000); });
  const prof = mkdtempSync(join(tmpdir(), 'cc-first-'));
  const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check',
    '--host-resolver-rules=MAP *overpass* ~NOTFOUND, MAP overpass-api.de ~NOTFOUND, MAP nominatim.openstreetmap.org ~NOTFOUND', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => { ch.stderr.on('data', d => { const m = String(d).match(/DevTools listening on (ws:\/\/\S+)/); if (m) res(m[1]); });
    setTimeout(() => rej(new Error('chrome did not start')), 15000); });
  const ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  let fails = 0;
  for (const [name, o, steps] of CASES) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId: S } = await send('Target.attachToTarget', { targetId, flatten: true });
    const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }, S);
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text); return r.result.value; };
    const why = [];
    try {
      await send('Page.enable', {}, S); await send('Runtime.enable', {}, S);
      await send('Emulation.setTimezoneOverride', { timezoneId: 'America/Los_Angeles' }, S);
      await send('Emulation.setFocusEmulationEnabled', { enabled: true }, S);
      await send('Emulation.setDeviceMetricsOverride', { width: o.w || 375, height: 812, deviceScaleFactor: 2, mobile: true }, S);
      await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, S);
      const add = source => send('Page.addScriptToEvaluateOnNewDocument', { source }, S);
      if (o.at) await add(`(() => { const RD = Date, off = RD.parse(${JSON.stringify(o.at)}) - RD.now();
        class D extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + off); } static now() { return RD.now() + off; } } window.Date = D; })();`);
      if (o.native) await add(NATIVE);
      await add(o.geo || GEO('denied'));
      await add(HERO_AT);
      await add(`window.__errs = []; addEventListener('error', e => __errs.push(String(e.message)));`);
      // A first visit: nothing stored (and the drive's road, when the case has one).
      await add(`if (!sessionStorage.__seeded) { sessionStorage.__seeded = 1; localStorage.clear(); ${o.seed || ''} }`);
      await send('Page.navigate', { url: `http://127.0.0.1:${port}${o.path || '/?nosw=1'}` }, S);
      for (let i = 0; i < 100; i++) { await sleep(100); if (await ev(`document.readyState === 'complete' && !!window.PITSTOP_DATA && !!document.getElementById('list')`).catch(() => false)) break; }
      for (const [ms, expr, check] of steps) { await sleep(ms); const w = check(await ev(expr)); if (w) why.push(w); }
      const errs = await ev('__errs.join(" | ")'); if (errs) why.push('JS errors: ' + errs);
    } catch (e) { why.push('error: ' + e.message); }
    await send('Target.closeTarget', { targetId }); await send('Target.disposeBrowserContext', { browserContextId });
    if (why.length) { fails++; console.log(`FAIL  ${name}\n        ${why.join('; ')}`); } else console.log(`ok    ${name}`);
  }
  ws.close(); ch.kill(); srv.kill();
  await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch (e) { /* Chrome still closing its files */ }
  console.log(fails ? `first run: ${fails}/${CASES.length} cases fail` : `first run: ${CASES.length}/${CASES.length} cases pass`);
  return fails;
}
main().then(n => process.exit(n), e => { console.error(e); process.exit(99); });
