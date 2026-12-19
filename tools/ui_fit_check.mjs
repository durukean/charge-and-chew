#!/usr/bin/env node
/* Layout and small-UI cases from batch E (2026-12-10), offline: the stop card shows food first on
   a small phone and keeps its name when scrolled; the iOS shell's Larger Text (150 / 200 / 310 %,
   its own textAdjustJS) leaves nothing past the welcome card's edge, the area label readable, the
   breaks clock on one line; the across-highway mark on the signal line; plain suggestion tags; the
   saved badge counting only stops that exist; the power sort by the chosen plug; Escape on the
   welcome card landing in the search box.

       node tools/ui_fit_check.mjs [part of a case name]

   Headless Chrome, served from this folder on 127.0.0.1. Overpass, Nominatim and OSRM are
   NXDOMAIN; drives come from data/trips.json through the app's own route cache. Exit code is the
   number of failing cases. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find(p => existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const DENIED = `navigator.geolocation.getCurrentPosition = (ok, er) => setTimeout(() => er && er({ code: 1, message: 'denied', PERMISSION_DENIED: 1 }), 5);
  if (navigator.permissions) navigator.permissions.query = () => Promise.resolve({ state: 'denied' });`;
const AT = (la, lo) => `navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: ${la}, longitude: ${lo}, accuracy: 30 }, timestamp: Date.now() }), 5);
  navigator.geolocation.watchPosition = () => 0;
  if (navigator.permissions) navigator.permissions.query = () => Promise.resolve({ state: 'granted' });`;
// The shell's WebViewController.textAdjustJS, run as the page loads.
const TEXT = pct => `document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.webkitTextSizeAdjust = '${pct}%';
  document.documentElement.classList.toggle('bigtext', ${pct} > 100); });`;

// A drive put in the route cache, so it plans with no network.
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const fnvSrc = html.slice(html.indexOf('function fnv(body, seed) {'), html.indexOf('\n}\n', html.indexOf('function fnv(body, seed) {')) + 3);
const TRIPS = JSON.parse(readFileSync(join(ROOT, 'data', 'trips.json'), 'utf8'));
const drive = name => { const t = TRIPS[name];
  const A = `${(+t.alat).toFixed(4)},${(+t.alon).toFixed(4)}`, B = `${(+t.blat).toFixed(4)},${(+t.blon).toFixed(4)}`;
  return { path: `/?from=${A}&to=${B}&nosw=1`, seed: `${fnvSrc}; (() => { const rk = ${JSON.stringify(A + ',' + B)};
    localStorage.setItem('cc_rte_' + fnv(rk, 2166136261), JSON.stringify({ t: Date.now(), s: fnv(rk, 991), d: ${JSON.stringify({ v: t.pts, mi: +t.mi, hr: +t.hr })} })); })();` }; };
const LV = drive('Los Angeles, CA -> Las Vegas, NV'), DEN = drive('Denver, CO -> Salt Lake City, UT');
const FULL = `(() => { for (let i = 0; i < 3 && document.getElementById('handle').getAttribute('aria-label') !== 'Show fewer results'; i++) document.getElementById('handle').click(); return 1; })()`;

/* The stop card, measured: chips wholly above the pinned actions, the meta's lines, the order. */
const CARD = `(() => { const c = document.querySelector('.leaflet-popup-content'); if (!c) return null;
  const cb = c.getBoundingClientRect(), lt = c.querySelector('.pp-links').getBoundingClientRect().top;
  const chips = [...c.querySelectorAll('.pp-near .pp-nb')], top = c.querySelector('.pp-top').getBoundingClientRect();
  const mid = e => { const b = e.getBoundingClientRect(); return b.top + b.height / 2; };
  const sum = c.querySelector('.pp-sum'), kw = sum.querySelector('s.spd'), h24 = sum.querySelector('.tag'), net = sum.querySelector('.pp-nn');
  const kids = [...c.children].map(e => e.className.split(' ')[0]);
  return { peek: chips.length ? chips[0].getBoundingClientRect().top < lt - 10 : false, shown: chips.filter(e => { const b = e.getBoundingClientRect(); return b.top >= cb.top - 1 && b.bottom <= lt + 1; }).length, chips: chips.length,
    name: top.top >= cb.top - 1 && top.bottom <= lt,
    line1: kw && h24 ? Math.abs(mid(kw) - mid(h24)) < 4 : null, netBelow: kw && net ? net.getBoundingClientRect().top >= kw.getBoundingClientRect().bottom - 1 : null,
    foodFirst: kids.indexOf('pp-setcar') < 0 || kids.indexOf('pp-near') < kids.indexOf('pp-setcar'),
    cut: chips.filter(e => { const n = e.querySelector('.nm'); return n && n.scrollWidth > n.clientWidth + 1; }).length }; })()`;
// Everything inside an element that runs past its sides.
const PAST = sel => `(() => { const c = document.querySelector('${sel}'); if (!c) return ['no ${sel}']; const cb = c.getBoundingClientRect();
  return [...c.querySelectorAll('*')].filter(e => { const b = e.getBoundingClientRect(); return b.width && (b.right > cb.right + 1 || b.left < cb.left - 1); })
    .map(e => (e.id || e.className || e.tagName) + ': ' + e.textContent.trim().slice(0, 24)); })()`;

/* The lower 48 as drawn (UI-68): its share of the map's width, wholly inside the map below the
   floating search bar, and clear of the map's button column in the bottom-right corner. */
const US_FIT = `(() => { const m = window.__ccMap, mb = m.getContainer().getBoundingClientRect();
  const a = m.latLngToContainerPoint([49, -124.7]), b = m.latLngToContainerPoint([25, -67]);
  const top = document.getElementById('app').classList.contains('phone') ? document.getElementById('overlayTop').getBoundingClientRect().bottom - mb.top : 0;
  const c = document.querySelector('.mapctl').getBoundingClientRect();
  return { w: +((b.x - a.x) / mb.width).toFixed(2), inside: a.x >= 0 && b.x <= mb.width && a.y >= top - 1 && b.y <= mb.height,
    clear: !c.width || b.x <= c.left - mb.left || b.y <= c.top - mb.top, z: m.getZoom(), box: [a.x, a.y, b.x, b.y].map(Math.round) }; })()`;
/* The result marks as drawn (UI-67): every result still on the map (a full mark or a small dot),
   and how many pairs of full marks in view sit on top of each other (centres under 11 px apart). */
const MARKS_FIT = `(() => { const m = window.__ccMap, sz = m.getSize(), all = [];
  m.eachLayer(l => { if (l._sid && l.options && !l.options.hid && l.options.fillOpacity > .5 && l.options.radius >= 3) all.push(l); });
  const big = all.filter(l => l.options.radius > 4.5), pts = big.map(l => m.latLngToContainerPoint(l.getLatLng())).filter(p => p.x >= 0 && p.y >= 0 && p.x <= sz.x && p.y <= sz.y);
  let over = 0; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (pts[i].distanceTo(pts[j]) < 11) over++;
  return { z: m.getZoom(), n: parseInt(document.getElementById('sheetTitle').textContent.replace(/,/g, '')), drawn: all.length, full: big.length, inView: pts.length, over }; })()`;
/* The chip row beside the map (UI-65): which quick chips (Filters, Saved, Any food, Any store,
   Tesla, Other networks) and whether "+ All chains" are wholly in view, and the row's height. */
const CHIPS_FIT = `(() => { const row = document.getElementById('chiprow'), r = row.getBoundingClientRect(), sc = document.getElementById('chips');
  const whole = e => { const b = e.getBoundingClientRect(), p = (sc.contains(e) ? sc : row).getBoundingClientRect();
    return b.width > 0 && b.left >= p.left - 1 && b.right <= p.right + 1 && b.top >= r.top - 1 && b.bottom <= r.bottom + 1; };
  const quick = [...row.querySelectorAll('.chip')].filter(e => !sc.contains(e));
  return { quick: quick.length, shown: quick.filter(whole).length, more: whole(document.getElementById('moreChip')), h: Math.round(r.height),
    chains: [...sc.querySelectorAll('.chip[data-k]')].filter(whole).length }; })()`;
const BIG = [150, 200, 310];
/* [name, options, steps]: a step is [ms to wait, expression, check(value) -> '' or why]. */
const CASES = [
  // UI-68: the national view frames the lower 48, not Mexico and Colombia. On a 375 px phone it
  // was drawn 62% of the map's width (zoom 2.5) to keep clear of the button column at its side.
  ...[[375, 812, 0.8, 'dark'], [768, 1024, 0.75], [1024, 768, 0.7], [1280, 800, 0.7]].map(([w, h, min, theme]) =>
    [`national fit ${w}x${h}: IHOP`, { w, h, desktop: w >= 1024, theme, path: '/?chain=IHOP&nosw=1', seed: `localStorage.setItem('cc_hero', '0');` }, [
      [2500, US_FIT, v => v.w >= min && v.inside && v.clear ? '' : `lower 48 ${JSON.stringify(v)} (want width >= ${min}, inside, clear of the buttons)`]]]),
  ['national fit 375x812: no location', { seed: `localStorage.setItem('cc_hero', '0');` }, [
    [2500, US_FIT, v => v.w >= 0.8 && v.inside && v.clear ? '' : `lower 48 ${JSON.stringify(v)} (want width >= 0.8, inside, clear of the buttons)`]]],
  // UI-67: Santa Monica at 25 mi (319 results) drew 300+ full marks in a heap on a phone. Every
  // result stays on the map; no two full marks overlap. Zoomed in to 11.5, nothing is thinned.
  ...[[375, 812], [768, 1024], [1024, 768], [1280, 800]].map(([w, h]) =>
    [`map marks ${w}x${h}: Santa Monica 25 mi`, { w, h, desktop: w >= 1024, path: '/?at=34.0195,-118.4912&r=25&nosw=1', seed: `localStorage.setItem('cc_hero', '0');` }, [
      [2500, MARKS_FIT, v => v.n > 250 && v.drawn === v.n && v.over === 0 && v.full >= 40 ? '' : `marks ${JSON.stringify(v)} (want every result drawn, >= 40 full marks, none on top of another)`]]]),
  ['map marks 375x812: zoomed in, all full', { path: '/?at=34.0195,-118.4912&r=10&nosw=1', seed: `localStorage.setItem('cc_hero', '0');` }, [
    [2500, MARKS_FIT, v => v.n > 50 && v.full < v.n ? '' : `marks at 10 mi ${JSON.stringify(v)} (want some thinned at zoom ${v.z})`],
    [100, `(window.__ccMap.setZoom(11.5, { animate: false }), 1)`, () => ''],
    [800, MARKS_FIT, v => v.z === 11.5 && v.drawn === v.n && v.full === v.n ? '' : `marks ${JSON.stringify(v)} (want every result a full mark at zoom 11.5)`]]],
  // UI-65: beside the map the row showed Filters and Any food, then "+ All chains". Every quick
  // chip is in view, in at most three lines, and a mouse wheel scrolls the chains' line.
  ...[[1024, 768], [1280, 800]].map(([w, h]) =>
    [`desktop chips ${w}x${h}`, { w, h, desktop: true, theme: 'dark', path: '/?at=34.0195,-118.4912&r=25&nosw=1', seed: `localStorage.setItem('cc_hero', '0');` }, [
      [2000, CHIPS_FIT, v => v.quick === 6 && v.shown === 6 && v.more && v.chains >= 1 && v.h <= 3 * 46 ? '' : `chips ${JSON.stringify(v)} (want all 6 quick chips, a chain and + All chains in view, <= 3 lines)`],
      [100, `(() => { const c = document.getElementById('chips'); c.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true })); return c.scrollLeft; })()`,
        v => v > 0 ? '' : `the wheel did not scroll the chains (scrollLeft ${v})`]]]),
  // UI-66 / UI-17: beside the map a drive read chips, drive, count, with no search box. The
  // drive's card first, then the search box, then the chips; a chain typed there narrows the drive.
  ...[[1024, 768], [1280, 800]].map(([w, h]) =>
    [`desktop route order ${w}x${h}`, { w, h, desktop: true, seed: `localStorage.setItem('cc_hero', '0');` + LV.seed, path: LV.path }, [
      [2500, `(() => { const t = id => { const e = document.getElementById(id); return e && e.offsetParent ? Math.round(e.getBoundingClientRect().top) : null; };
        const b = document.getElementById('routePanel').getBoundingClientRect().bottom;
        return { card: t('routePanel'), cardEnd: Math.round(b), pill: t('placeBox'), chips: t('chiprow') }; })()`,
        v => v.card !== null && v.pill !== null && v.chips !== null && v.cardEnd <= v.pill && v.pill < v.chips ? '' : `order ${JSON.stringify(v)} (want the drive's card, then the search box, then the chips)`],
      [100, `(() => { const i = document.getElementById('placeIn'); i.focus(); i.value = 'starbucks'; i.dispatchEvent(new Event('input', { bubbles: true }));
        i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return 1; })()`, () => ''],
      [1500, `document.getElementById('sheetTitle').textContent`, v => /Starbucks on route/.test(v) ? '' : `searching Starbucks on the drive gave "${v}"`]]]),
  // UI-64 / UI-18: an iPad in portrait got the phone layout stretched to 768 px (the route card
  // 734 px wide, "Edit" 700 px from the trip). From 700 px the sidebar: the drive's card in a
  // 360 px column, the map over half the screen, nothing past the column's edge, every quick chip
  // in view. 699 px is still the phone. Touch devices, as the iPads are.
  ...[[768, 1024], [820, 1180], [1024, 768]].map(([w, h]) =>
    [`tablet ${w}x${h}: the sidebar`, { w, h, seed: `localStorage.setItem('cc_hero', '0');` + LV.seed, path: LV.path }, [
      [2500, `(() => { const ot = document.getElementById('overlayTop').getBoundingClientRect(), m = window.__ccMap.getContainer().getBoundingClientRect();
        const card = document.getElementById('routePanel').getBoundingClientRect(), side = document.getElementById('sheet').getBoundingClientRect();
        const past = [...document.querySelectorAll('#overlayTop *, #sheet *')].filter(e => { const b = e.getBoundingClientRect(); return b.width && b.right > side.right + 1 && getComputedStyle(e).position !== 'fixed'; })
          .filter(e => !e.closest('#chips') && !e.closest('.leaflet-popup')).map(e => e.id || e.className).slice(0, 4);
        const cr = document.querySelector('.leaflet-control-attribution').getBoundingClientRect();
        const clear = ['.mapctl', '#legend'].every(q => { const e = document.querySelector(q), b = e && e.getBoundingClientRect();
          return !b || !b.height || b.bottom <= cr.top + 1 || b.right <= cr.left || b.left >= cr.right; });
        return { phone: document.getElementById('app').classList.contains('phone'), card: Math.round(card.width), map: +(m.width / innerWidth).toFixed(2), past, clear }; })()`,
        v => !v.phone && v.card <= 400 && v.map >= 0.5 && !v.past.length && v.clear ? '' : `tablet ${JSON.stringify(v)} (want the sidebar, a card <= 400 px, the map >= half, nothing past the column, the buttons and legend above the map's credit)`],
      [100, CHIPS_FIT, v => v.shown === v.quick && v.more && v.h <= 4 * 44 + 3 * 7 + 10 ? '' : `chips ${JSON.stringify(v)} (want every quick chip and + All chains in view, <= 4 lines)`]]]),
  ['phone at 699 px stays the phone', { w: 699, h: 900, seed: `localStorage.setItem('cc_hero', '0');` }, [
    [1500, `document.getElementById('app').classList.contains('phone')`, v => v === true ? '' : 'the phone layout ends before 700 px']]],
  // UI-58/59: food before the set-up line; speed, stalls and 24h on one line; the network under it.
  ['stop card 320x568: a place shows', { w: 320, h: 568, path: '/?stop=102008&nosw=1' }, [
    [1500, CARD, v => v && v.shown >= 1 && v.name && v.foodFirst && v.line1 && v.netBelow ? '' : `card ${JSON.stringify(v)}`]]],
  ['stop card 375x812: three places show', { path: '/?stop=102008&nosw=1' }, [
    [1500, CARD, v => v && v.shown === 3 && v.name && v.foodFirst && v.line1 && v.netBelow ? '' : `card ${JSON.stringify(v)}`]]],
  ['stop card 1280: the same meta order', { w: 1280, h: 800, desktop: true, path: '/?stop=102008&nosw=1' }, [
    [1500, CARD, v => v && v.shown === 3 && v.line1 && v.netBelow && v.foodFirst ? '' : `card ${JSON.stringify(v)}`]]],
  // UI-60: scrolled, the name stays.
  ['stop card scrolled: the name stays', { path: '/?stop=102008&nosw=1' }, [
    [1500, `(() => { const c = document.querySelector('.leaflet-popup-content'); c.scrollTop = 150; return 1; })()`, () => ''],
    [300, `(() => { const c = document.querySelector('.leaflet-popup-content'), t = c.querySelector('.pp-top'), cb = c.getBoundingClientRect(), b = t.getBoundingClientRect();
      return { scrolled: c.scrollTop, top: Math.round(b.top - cb.top), stuck: t.classList.contains('stuck'),
        onTop: document.elementFromPoint(b.left + 20, b.top + b.height / 2) === t.querySelector('.pp-name') }; })()`,
      v => v.scrolled > 0 && Math.abs(v.top) <= 1 && v.stuck && v.onTop ? '' : `scrolled card ${JSON.stringify(v)}`]]],
  // At 310% a 315 px card holds the name, the actions and the top of the first place, no more:
  // the start of the food, not the speed line, is what shows above the actions.
  ...BIG.map(t => [`stop card at ${t}%: the food shows`, { text: t, path: '/?stop=102008&nosw=1' }, [
    [1500, CARD, v => v && v.name && (t > 200 ? v.peek : v.shown >= 1 && v.cut === 0) ? '' : `card ${JSON.stringify(v)}`]]]),
  // UI-57: the welcome card at Larger Text, nothing past its edge; From above its field.
  ...BIG.map(t => [`welcome card at ${t}%`, { text: t, geo: DENIED }, [
    [1200, `({ past: ${PAST('.herocard')}, from: (() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.hf span'));
        const l = r.getBoundingClientRect(), i = document.getElementById('heroFrom').getBoundingClientRect();
        return l.bottom <= i.top + 1 || l.right <= i.left + 1; })(),
      day: (() => { const d = document.getElementById('heroDay'); return d.scrollWidth <= d.clientWidth + 1 || d.getBoundingClientRect().width >= 90; })() })`,
      v => !v.past.length && v.from && v.day ? '' : `welcome ${JSON.stringify(v)}`]]]),
  // UI-63 / UI-86: the area label whole, the icons grown.
  ...[200, 310].map(t => [`area line at ${t}%`, { text: t, geo: AT(34.0195, -118.4912) }, [
    [2500, `({ lbl: (() => { const e = document.getElementById('ccLabel'); return e ? [e.scrollWidth, e.clientWidth] : null; })(),
      icon: Math.round(document.querySelector('#filtBtn svg').getBoundingClientRect().width), more: getComputedStyle(document.querySelector('#moreChip .mt')).display })`,
      v => v.lbl && v.lbl[0] <= v.lbl[1] + 1 && v.icon >= 14 * t / 100 - 1 && v.more === 'none' ? '' : `area ${JSON.stringify(v)}`]]]),
  // UI-61: the breaks clock, meal and mile on one line; the food line whole.
  ...[200, 310].map(t => [`breaks card at ${t}%`, { text: t, at: '2026-12-10T08:00:00-08:00', seed: LV.seed, path: LV.path }, [
    [2500, FULL, () => ''],
    [700, `[...document.querySelectorAll('.brk[data-brk]')].map(b => ({ one: new Set([...b.querySelector('.bm').childNodes].filter(n => n.textContent.trim())
        .map(n => { const r = document.createRange(); r.selectNodeContents(n); const x = r.getClientRects()[0]; return x ? Math.round(x.bottom) : 0; })).size <= 1 || ${t} > 200,
      bm: Math.round(b.querySelector('.bm').getBoundingClientRect().height), food: (s => s.scrollWidth <= s.clientWidth + 1)(b.querySelector('.bt .bf')) }))`,
      v => v.length && v.every(r => r.food && r.bm < 4 * 15 * t / 100) ? '' : `breaks ${JSON.stringify(v)}`]]]),
  // UI-62: "across hwy" on the signal line (it was the part cut off the food line); no stray bar.
  ['across hwy on the signal line', { theme: 'dark', at: '2026-12-10T18:00:00-07:00', tz: 'America/Denver', seed: DEN.seed, path: DEN.path }, [
    [2500, FULL, () => ''],
    [700, `[...document.querySelectorAll('.brk[data-brk]')].filter(b => /across hwy/.test(b.textContent)).map(b => ({
      sig: !!b.querySelector('.bs .sig.xh'), food: /across/.test(b.querySelector('.bt .bf').textContent),
      bar: getComputedStyle(b.querySelector('.bs .sig.xh')).borderLeftWidth }))`,
      v => v.length && v.every(r => r.sig && !r.food && r.bar === '0px') ? '' : `across-highway rows ${JSON.stringify(v)}`]]],
  // UI-69: the examples' tags in plain words.
  ['suggestion tags', { geo: DENIED, seed: `localStorage.setItem('cc_hero', '0');` }, [
    [1200, `(document.getElementById('placeIn').focus(), 1)`, () => ''],
    [400, `[...document.querySelectorAll('#sugg small')].map(e => e.textContent)`,
      v => v.length && v.every(x => x === 'near you') ? '' : `tags ${JSON.stringify(v)}`]]],
  // UI-70: "Use my current location" takes a finger 10 px off its 25 px glyph.
  ['use-my-location tap target', { geo: DENIED, seed: `localStorage.setItem('cc_hero', '0');` }, [
    [1200, `(document.getElementById('routeToggle').click(), 1)`, () => ''],
    [500, `(() => { const u = document.getElementById('useLoc'), b = u.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      return [[x, b.top - 8], [x, b.bottom + 8], [b.right + 8, y]].map(([px, py]) => u.contains(document.elementFromPoint(px, py))); })()`,
      v => v.every(Boolean) ? '' : `useLoc misses a tap 8 px off its edge: ${JSON.stringify(v)}`]]],
  // UI-73: a placeholder that fits at 320.
  ['placeholder at 320', { w: 320, h: 568, geo: DENIED, seed: `localStorage.setItem('cc_hero', '0');` }, [
    [1200, `document.getElementById('placeIn').placeholder`, v => v === 'Chain, place or trip' ? '' : `placeholder "${v}"`]]],
  // BUG-C09: two saved stops the refresh removed, one that exists.
  ['saved stops that no longer exist', { geo: DENIED, seed: `localStorage.setItem('cc_hero', '0'); localStorage.setItem('cc_favs', '[999000002,999000001,375431]');` }, [
    [1200, `(document.getElementById('savedChip').click(), 1)`, () => ''],
    [600, `({ badge: document.getElementById('favN').textContent, rows: document.querySelectorAll('#list .row').length, stored: JSON.parse(localStorage.getItem('cc_favs')).length })`,
      v => v.badge === '1' && v.rows === 1 && v.stored === 3 ? '' : `saved ${JSON.stringify(v)} (want badge 1, 1 row, all 3 ids still stored)`]]],
  ['saved stops: none in this area', { geo: DENIED, path: '/?at=44.80,-68.77&nosw=1', seed: `localStorage.setItem('cc_hero', '0'); localStorage.setItem('cc_favs', '[999000002,999000001,375431]');` }, [
    [1500, `(document.getElementById('savedChip').click(), 1)`, () => ''],
    [600, `({ title: document.getElementById('sheetTitle').textContent, empty: (document.querySelector('#list .empty') || {}).textContent || '' })`,
      v => /^1 saved/.test(v.title) && /Your saved stop isn.t in this area/.test(v.empty) ? '' : `saved here ${JSON.stringify(v)}`]]],
  // BUG-C14: Fastest charger with CCS chosen, by the CCS kW the rows show.
  ['power sort by the chosen plug', { w: 1280, h: 800, desktop: true, geo: DENIED, path: '/?at=34.05,-118.24&r=50&plug=ccs&nosw=1', seed: `localStorage.setItem('cc_hero', '0');` }, [
    [1500, `(() => { for (let i = 0; i < 6 && document.getElementById('sortLbl').textContent !== 'Fastest charger'; i++) document.getElementById('sortBtn').click(); return document.getElementById('sortLbl').textContent; })()`, v => v === 'Fastest charger' ? '' : `sort "${v}"`],
    [500, `[...document.querySelectorAll('#list .row')].slice(0, 12).map(r => +((r.querySelector('s.spd') || {}).textContent || '0').replace(/[^\\d]/g, ''))`,
      v => v.length >= 8 && v.every((x, i) => !i || x <= v[i - 1]) ? '' : `kW down the list ${JSON.stringify(v)}`]]],
  // BUG-C23: Escape on the first-run welcome card, nothing to go back to: the search box.
  ['Escape on the welcome card', { w: 1280, h: 800, desktop: true, geo: DENIED, key: 'Escape' }, [
    [1200, `({ hero: document.getElementById('hero').classList.contains('show') })`, v => v.hero ? '' : 'no welcome card on a first run'],
    [600, `({ hero: document.getElementById('hero').classList.contains('show'), focus: document.activeElement && document.activeElement.id })`,
      v => !v.hero && v.focus === 'placeIn' ? '' : `after Escape ${JSON.stringify(v)} (want the card closed, focus in #placeIn)`]]],
];

async function main() {
  if (!CHROME) { console.log('SKIP: Chrome not found'); return 0; }
  const srv = spawn('python3', ['-u', '-m', 'http.server', '0', '--bind', '127.0.0.1'], { cwd: ROOT });
  const port = await new Promise((res, rej) => { const hit = d => { const m = String(d).match(/port (\d+)/); if (m) res(+m[1]); };
    srv.stdout.on('data', hit); srv.stderr.on('data', hit); setTimeout(() => rej(new Error('server did not start')), 8000); });
  const prof = mkdtempSync(join(tmpdir(), 'cc-fit-'));
  const ch = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${prof}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
    '--host-resolver-rules=MAP *overpass* ~NOTFOUND, MAP overpass-api.de ~NOTFOUND, MAP nominatim.openstreetmap.org ~NOTFOUND, MAP router.project-osrm.org ~NOTFOUND', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => { ch.stderr.on('data', d => { const m = String(d).match(/DevTools listening on (ws:\/\/\S+)/); if (m) res(m[1]); });
    setTimeout(() => rej(new Error('chrome did not start')), 15000); });
  const ws = new WebSocket(wsUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const pend = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(m.error.message)) : p.res(m.result); } };
  const send = (method, params = {}, sessionId) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) })); });
  let fails = 0;
  // node tools/ui_fit_check.mjs [part of a case name]: only those cases.
  const only = process.argv[2], cases = CASES.filter(([name]) => !only || name.includes(only));
  for (const [name, o, steps] of cases) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId: S } = await send('Target.attachToTarget', { targetId, flatten: true });
    const ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }, S);
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text); return r.result.value; };
    const why = [];
    try {
      await send('Page.enable', {}, S); await send('Runtime.enable', {}, S);
      await send('Emulation.setTimezoneOverride', { timezoneId: o.tz || 'America/Los_Angeles' }, S);
      await send('Emulation.setFocusEmulationEnabled', { enabled: true }, S);
      await send('Emulation.setDeviceMetricsOverride', { width: o.w || 375, height: o.h || 812, deviceScaleFactor: o.desktop ? 1 : 2, mobile: !o.desktop }, S);
      if (!o.desktop) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, S);
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: o.theme || 'light' }] }, S);
      const add = source => send('Page.addScriptToEvaluateOnNewDocument', { source }, S);
      const at = o.at || '2026-12-10T12:30:00-08:00';
      await add(`(() => { const RD = Date, off = RD.parse(${JSON.stringify(at)}) - RD.now();
        class D extends RD { constructor(...a) { if (a.length) super(...a); else super(RD.now() + off); } static now() { return RD.now() + off; } } window.Date = D; })();`);
      await add(o.geo || DENIED);
      if (o.text) await add(TEXT(o.text));
      await add(`window.__errs = []; addEventListener('error', e => __errs.push(String(e.message)));`);
      await add(`if (!sessionStorage.__seeded) { sessionStorage.__seeded = 1; localStorage.clear(); localStorage.setItem('cc_theme', ${JSON.stringify(o.theme || 'light')}); ${o.seed || ''} }`);
      await send('Page.navigate', { url: `http://127.0.0.1:${port}${o.path || '/?nosw=1'}` }, S);
      for (let i = 0; i < 100; i++) { await sleep(100); if (await ev(`document.readyState === 'complete' && !!window.PITSTOP_DATA && !!document.getElementById('list')`).catch(() => false)) break; }
      let first = true;
      for (const [ms, expr, check] of steps) {
        await sleep(ms);
        if (o.key && !first) { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: o.key, code: o.key, windowsVirtualKeyCode: 27 }, S); await sleep(300); }
        const w = check(await ev(expr)); if (w) why.push(w); first = false;
      }
      const errs = await ev('__errs.join(" | ")'); if (errs) why.push('JS errors: ' + errs);
    } catch (e) { why.push('error: ' + e.message); }
    await send('Target.closeTarget', { targetId }); await send('Target.disposeBrowserContext', { browserContextId });
    if (why.length) { fails++; console.log(`FAIL  ${name}\n        ${why.join('; ')}`); } else console.log(`ok    ${name}`);
  }
  ws.close(); ch.kill(); srv.kill();
  await sleep(300); try { rmSync(prof, { recursive: true, force: true }); } catch (e) { /* Chrome still closing its files */ }
  console.log(fails ? `ui fit: ${fails}/${cases.length} cases fail` : `ui fit: ${cases.length}/${cases.length} cases pass`);
  return fails;
}
main().then(n => process.exit(n), e => { console.error(e); process.exit(99); });
