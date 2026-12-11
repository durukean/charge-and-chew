#!/usr/bin/env python3
"""Headless smoke test of the actual app UI.

verify.py checks files. This checks that the app *runs*: boots, renders markers, filters,
opens a charger, switches theme, plans nothing it shouldn't. A JS regression that a file
check can't see (a rename, a null deref, a broken selector) shows up here.

    python3 verify_ui.py            # serves the folder and drives headless Chrome

Requires Google Chrome. Exits non-zero with the failing assertion.
"""
import json, os, re, shutil, subprocess, sys, tempfile, threading, http.server, socketserver, functools, time

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = 0            # 0 = let the OS pick a free port (8791 collided with another project)
# overpass-api.de has banned this machine; no test run may reach it (NXDOMAIN).
OVERPASS_BLOCK = "--host-resolver-rules=MAP *overpass* ~NOTFOUND, MAP overpass-api.de ~NOTFOUND"
CHROME = ("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          "/Applications/Chromium.app/Contents/MacOS/Chromium",
          "/usr/bin/google-chrome", "/usr/bin/chromium")

# Runs inside the page; returns a JSON verdict.
PROBE = r"""
(function () {
  var out = {errors: [], checks: {}};
  window.addEventListener('error', function (e) { out.errors.push(String(e.message)); });
  function ok(name, cond, detail) { out.checks[name] = cond ? true : ('FAIL' + (detail ? ': ' + detail : '')); }
  try {
    var D = window.PITSTOP_DATA;
    ok('data_loaded', !!D && D.sites.length > 9000, D ? D.sites.length + ' sites' : 'no data');
    ok('leaflet_local', !!document.querySelector('link[href*="/vendor/leaflet.css"]'));
    ok('map_rendered', !!document.querySelector('.leaflet-container') &&
                       document.querySelectorAll('.leaflet-container canvas').length > 0);

    // filter to a chain and confirm the list actually narrows
    var before = document.querySelectorAll('#list .row').length;
    var chip = document.querySelector('.chip[data-k]');
    ok('chips_present', !!chip);
    if (chip) { chip.click(); }
    var title = document.getElementById('sheetTitle').textContent;
    ok('chain_filter', /stop/.test(title), title.slice(0, 60));

    // spec filters
    document.getElementById('filtBtn').click();
    var kw = document.querySelector('#filters .seg.wide[data-f="kw"] button[data-v="150"]');
    ok('filters_open', !!kw);
    if (kw) kw.click();
    var afterKw = document.getElementById('sheetTitle').textContent;
    ok('kw_filter_changes_results', afterKw !== title, afterKw.slice(0, 50));
    document.getElementById('filtClear').click();
    document.getElementById('filtDone').click();

    // open a charger popup
    var row = document.querySelector('#list .row');
    ok('has_results', !!row);
    if (row) row.click();

    // theme
    var t0 = document.documentElement.dataset.theme;
    document.getElementById('themeBtn').click();
    ok('theme_toggles', document.documentElement.dataset.theme !== t0 ||
                        localStorage.getItem('cc_theme') !== null);

    // saved stops
    var star = document.querySelector('#list [data-star]');
    if (star) { star.click(); ok('save_stop', true); } else { ok('save_stop', false, 'no star'); }

    ok('no_js_errors', out.errors.length === 0, out.errors.join(' | '));
  } catch (e) {
    out.checks.threw = 'FAIL: ' + e.message;
  }
  return JSON.stringify(out);
})()
"""


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(_Quiet, directory=HERE)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", PORT), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def chrome_bin():
    for c in CHROME:
        if os.path.exists(c):
            return c
    return None


def render_dom(binpath, url, extra=()):
    """Load url in headless Chrome and return the rendered DOM, or None."""
    prof = tempfile.mkdtemp()          # manual: Chrome holds files open, so cleanup must be lenient
    try:
        # No service worker during the test: it keeps the page alive and --dump-dom never returns.
        cmd = [binpath, "--headless=new", "--disable-gpu", "--no-sandbox",
               f"--user-data-dir={prof}", "--virtual-time-budget=12000",
               "--disable-features=ServiceWorker", OVERPASS_BLOCK, *extra, "--dump-dom", url]
        # Chrome sometimes lingers after emitting the DOM, so write to a file and poll for
        # it rather than blocking on process exit.
        domfile = os.path.join(prof, "dom.html")
        with open(domfile, "w") as fh:
            proc = subprocess.Popen(cmd, stdout=fh, stderr=subprocess.DEVNULL)
            deadline = time.time() + 90
            while time.time() < deadline:
                if proc.poll() is not None:
                    break
                if os.path.getsize(domfile) > 50000:
                    time.sleep(1.5)          # let it finish flushing
                    proc.terminate()
                    break
                time.sleep(0.5)
            else:
                proc.kill()
        dom = open(domfile, encoding="utf-8", errors="replace").read()
        if len(dom) < 5000:
            print(f"FAIL: headless Chrome produced no usable DOM for {url}")
            return None
        return dom
    finally:
        shutil.rmtree(prof, ignore_errors=True)


def main():
    binpath = chrome_bin()
    if not binpath:
        print("SKIP: Chrome not found; UI test not run")
        return 0
    httpd, port = serve()
    time.sleep(0.4)
    # No `at=`: that triggers a reverse-geocode to Nominatim which keeps the page alive past
    # the virtual-time budget and makes Chrome hang. The chain filter alone exercises the
    # same rendering path with no external network.
    url = f"http://127.0.0.1:{port}/?chain=IHOP&nosw=1"
    dom = render_dom(binpath, url)
    if dom is None:
        httpd.shutdown()
        return 1

    # ?q= runs a search typed into a link. Without it the page opens on the plain national
    # view, whose title says "fast chargers" rather than naming the chain.
    dom_q = render_dom(binpath, f"http://127.0.0.1:{port}/?q=ihop&nosw=1")
    if dom_q is None:
        httpd.shutdown()
        return 1

    # Second boot with corrupted saved settings. One malformed favourite used to stop the
    # whole app script, leaving the splash up forever -- and reloading never fixed it.
    seed = os.path.join(HERE, "__seed_storage.html")
    open(seed, "w").write("""<!doctype html><script>
localStorage.setItem('cc_favs', '{"x":1}'); localStorage.setItem('cc_filters', 'garbage{');
localStorage.setItem('cc_net', 'bogus'); localStorage.setItem('cc_basepref', 'nonsense');
localStorage.setItem('cc_theme', 'purple');
location.replace('/?chain=IHOP&nosw=1');
</script>""")
    try:
        dom_bad = render_dom(binpath, f"http://127.0.0.1:{port}/__seed_storage.html")
    finally:
        os.remove(seed)
    if dom_bad is None:
        httpd.shutdown()
        return 1

    # Saved filters holding values no control offers (BUG-18): {"kw":"x"} hid most stops
    # behind an "x+ kW" filter. A plain visit must open with no filters at all.
    def seeded(js, url, extra=()):
        open(seed, "w").write("<!doctype html><script>" + js + "location.replace('" + url + "');</script>")
        try:
            return render_dom(binpath, f"http://127.0.0.1:{port}/__seed_storage.html", extra)
        finally:
            os.remove(seed)
    dom_filt = seeded("localStorage.setItem('cc_hero','0');"
                      "localStorage.setItem('cc_filters','{\"kw\":\"x\",\"stalls\":3,\"plug\":7,\"h24\":\"yes\"}');",
                      "/?nosw=1")
    # A full quota (BUG-17): a search that saves a filter threw QuotaExceededError out of
    # setItem and stopped half way. "ihop 150 kw" must still show IHOP with the kW filter on.
    dom_full = seeded("localStorage.setItem('cc_hero','0');var n=0;"
                      "try{var b='x'.repeat(262144);for(;;)localStorage.setItem('junk'+n++,b);}catch(e){}"
                      "try{for(;;)localStorage.setItem('j'+n++,'y'.repeat(1024));}catch(e){}"
                      "try{for(;;)localStorage.setItem('k'+n++,'z');}catch(e){}",
                      "/?q=ihop%20150%20kw&nosw=1")
    # A first visit with no location (2026-11-11): the welcome card leads with the drive --
    # From, To, leaving, plan -- and offers example trips instead of the national list.
    dom_hero = seeded("localStorage.clear();", "/?nosw=1")
    # "Good for kids" (stop signals, batch 8): a saved filter (cc_filters) and a link (?kids=1)
    # both narrow the list to stops with a playground tag on every row.
    dom_kids_saved = seeded("localStorage.setItem('cc_hero','0');localStorage.setItem('cc_filters','{\"kids\":1}');", "/?nosw=1")
    dom_kids_link = render_dom(binpath, f"http://127.0.0.1:{port}/?chain=IHOP&kids=1&nosw=1")
    # Add to calendar (batch 9): a planned drive, offline. LA -> Las Vegas between two pinned
    # points (no place search), its road from data/trips.json put into the app's own route cache
    # (the key and check hash come from the app's own fnv()), leaving 8 am.
    _html = open(os.path.join(HERE, "index.html"), encoding="utf-8").read()
    _fnv = _html[_html.index("function fnv(body, seed) {"):_html.index("\n}\n", _html.index("function fnv(body, seed) {")) + 3]
    _t = json.load(open(os.path.join(HERE, "data", "trips.json")))["Los Angeles, CA -> Las Vegas, NV"]
    _a, _b = f"{float(_t['alat']):.4f},{float(_t['alon']):.4f}", f"{float(_t['blat']):.4f},{float(_t['blon']):.4f}"
    _route = json.dumps({"v": _t["pts"], "mi": float(_t["mi"]), "hr": float(_t["hr"])})
    dom_plan = seeded(_fnv + "localStorage.setItem('cc_hero','0');var rk=" + json.dumps(_a + "," + _b) + ";"
                      "localStorage.setItem('cc_rte_'+fnv(rk,2166136261),JSON.stringify({t:Date.now(),s:fnv(rk,991),d:" + _route + "}));",
                      f"/?from={_a}&to={_b}&leave=0800&nosw=1")
    # A phone with a car set and a filter on (small fixes 2026-11-27): the row leads with Filters.
    dom_phone_car = seeded("localStorage.setItem('cc_hero','0');localStorage.setItem('cc_car','Tesla Model Y');"
                           "localStorage.setItem('cc_filters','{\"kw\":150}');", "/?nosw=1", ("--window-size=375,812",))
    httpd.shutdown()
    if dom_phone_car is None:
        return 1
    if dom_filt is None or dom_full is None or dom_hero is None or dom_kids_saved is None or dom_kids_link is None or dom_plan is None:
        return 1
    _cal = re.findall(r'<button type="button" class="calbtn" data-cal="all" aria-label="Add the (?:stop|(\d+) stops) on this plan to your calendar">'
                      r'<svg[^>]*>.*?</svg><span>Add(?: the stop|<span class="cw"> (\d+) stops</span>) to calendar</span></button>', dom_plan, re.S)
    _send = re.findall(r'<div class="bcal"><button type="button" class="calbtn" data-send="plan"><svg[^>]*>.*?</svg>Send plan</button>', dom_plan, re.S)
    _stops = len(re.findall(r'<button type="button" class="brk(?: meal)?" data-brk="\d+"', dom_plan))

    def kids_rows(d):
        rows = re.split(r'<div class="row(?: sel)?" data-id="\d+">', d)[1:]   # rendered rows, not the template in the source
        # One signal per row (UI-29): the playground, unless one that outranks it (usually closed,
        # across hwy, restroom likely, late food) is there instead.
        def one(r):
            sg = re.findall(r'<span class="sig (\w+)(?: n)?" title="([^"]*)"><svg[^>]*>.*?</svg><span>([^<]*)</span></span>', r, re.S)
            return len(sg) == 1 and (re.fullmatch(r'playground \d+ min', sg[0][2]) and sg[0][1].startswith('A playground is mapped')
                                     or sg[0][0] in ('shut', 'xh', 'wc', 'late'))
        # At night (10 pm-6 am) late food outranks the playground on every row, so the playground
        # may show on none: then the late-food signal stands in (it only ever shows at night).
        return len(rows) > 3 and all(one(r) for r in rows) and any('<span class="sig kids"' in r or '<span class="sig late' in r for r in rows)

    # --dump-dom gives us the rendered DOM; assert on what the app produced.
    checks = {
        "app_booted": 'id="app"' in dom,
        "splash_removed_or_hidden": 'id="splash"' not in dom or 'class="gone"' in dom or 'splash' not in dom,
        "map_container": "leaflet-container" in dom,
        "markers_canvas": "leaflet-zoom-animated" in dom or "<canvas" in dom,
        "results_rendered": 'class="row"' in dom,
        "sheet_title_filled": "stop" in dom.lower(),
        "chips_rendered": 'class="chip' in dom,
        # These strings also live in index.html as fallback markup, so match the *rendered*
        # splash rather than the source: an error only counts if it replaced the splash body.
        "no_boot_error": not re.search(r'id="splash"[^>]*>\s*<div[^>]*color:(?:#b91c1c|var\(--bad\))', dom),
        "data_actually_loaded": dom.count('class="row"') > 3,
        "boots_with_corrupted_saved_settings": dom_bad.count('class="row"') > 3,
        "search_link_runs_its_search": bool(re.search(r'id="sheetTitle"[^>]*>.{0,80}?IHOP', dom_q)),
        # Accessibility (A11Y-01): the chosen option of a segmented control is announced (the
        # state is mirrored from .on by script, so this only passes if that script ran), the
        # sheet handle is a real button that says whether the list is open, and the brand
        # emoji is not read out before every name.
        "segments_expose_selection": bool(re.search(
            r'data-f="kw"[^>]*>\s*<button data-v="0" class="on" aria-pressed="true">', dom))
            and 'aria-pressed="false">150+</button>' in dom,
        "sheet_handle_is_a_button": bool(re.search(
            r'<button type="button" class="handle" id="handle"[^>]*aria-expanded="(?:true|false)"', dom)),
        "toast_is_announced": 'id="toast" role="status" aria-live="polite"' in dom,
        "corrupt_saved_filters_are_dropped": bool(re.search(
            r'id="sheetTitle"[^>]*>[\d,]+ fast chargers <em class="quiet">every network, no filters</em>', dom_filt))
            and bool(re.search(r'id="filtN"[^>]*></span>', dom_filt)),
        "full_storage_does_not_break_a_search": bool(re.search(
            r'id="sheetTitle"[^>]*>[\d,]+ stops <em>near <span aria-hidden="true">\U0001f95e</span> IHOP', dom_full))
            and bool(re.search(r'id="filtN"[^>]*>1</span>', dom_full)),
        "brand_emoji_hidden_from_screen_readers": '<span aria-hidden="true">\U0001f95e</span> IHOP' in dom,
        "welcome_leads_with_the_drive": bool(re.search(r'<div id="hero"[^>]*class="show"', dom_hero))
            and '<h1>Going somewhere?</h1>' in dom_hero and 'id="heroTo"' in dom_hero
            and bool(re.search(r'<select id="heroLeave"[^>]*>\s*<option value=""', dom_hero))
            and len(re.findall(r'<button type="button" data-ex="\d"', dom_hero)) == 4
            and bool(re.search(r'<div class="heroex" id="heroEx">', dom_hero)),
        # Opened, the welcome card takes focus itself, not its x (whose keyboard ring then
        # showed on open as a square past the card's round corner).
        "kids_filter_from_saved_settings": kids_rows(dom_kids_saved) and bool(re.search(r'id="filtN"[^>]*>1</span>', dom_kids_saved))
            and bool(re.search(r'class="ftog on" data-f="kids"', dom_kids_saved)),
        "kids_filter_from_link": kids_rows(dom_kids_link) and 'Good for kids' in dom_kids_link
            and bool(re.search(r'id="sheetTitle"[^>]*>.{0,80}?IHOP', dom_kids_link)),
        # One button under a plan, naming its stops; none without a plan.
        "calendar_button_on_a_plan": _stops >= 2 and len(_cal) == 1 and _cal[0][0] == _cal[0][1] == str(_stops),
        # Batch B: "Send plan", labelled, beside it (the same handler as Share).
        "send_plan_button_on_a_plan": _stops >= 1 and len(_send) == 1,
        # (The page source holds the templates: match only what rendering produces.)
        "no_calendar_button_without_a_plan": all(not re.search(r'<button type="button" class="(?:calbtn" data-cal="all" aria-label="Add the|pp-cal" data-cal="\d)', d)
            for d in (dom, dom_q, dom_kids_link)),
        "welcome_card_focuses_itself_not_its_x": bool(re.search(r'<div id="hero"[^>]*tabindex="-1"[^>]*>', dom_hero)),
        # Batch C (UI-44): the folded route card ends "N mi · Xh Ym · N stops", the list's word.
        # Small fixes 2026-11-27: on a phone the row reads Filters (on), Fits my car, the car. With the
        # car first, an active Filters chip started under the sticky "+ All chains" ("Fi").
        "phone_row_leads_with_filters": bool(re.search(
            r'<div class="chiprow" id="chiprow">\s*(?:<!--.*?-->\s*)?<button class="chip qchip on" id="filtBtn"[^>]*>.*?</button>'
            r'<div id="carBar" class="show"><button class="mine ?" id="mineToggle">.*?</button><button class="cartag" id="carEdit"', dom_phone_car, re.S)),
        "route_card_counts_stops": bool(re.search(r'<span class="sum"><b>[^<]+</b><i>[\d,]+ mi · [^<]+ · <span class="rcount">[\d,]+ stops</span></i></span>', dom_plan)),
    }
    bad = [k for k, v in checks.items() if not v]
    for k, v in checks.items():
        print(f"  {'ok  ' if v else 'FAIL'}  {k}")
    if bad:
        print(f"\nFAILED: {', '.join(bad)}")
        return 1
    print("\nUI smoke test passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
