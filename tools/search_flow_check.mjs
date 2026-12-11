#!/usr/bin/env node
/* Searches and links, end to end, offline (batch D, 2026-12-10): what a typed search or an opened
   link leaves on screen when the place lookup, the router and Overpass are all unreachable, with a
   fixed clock and a location that is refused or given. verify_search.py checks what a query MEANS;
   this checks what the app then DOES (a state view, a toast, the address bar, the share text).

       node tools/search_flow_check.mjs            # every case
       node tools/search_flow_check.mjs nevada     # cases whose name contains this

   Nominatim, OSRM and Overpass are NXDOMAIN. Exit code is the number of failing cases. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find(p => existsSync(p));
const ONLY = process.argv.slice(2).find(a => !a.startsWith('--')) || '';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SM = [34.0195, -118.4912];   // Santa Monica

// A location that is refused, or given at once; every toast shown is kept in __toasts.
const GEO = at => `(() => { navigator.geolocation.getCurrentPosition = (ok, er) => setTimeout(() => ${at
  ? `ok({ coords: { latitude: ${at[0]}, longitude: ${at[1]}, accuracy: 30 }, timestamp: Date.now() })`
  : `er && er({ code: 1, message: 'denied', PERMISSION_DENIED: 1 })`}, 5);
  if (navigator.permissions) navigator.permissions.query = () => Promise.resolve({ state: ${JSON.stringify(at ? 'granted' : 'denied')} }); })();`;
const TOASTS = `window.__toasts = []; new MutationObserver(() => { const t = document.getElementById('toast');
  if (t && t.textContent && __toasts[__toasts.length - 1] !== t.textContent) __toasts.push(t.textContent); })
  .observe(document, { subtree: true, childList: true, characterData: true });`;
const ST = `(() => { const s = window.__ccState(); return { state: s.state, center: s.center, route: s.route, chains: s.chains, title: s.title, url: s.url,
  n: s.n, sts: s.first.map(f => f.st), toasts: window.__toasts, empty: (document.querySelector('#list .empty') || {}).innerText || '',
  from: document.getElementById('fromIn').value, to: document.getElementById('toIn').value,
  focus: document.activeElement && document.activeElement.id, day: (document.querySelector('#leaveDaySel option:checked') || {}).textContent || '' }; })()`;
const has = (v, re) => v.toasts.some(t => re.test(t));

// The drive LA -> Las Vegas between two pinned points, its road put in the route cache (as first_run_check).
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const fnvSrc = html.slice(html.indexOf('function fnv(body, seed) {'), html.indexOf('\n}\n', html.indexOf('function fnv(body, seed) {')) + 3);
const trip = JSON.parse(readFileSync(join(ROOT, 'data', 'trips.json'), 'utf8'))['Los Angeles, CA -> Las Vegas, NV'];
const A = `${(+trip.alat).toFixed(4)},${(+trip.alon).toFixed(4)}`, B = `${(+trip.blat).toFixed(4)},${(+trip.blon).toFixed(4)}`;
const seedRoute = a => `${fnvSrc}; (() => { const rk = ${JSON.stringify(a + ',' + B)};
  localStorage.setItem('cc_rte_' + fnv(rk, 2166136261), JSON.stringify({ t: Date.now(), s: fnv(rk, 991), d: ${JSON.stringify({ v: trip.pts, mi: +trip.mi, hr: +trip.hr })} })); })();`;
const ROUTE = seedRoute(A);
/* The same road from "Your location" in Santa Monica (the start is the position to 3 decimals):
   the first charger on it is in Los Angeles, so the share text must not take its town. */
const ME = [34.019, -118.491];
const ROUTE_ME = seedRoute(`${ME[0].toFixed(4)},${ME[1].toFixed(4)}`);
// Tap Share with the system share sheet stubbed: what it would send.
const SHARE = `(async () => { let got = null; navigator.share = async d => { got = d; };
  const w = window.innerWidth; Object.defineProperty(window, 'innerWidth', { value: 400, configurable: true });
  document.getElementById('shareBtn').click(); await new Promise(r => setTimeout(r, 300));
  Object.defineProperty(window, 'innerWidth', { value: w, configurable: true });
  return got && { first: (got.text || '').split('\\n')[0], url: got.url, firstStop: (got.text || '').split('\\n')[1] }; })()`;

/* [name, { geo, at, path, seed }, steps]; a step is ['search text'] (typed + Enter, then 2.5 s),
   or [ms, expression, check(value) -> '' or why]. */
const CASES = [
  // ── BUG-C01/C07: a state is the state view, with or without a place lookup (here: without) ──
  ...[['texas', 'TX', null], ['in n out in nevada', 'NV', 'In-N-Out'], ['free chargers in oregon', 'OR', null],
      ['waffle house georgia', 'GA', 'Waffle House'], ['tesla in maine', 'ME', null], ['washington state', 'WA', null], ['chargers in sd', 'SD', null]]
    .map(([q, st, chain]) => [`state: ${q}`, {}, [[q], [0, ST, v => v.state === st && v.url.includes('state=' + st) && !v.center && v.n > 0
      && v.sts.every(s => s === st) && (!chain || v.chains.includes(chain)) ? '' : `want the ${st} state view${chain ? ' with ' + chain : ''}: ${JSON.stringify(v)}`]]]),
  ['state: "new york" stays the city', {}, [['new york'], [0, ST, v => !v.state && v.center && /New York/.test(v.center.label) ? '' : JSON.stringify(v)]]],
  ['state, then a town: the town only', {}, [['texas'], ['denver'], [0, ST, v => !v.state && !/state=/.test(v.url) && v.center && /Denver/.test(v.center.label)
    && v.sts.every(s => s === 'CO') ? '' : `Denver after Texas: ${JSON.stringify(v)}`]]],
  ['state link, then a town: the town only', { path: '/?state=TX&nosw=1' }, [['denver'], [0, ST, v => !v.state && v.sts.every(s => s === 'CO') ? '' : JSON.stringify(v)]]],
  // ── BUG-C05: a date in a typed drive is its leaving day; past the planner's reach, it says so ──
  ...[['la to vegas on dec 24', '2026-12-24', 480], ['la to vegas 12/24 at 7am', '2026-12-24', 420], ['la to vegas for christmas', '2026-12-25', 480],
      ['christmas eve la to sf', '2026-12-24', 480], ['new years day la to vegas', '2027-01-01', 480], ['la to vegas on 1/2', '2027-01-02', 480]]
    .map(([q, day, min]) => [`date: ${q}`, { at: '2026-12-10T14:00:00-08:00' }, [[q], [0, `({ day: __ccState().leaveDay, pick: __ccState().leavePick, toasts: __toasts })`,
      v => v.day === day && v.pick === min && !v.toasts.some(t => /days away/.test(t)) ? '' : `want leaving ${day} at ${min}: ${JSON.stringify(v)}`]]]),
  ...[['la to vegas for christmas', '2026-10-01T09:00:00-07:00', /Dec 25 is more than 60 days away/],
      ['thanksgiving la to sf', '2026-12-10T14:00:00-08:00', /Thanksgiving is more than 60 days away/]]
    .map(([q, at, re]) => [`date too far: ${q} (${at.slice(0, 10)})`, { at }, [[q], [0, `({ day: __ccState().leaveDay, pick: __ccState().leavePick, toasts: __toasts })`,
      v => v.day === null && v.pick === 'now' && v.toasts.some(t => re.test(t)) ? '' : `want a "days away" toast and leaving now: ${JSON.stringify(v)}`]]]),
  // BUG-C18: the day picker reaches as far as a typed date can (60 days), holidays named.
  ['day picker reaches Christmas on Dec 10', { at: '2026-12-10T14:00:00-08:00', seed: ROUTE, path: `/?from=${A}&to=${B}&nosw=1` }, [
    [2500, `(() => { const o = [...document.querySelectorAll('#leaveDaySel option')]; return { n: o.length, xmas: o.some(x => x.value === '2026-12-25' && x.textContent === 'Christmas'), last: o[o.length - 1].value }; })()`,
      v => v.n === 61 && v.xmas && v.last === '2027-02-08' ? '' : `day picker: ${JSON.stringify(v)} (want 61 days to 2027-02-08, Christmas named)`]]],
  // ── BUG-C06: a Model Y on a 50 kW charger is ~70 min for 10-80%, not 1h 55m; fast ones unchanged ──
  ['charge time: Model Y, 50 kW and 250+ kW', { seed: `localStorage.setItem('cc_car', 'Tesla Model Y');`, path: '/?at=34.05,-118.24&r=25&nosw=1' }, [
    [500, `[...document.querySelectorAll('#list .row')].map(r => { const b = r.querySelector('.cbadge[title]'); const kw = r.textContent.match(/(\\d+) kW/);
      return b && kw ? [+kw[1], +(b.title.match(/About (\\d+) min/) || [])[1]] : null; }).filter(Boolean)`,
      v => { const slow = v.filter(x => x[0] === 50), fast = v.filter(x => x[0] >= 250);
        return slow.length && fast.length && slow.every(x => x[1] >= 60 && x[1] <= 75) && fast.every(x => x[1] >= 20 && x[1] <= 26)
          ? '' : `charge minutes [kW, min]: 50 kW ${JSON.stringify(slow.slice(0, 5))}, 250+ kW ${JSON.stringify(fast.slice(0, 5))} (want 60-75 and 20-26)`; }]]],
  // ── BUG-C08: a chain half typed + Enter is the chain, not a town named after the rest ──
  ['partial chain: "taco bel"', {}, [['taco bel'], [0, ST, v => v.chains.includes('Taco Bell') && !v.center && v.n > 0 && v.sts[0] === 'CA'
    ? '' : `"taco bel": ${JSON.stringify(v)} (want Taco Bell nearest the time zone, no place)`]]],
  // ── BUG-C10: a plan leaving now is sent with its leaving time (and BUG-C16: named by its start) ──
  ['share: a leave-now plan pins leave=', { at: '2026-12-10T14:00:00-08:00', seed: ROUTE, path: `/?from=${A}&to=${B}&nosw=1&c=5&chain=Taco%20Bell` }, [
    [2500, SHARE, v => v && /[?&]leave=1400(&|$)/.test(v.url) && !/[?&]day=/.test(v.url) && /leaving 2:00 pm$/.test(v.first)
      ? '' : `shared ${JSON.stringify(v)} (want leave=1400 in the link, leaving 2:00 pm)`]]],
  ['share: from Your location, named by where it starts', { at: '2026-12-10T14:00:00-08:00', geo: ME, seed: ROUTE_ME, path: `/?from=me&to=${B}&nosw=1&c=5` }, [
    [3500, SHARE, v => v && /^Santa Monica → Las Vegas · /.test(v.first) ? '' : `shared ${JSON.stringify(v)} (want "Santa Monica → Las Vegas", the start's town)`]]],
  // ── BUG-C11: "X near me" with the location refused is "X": nearest the time zone ──
  ['near me refused: "starbucks near me"', {}, [['starbucks near me'], [0, ST, v => v.chains.includes('Starbucks') && has(v, /nearest your time zone/)
    && v.sts.length && v.sts.every(s => s === 'CA') ? '' : `refused "starbucks near me": ${JSON.stringify(v)} (want Starbucks nearest the time zone, CA)`]]],
  ['near me refused: "chargers near me" still says so', {}, [['chargers near me'], [0, ST, v => has(v, /Location blocked/) ? '' : JSON.stringify(v.toasts)]]],
  // ── BUG-C12: a from=me link with the location refused asks for the start, on a phone too ──
  ['from=me refused: toast and From focused (phone)', { touch: true, path: '/?from=me&to=Las%20Vegas%2C%20NV&nosw=1' }, [
    [800, ST, v => has(v, /Type where you.re starting from/) && v.focus === 'fromIn' && v.to === 'Las Vegas, NV' ? '' : `from=me refused: ${JSON.stringify(v)}`]]],
  // ── BUG-C17: a link's spot outside the US is refused with a word, not kept as an empty map ──
  ...['999,999', '0,0', 'abc', '34.05'].map(at => [`?at=${at} refused`, { path: `/?at=${at}&r=50&nosw=1` }, [
    [0, ST, v => !v.center && !/[?&](at|r)=/.test(v.url) && has(v, /outside the US/) && v.n > 1000 ? '' : `?at=${at}: ${JSON.stringify({ c: v.center, url: v.url, toasts: v.toasts, n: v.n })}`]]]),
  ['?at= in the US still opens there', { path: '/?at=34.05,-118.24&r=10&nosw=1' }, [[0, ST, v => v.center && /at=34\.05/.test(v.url) && !has(v, /outside/) ? '' : JSON.stringify(v)]]],
  // ── UI-56: the empty state names the chain, it does not print its markup ──
  ['empty state: no raw HTML', { path: "/?at=44.80,-68.77&chain=Buc-ee's&nosw=1" }, [[0, ST, v => v.empty && /Buc-ee/.test(v.empty) && !/[<>]|&lt;|aria-hidden/.test(v.empty) ? '' : `empty state: ${JSON.stringify(v.empty)}`]]],
];

async function main() {
  if (!CHROME) { console.log('SKIP: Chrome not found'); return 0; }
  const srv = spawn('python3', ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1'], { cwd: ROOT });
  const port = await new Promise((res, rej) => { const hit = d => { const m = String(d).match(/port (\d+)/); if (m) res(+m[1]); };
    srv.stdout.on('data', hit); srv.stderr.on('data', hit); setTimeout(() => rej(new Error('server did not start')), 8000); });
  const prof = mkdtempSync(join(tmpdir(), 'cc-flow-'));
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
  let fails = 0, n = 0;
  for (const [name, o, steps] of CASES) {
    if (ONLY && !name.includes(ONLY)) continue;
    n++;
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
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }, S);
      if (o.touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, S);
      const add = source => send('Page.addScriptToEvaluateOnNewDocument', { source }, S);
      if (o.at) await add(`(() => { const RD = Date, off = RD.parse(${JSON.stringify(o.at)}) - RD.now();
        class D extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + off); } static now() { return RD.now() + off; } } window.Date = D; })();`);
      await add(GEO(o.geo || null));
      await add(TOASTS);
      await add(`window.__errs = []; addEventListener('error', e => __errs.push(String(e.message)));`);
      await add(`if (!sessionStorage.__seeded) { sessionStorage.__seeded = 1; localStorage.clear(); localStorage.setItem('cc_hero', '0'); ${o.seed || ''} }`);
      await send('Page.navigate', { url: `http://127.0.0.1:${port}${o.path || '/?nosw=1'}` }, S);
      for (let i = 0; i < 150; i++) { await sleep(100); if (await ev(`typeof window.__ccState === 'function' && window.__ccState().ready`).catch(() => false)) break; }
      await sleep(o.settle || 1500);
      for (const st of steps) {
        if (typeof st[0] === 'string') {
          await ev(`(() => { const i = document.getElementById('placeIn'); i.value = ${JSON.stringify(st[0])};
            i.dispatchEvent(new Event('input', { bubbles: true }));
            i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); return 1; })()`);
          await sleep(st[1] || 2500);
          continue;
        }
        const [ms, expr, check] = st;
        await sleep(ms); const w = check(await ev(expr)); if (w) why.push(w);
      }
      const errs = await ev('__errs.join(" | ")'); if (errs) why.push('JS errors: ' + errs);
    } catch (e) { why.push('error: ' + e.message); }
    await send('Target.closeTarget', { targetId }); await send('Target.disposeBrowserContext', { browserContextId });
    if (why.length) { fails++; console.log(`FAIL  ${name}\n        ${why.join('\n        ')}`); } else console.log(`ok    ${name}`);
  }
  ws.close(); ch.kill(); srv.kill();
  await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch (e) { /* Chrome still closing its files */ }
  console.log(fails ? `search flows: ${fails}/${n} cases fail` : `search flows: ${n}/${n} cases pass`);
  return fails;
}
main().then(n => process.exit(n), e => { console.error(e); process.exit(99); });
