#!/usr/bin/env bash
# Every test suite, stopping at the first failure. Use it as the gate before a commit:
#
#   ./check.sh && git commit ...
#
# A loop that printed each suite's result and carried on once let a failing run be committed
# and pushed; this exits non-zero instead.
set -euo pipefail
cd "$(dirname "$0")"
run() { printf '%-28s' "$1"; out=$("${@:2}" 2>&1) || { echo "FAIL"; echo "$out" | tail -25; exit 1; }; echo "ok  ($(echo "$out" | tail -1 | sed 's/^ *//'))"; }
run "verify.py"          python3 verify.py
run "verify_search.py"   python3 verify_search.py
run "verify_hours.py"    python3 verify_hours.py
run "verify_ui.py"       python3 verify_ui.py
# Where searches END UP (a located user, a remembered area, no location), offline. The full
# version needs the internet: node tools/search_audit.mjs
run "search_audit --quick" node tools/search_audit.mjs --quick
# The /trip/ pages' 8 am plan against the app's own breaks card on the same drive, offline
# (the route answered from data/trips.json). Every trip: node tools/trip_plan_check.mjs
run "trip_plan_check --quick" node tools/trip_plan_check.mjs --quick
# The route corridor (app and planner.py) against brute force, northern and southern drives
# at 5/10/25 mi, offline (~5 s).
run "corridor_check.mjs"  node tools/corridor_check.mjs
# Typed searches and opened links end to end, offline: a state view, the toasts, the address bar,
# the share text (batch D, ~2 min).
run "search_flow_check.mjs" node tools/search_flow_check.mjs
# The first minute, offline: the welcome card while the location prompt is up, a chain tile
# with no location, the night leaving row on a phone (~25 s).
run "first_run_check.mjs" node tools/first_run_check.mjs
# Batch E layout, offline: the stop card's food on a small phone and scrolled, Larger Text at
# 150/200/310% (the shell's own text-size-adjust), the breaks rows, saved badge, power sort (~1 min).
run "ui_fit_check.mjs"   node tools/ui_fit_check.mjs
run "sw_test.mjs"        node sw_test.mjs
# Offline for real: the server stopped (not emulated), guide pages never opened must reach the
# app (BUG-C02, ~15 s).
run "offline_check.mjs"   node tools/offline_check.mjs
# The plan for your car, and recent/saved drives, end to end, offline (~90 s).
run "drives_check.mjs"    node tools/drives_check.mjs
# Hidden chargers, zooming, the list that fills in behind the tap, old browsers (~20 s).
run "map_check.mjs"       node tools/map_check.mjs
run "analytics_check.mjs" node tools/analytics_check.mjs
run "publish.py"         python3 publish.py
rm -rf _site
echo "all suites passed"
