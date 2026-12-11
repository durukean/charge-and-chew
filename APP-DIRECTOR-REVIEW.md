# Charge & Chew: app review, 2026-11-10

Three read-only audits run in parallel, merged here:
- **Bugs and performance** (`.director/bugs.md`): CDP-driven headless Chrome, phone emulation at 4x CPU, Fast 3G, offline.
- **UI and accessibility** (`.director/ui.md`): 5 viewports, light and dark, 33 screenshots in `.director/screens/`.
- **Product, market and growth** (`.director/design.md`): hands-on use, competitor research, user-pain evidence, all with sources.

Code audited: `795bb53a5`, which is live on chargeandchew.com. Line numbers in the audit files refer to that commit.

---

## First impressions

- **The idea is sound and differentiated.** Every competitor (PlugShare, ABRP, Tesla, Google Maps, Apple Maps, ChargePoint, Chargeway) stops at a "Dining nearby" checkbox. None answers "which stop has In-N-Out, how far a walk, and will it be lunchtime when I get there". The new meal-timed breaks are the one thing nobody else does.
- **The product is ahead of its distribution.**
  - Traffic is about 40 visits a day.
  - There's no Search Console and almost no inbound links.
  - The launch posts are unposted, and the app has 0 App Store ratings.
  - Recent effort has gone into search long-tail fixes.
- **The first run asks the wrong question.**
  - The welcome dialog leads with "Browse all chains", though typed chain searches are rare and routes are the fastest-growing action.
  - Without location, the user gets a random national list.
- **The route view buries its best part.**
  - Two or three smart breaks sit on top of 250 raw rows that start at "mile 0", including port-split duplicates (four "City_Of_Vernon 1850 E25Th-…" rows).
  - "Leaving now" at night produces a plan of "12:10 am Break, next day", which looks broken.
- **The craft is real.**
  - The colour grammar: green means charging, amber means food.
  - The network marks, the dark theme, and the stop card's line ("23 min here, time for a coffee run at Starbucks").
  - No crashes or console errors in any normal flow, and no memory growth over a long session.

## Research summary

- **Demand evidence.** A Mach-E owner built a "dining while charging" custom GPT (July 2026) because nothing did this well.
  - Road-trip complaints centre on restrooms, night closures, kids, and stops too short for a real meal.
  - Vendor surveys: 63% prefer chargers near dining.
  - Industry: stations near amenities see several times the use, and chains are launching charge-and-dine (Bojangles, Subway, Waffle House).
- **The threat.** Google Maps plus Gemini could ship "chargers with lunch" one day. The defence is chain-level, walk-timed, meal-timed depth, and being the source AI answers cite first.
- **Timing.** Thanksgiving is Nov 26, the heaviest road-trip week and exactly the "where do we eat on the drive" moment. Nov 17–25 is the window for a push.

## Scorecard (1–10)

| Lens | Score | Why |
|---|---|---|
| Value | 7 | A unique answer, now meal-timed, but needed mainly on infrequent long drives |
| UX | 6 | Excellent natural-language search and routing. The first run is chain-first, the raw route list buries the plan, and night plans look broken |
| Visual design | 7.5 | A coherent, warm system; small rough edges (broken brand names, tile seams, misaligned edges) |
| Accessibility | 6.5 | Good focus system and dialogs. Toasts and segmented controls are silent to screen readers, no headings, map motion ignores reduced motion |
| Performance | 7 | Boot is fine: ~530 ms main task at 4x, LCP 1.1 s, CLS 0. Taps take 50–60 ms. But a **2.4–3.7 s freeze** when changing the corridor on long routes, and the list takes 9.4 s on Fast 3G for a first visit (data.js is 1.08 MB gzipped) |
| Trust / data quality | 6 | Honest sourcing. Duplicate rows, straight-line walks, and opening hours judged in the phone's time zone |
| Growth readiness | 3 | No Search Console, no links, unposted drafts, 0 reviews, shares unfurl a generic card and lose the leaving time |

---

## Top 3 highest-leverage changes

1. **Make "Meals on the way" the product, and finish it.**
   - Fix its visible failures:
     - break taps that do nothing past 300 rows;
     - "next day" on day 3;
     - clocks with no time at stops;
     - hours checks that ignore the leaving time.
   - Default the leaving time sensibly at night, put it in the URL, collapse the route list to the best stop per stretch, and make "Plan a drive" the first-run hero.
   - It's the moat, and routes are already the growth action.
2. **A Thanksgiving distribution push (Nov 17–25).**
   - **You:** Search Console and Bing, the launch posts reframed as "where to eat on an EV road trip", and answering existing "where to stop between X and Y" threads.
   - **Me:**
     - trip pages v2, with meal-timed itineraries and Q&A, expanded from 44 to ~150 drives;
     - a share that sends the plan as text and links the trip page;
     - a review prompt that can actually fire.
3. **Remove the long-route freeze, then a quality pass.**
   - The corridor/route-planning loop is O(stops × route points): 2.4–3.7 s on a phone for LA→NY. Bucketing by grid cell should make it tens of ms.
   - Then:
     - one CSS rule for the map tile seams;
     - non-breaking brand names ("In-N-" / "Out");
     - a one-pass accessibility fix (live toasts, `aria-checked`, headings, reduced-motion map).

---

## Bug list

**S1: broken, or a confidently wrong answer**

| ID | Bug |
|---|---|
| BUG-01 | On routes with more than 300 stops, most break buttons do nothing when tapped. The handler looks for a list row, but only 300 rows render. LA→NY: 17 of 23 dead. |
| BUG-02 | Multi-day drives say only "next day" for day 3 and for the arrival (a 49 h drive "arrives ~1:55 am · next day"). |

**S2: wrong in specific cases, or a real barrier**

| ID | Bug |
|---|---|
| BUG-03 | Break clocks count driving time only. "Dinner 6:00 pm" on LA→Denver is really about 8 pm; arrival is 3+ h late. |
| BUG-04 | The stop card's open/closed check uses now + drive time, not the chosen leaving time, so it contradicts the breaks card. |
| BUG-05 | Opening hours are judged on the phone's clock. An East Coast place shows "Open until 23:00" at 12:25 am local. |
| BUG-06 | Your own location is written into the URL. Reload after moving and you're stuck on the old spot as a pin. |
| BUG-07 | "great falls" does nothing ("great" and "falls" are both stripped). The same applies to Great Bend and Great Neck. |
| BUG-08 / 09 | "college station tx" goes to the middle of Texas; "chargers in college station" searches universities near you. |
| BUG-10 | "union station" goes to Union County, IL; "penn station la" goes to New Orleans. |
| PERF-01 | Changing the corridor, or planning a long route, freezes the phone for 2.4–3.7 s (LA→NY) or 1.2–1.6 s (Seattle→San Diego). |
| UI-03 | The breaks card's key information is its smallest text: 10.5 px meal labels, "Break, next day" wrapping, "mile N" cut off, no chevron. |
| UI-04 | Two different "longest" figures (charger gap and break leg) are stacked and read as one. |
| UI-05 | Brand names break at the hyphen ("In-N-" / "Out"), in the app and on /near/ pages. |
| UI-06 | The chain picker clips "McDonald'" and "Whataburger" with no ellipsis. |
| UI-07 | Faint tile seams form a grid over every light map (fractional zoom). |
| A11Y-01 | Toasts are never announced (no live region). Segmented controls don't say which option is selected. |
| ~~UI-01/02~~ | **Fixed in 795bb53a5:** the Leaving picker is now 16 px and 44 px tall on touch (no iOS zoom) and keeps focus after a change. |

**S3: minor or cosmetic**

- **Breaks:**
  - BUG-11: filler breaks bunch up, 60 minutes apart.
  - BUG-12: 2:35 am breaks at Starbucks; nothing considers night hours.
  - BUG-13: the leaving time is not in share links, and the picker only offers 5 am–10 pm.
  - BUG-14: three interstate spots get the wrong time zone (Ontario OR, West Wendover NV, western Kansas).
  - UI-13: a break promises Wendy's, but the stop card hides it under "+14".
  - UI-22: the breaks card fills a small phone's whole sheet.
- **Routes:**
  - BUG-15: clearing a route drops you on the national view.
  - UI-17: on desktop in route mode, the chips sit above the route card.
- **Offline, storage and links:**
  - BUG-16: offline search says "OpenStreetMap is busy".
  - BUG-17: a full localStorage throws on save or filter change.
  - BUG-18: corrupted saved filters show "205 undefined chargers".
  - BUG-19: `c=-5` in a link is accepted as the corridor.
- **Service worker:**
  - BUG-20: it caches one ~418 KB index.html per distinct URL.
  - BUG-21: the tile cache has never stored a tile (opaque responses).
- **Layout and polish:**
  - UI-08: sheet left edges are off by 1–6 px.
  - UI-09: a sliced chip shows under "+ All chains".
  - UI-10: the radius control has no unit.
  - UI-11: tap targets under 44 pt (chips 40 px; the handle is 18 px and the only drag target).
  - UI-12: hover sticks on touch.
  - UI-14: five badge styles in one row.
  - UI-15: in dark mode, an off switch looks lit.
  - UI-16: About links are green.
  - UI-18: the tablet width stretches the phone layout.
  - UI-19: terminology drifts ("stops" vs "chargers"; "instant", "live", "brand" tags).
  - UI-20: static page lead text is quieter than the body.
  - UI-21: the 404's 🔌 is invisible in dark.
  - UI-23: two labels are just under AA contrast (gap note 4.47:1, mile label).
- **Suspects:**
  - UI-24: "Search this area" appears without the map moving.
  - UI-25: cancelling the share sheet shows the wrong toast.

---

## Prioritized backlog (impact ÷ effort; S1 first; duplicates merged)

`[needs-approval]` means it changes product behaviour, positioning, what Google indexes, or the release. The rest are fixes.

| # | Item | Covers | Effort | Tag |
|---|---|---|---|---|
| 1 | A break tap opens the stop even beyond 300 rows (same path as `?stop=`) | BUG-01 | S | fix |
| 2 | Day labels: "next day" / "day 3" / weekday, for stops and arrival | BUG-02 | S | fix |
| 3 | Bucket route points by grid cell in `applyCorridor` (seconds → tens of ms) | PERF-01 | S–M | fix |
| 4 | Time at stops in break clocks (~20 min per break, ~40 per meal); `fillHours` uses the leaving time; hours judged in the stop's own time zone | BUG-03/04/05 | M | fix |
| 5 | Breaks card polish: 12 px amber meal pill, day change marked once, mile under the clock, chevron, gap shown as a row in the timeline, break → stop card leads with the promised chain | UI-03/04/13, BUG-11/14 | S–M | fix |
| 6 | Leaving time in the URL (`leave=`) and share links; picker covers all hours | BUG-13 | S | fix |
| 7 | Search: "great falls", "college station tx", "chargers in college station", "union station" (whole-town match before stripping; stations as landmarks), with regression cases | BUG-07–10 | S–M | fix |
| 8 | Map tile seams (one CSS rule); non-breaking brand names (app + build.py); chain picker name layout | UI-05/06/07 | S | fix |
| 9 | Accessibility pass: toast live region, `aria-checked` segments, handle as a button, headings, `aria-hidden` emoji, reduced-motion map | A11Y-01, UI-11 | S–M | fix |
| 10 | Don't write your own location into the URL (only add it when sharing) | BUG-06 | S | fix |
| 11 | Robustness: guarded storage writes, validated saved filters and `c=`, offline message, route × restores the previous area | BUG-15–19 | S | fix |
| 12 | Service worker: one shell cache entry (`ignoreSearch`); make tiles cacheable (`crossOrigin`) or delete the dead branch | BUG-20/21 | S | fix |
| 13 | Sheet rhythm: one 16 px gutter, chip fade, 44 px chips, one badge style, unit on radius, hover only on hover devices, dark switch | UI-08–12/14/15 | M | fix |
| 14 | **Smart departure default**: at night, plan for tomorrow 8 am (with "now" one tap away) | design #1 | S | needs-approval |
| 15 | **Route list collapsed** to the best stop per stretch, "Show all 250" below; merge port-split duplicate stations in `build_data.py` | design #1 | M | needs-approval |
| 16 | **First run route-first**: "Going somewhere? From → To, leaving 8 am" as the hero; chain grid below; no random national list without location (example trips instead) | design #1 | M | needs-approval |
| 17 | **Share the plan**: itinerary text ("leaving 8:00 · 12:10 lunch Primm, Carl's Jr. 3 min…"), link the /trip/ page when one exists, `ref=share` | growth #10 | S–M | needs-approval |
| 18 | **Review prompt that can fire**: after a planned route + Directions, not "5 opens on 2 days"; "Rate the app" in About | growth #6 | S | needs-approval (iOS build) |
| 19 | **Trip pages v2**: meal-timed itinerary ("leave at 8 am: breakfast in Hesperia…") + Q&A with FAQ markup; expand 44 → ~150 drives | growth #9 | M–L | needs-approval |
| 20 | Captioned App Store screenshots, meal plan first | growth #8 | S–M | needs-approval |
| 21 | "Road Food Index" data page for press (chain and interstate rankings, longest gaps) + `llms.txt` | growth #5/17 | M | needs-approval |
| 22 | City pages `/in/<metro>/` for the top ~100 metros | growth #11 | M–L | needs-approval |
| 23 | Noindex thin chain×state pages, **after** Search Console shows which earn impressions | growth #12 | S | needs-approval |
| 24 | 1.1.1 iOS build carrying all of the above (1.1.0 is still in review) | release | M | needs-approval |

**Only you can do these** (no code):
- Set up Google Search Console and Bing Webmaster Tools, and submit the sitemap. This is a DNS TXT record at GoDaddy, which I can add in your Chrome once you sign in and approve.
- Post the launch post, reframed for Thanksgiving, one community at a time: r/electricvehicles, TMC, macheforum (reply in the custom-GPT thread), Rivian and IONIQ/EV9 forums.
- Do a Show HN, and pitch the data story to Electrek, InsideEVs and food trade press.
- Create an App Store In-App Event ("Thanksgiving road trip: plan your meal stops") and submit a featuring nomination.
- Reach out to EV clubs and YouTube road-trippers.

## Next-level ideas (proposals only)

1. **Stop signals:**
   - "food open late", from hours plus a 24h chain list;
   - "restroom likely", rule-based and labelled "likely";
   - "good for kids", from playgrounds within 300 m.

   These answer the top road-trip complaints.
2. **Add to Calendar** for each meal stop (`.ics` on web, EventKit on iOS): an exportable plan with no backend.
3. **iOS Live Activity / widget: "Next meal stop".** Driven by elapsed time, with no background location. Build it after trips prove out.
4. **Honest walk times:** a detour factor, and flagging pairs that cross a freeway (the data build has motorway geometry).
5. **Monetization, after ~1,000 visits/day:**
   - Fits: a tip jar or one-time Supporter purchase, a hotel affiliate for overnight stops on multi-day drives, a B2B "Road Food Index" dataset.
   - Avoid: display ads, paywalls, paid placement.

## What not to change

- Zero backend, no account, free; the privacy posture (location never leaves the device).
- No charge-state routing and no live availability. "Where the good stops are", not "when you must charge".
- The colour grammar (green = charging, amber = food, ink = selection), the network marks (style, not logos), the flat hairline rows, and Bricolage + Inter.
- The dark theme, the stop card and its dwell line, the empty state with one action, and the Filters sheet footer.
- The 16 px touch inputs, the focus-visible system, the dialog focus trap, safe areas, and the 40% sheet framing.
- Offline bundled data. It works in dead zones where competitors don't.

## Note on the "freeze search work" advice

The product review recommends pausing search long-tail work for distribution. That conflicts with your earlier goal of search working for any query. It's your call. My suggestion: fix the four confirmed search bugs (item 7), keep the audit suites as a regression net, and move new effort to items 1–6 and the Thanksgiving push.

---

## Changes made: batch 4 (2026-11-11, approved product items 14–18)

Each change: gate `./check.sh` green before its commit, a guard in `verify.py` / `verify_ui.py` / `tools/breaks_check.mjs`, every guard mutation-tested (break the code, confirm the guard fails, restore). Screenshots at 375 px and 1280 px, light and dark, before and after.

| Item | What changed | Why | Verified by |
|---|---|---|---|
| 0a | The fade beside "+ All chains": the chip sits in a sticky `.moreend` whose backing runs under the whole chip and past the row's top and bottom (clipped by the row), fading out over 40 px; none at the scroll end | The fade was a box with hard edges, and chips showed past the chip's round corners | Close-up crops at 375 light/dark and desktop; `verify.py` (markup and CSS) |
| 0b | `r=` is one of 10/25/50 (from a link or a saved area), else 25 | `r=-5` searched within −5 mi and lit no button | Browser: −5, 7, abc → 25; `verify.py` |
| 0c | Offline, a station or landmark search says it needs a signal | "union station" went to Union, NJ with no signal | `search_audit` `@nosignal` cases (run by `--quick`) |
| 14 | Between 8 pm and 5 am at the drive's start, Leaving defaults to "tomorrow 8:00 am" ("this morning 8:00 am" after midnight), right under "now". A short evening drive done by 11 pm stays "now". `leave=` always wins; `leave=now` holds at night; the default is not written to the link | "12:10 am Break, next day" was the first plan anyone saw at night | `breaks_check`: 7 cases with a moved clock; node-run rule in `verify.py` |
| 15 | The route list shows the best stop per ~30-min stretch, ranked like the breaks, with "Show all N stops" below and a way back. `build_data.py` merges port-split listings: 397 into 326 sites, stalls summed, plugs unioned. Rebuilt offline from the committed caches, pages regenerated; 21 chain×state pages fell under the index threshold | 250 raw rows, four "City_Of_Vernon …-N" rows first | `breaks_check` (short list, one per stretch, show all, back, break taps); `?stop=` for a stop that is not listed; `verify.py` re-runs the merge rule on data.js |
| 16 | The welcome card leads with "Going somewhere?": From (your location when known), To, Leaving, Plan. Without a location, four example drives that have /trip/ guides. The chain grid stays below | The first run asked a chain question few people have | `verify_ui` rendered check; CDP walk of the example, typed and located paths |
| 17 | Share on a drive sends the itinerary text plus the /trip/ guide (or the app link with its leaving time), with `ref=share`. Uses `navigator.share`, the native sheet (text + link), or the clipboard with a toast; a cancel is silent; `share-plan` event. `build.py` writes `TRIP_PAGES` | Trips are planned in group chats, and a bare link lost the plan | `breaks_check` (text lines match the card, trip link, app link); `verify.py` checks that TRIP_PAGES equals trip/ on disk |
| 18 | The rating ask fires after a planned drive plus a Directions tap. The shell asks once per app version, after the return from Maps (`requestReview(in:)`). "Rate the app" in About, iOS only, opens the App Store write-review page. `ios/AppStore.md` "Next" draft updated | "5 opens on 2 days" never fired: 0 ratings | `breaks_check` with the shell stubbed; Swift guards in `verify.py`; Debug build on CC Shots 6.9, launched, About checked |

## Changes made: batch 5 (2026-11-11, item 19: trip pages v2)

Each change: gate `./check.sh` green before its commit, guards in `verify.py` / `verify_ui.py` / `tools/trip_plan_check.mjs` (now in `check.sh`), every guard mutation-tested. Screenshots at 375 px and 1280 px, light and dark.

| Item | What changed | Why | Verified by |
|---|---|---|---|
| 0 | Dialogs take focus themselves when they open (`tabindex=-1`, no outline), not their first control; Tab goes to the first control, Shift+Tab to the last, Escape still closes. The welcome card's × draws its keyboard ring inside the button, rounded. A `?stop=` link opens its row as a tap, so the stop card no longer opens with the ☆ ringed | On first load the × showed the keyboard ring as a square sticking out past the card's round corner, for everyone | CDP: focus on open, Tab, Shift+Tab, Escape, the Filters sheet; screenshots; `verify.py` + `verify_ui.py` (rendered `tabindex`) |
| 19a | Every `/trip/` page leads with the drive leaving at 8:00 am where it starts: a sentence ("Leave Los Angeles at 8:00 am, take a break in Barstow at 10:05 am, stop for lunch in Primm at 12:30 pm and arrive in Las Vegas around 1:55 pm", as the app says), then a table of the stops (clock, meal or break, mile, place, charger, the promised chain first), the charger-gap row and the arrival. `planner.py` is a line-by-line port of the app's corridor, `sortByKey`, `breakPicks` and `breaksCard`; the meal rules and constants are read from `index.html`. Each stop links to the app at that stop (`?from&to&c=5&leave=0800&stop=`), and so does each card's "Show on map"; the main button is "Open this drive in the app". `?stop=` now waits for the route and leads with the plan's chain. Six data-derived questions with FAQPage markup built from the same strings: where to eat, how many chargers, the longest gap (the app's rule), which chains, the app's own 10–80% estimate for three cars at the plan's stops, drive time with stops. The legs table is gone (the plan replaces it) | Search and LLM answers want "where do I stop for lunch between X and Y"; the page and the app now give the same answer | `tools/trip_plan_check.mjs`: the real app on each trip's stored route (network answered offline) against the page, every row, plus every stop link: 152/152 trips, 328 rows identical; `--quick` (12 trips) in `check.sh`. `verify.py`: plans equal `planner.py` now, sane rows, FAQ JSON-LD = visible text, JSON-LD parses |
| 19b | 43 → 152 drives. `tools/add_trips.py` holds the list; end points are looked up once the way the app's search does it (`data/trip_places.json`), routes come from OSRM with unrounded time and distance (`data/trips.json`, sequential, paced). All 43 old routes were re-fetched from those end points. 2 dropped as too thin (Kansas City → Branson, San Antonio → Corpus Christi: 14 and 15 chargers with food). Trip pages link 10 related drives (the way back, same start or end, onward, nearest) instead of all of them; the index is grouped by region; 2,659 chain pages list the drives that pass that chain (in that state); 152 trip social cards; sitemap +109 | Thanksgiving (Nov 26) and the long tail of "X to Y EV charging" | `verify.py`: pages = cached routes = index entries, related lists, no placeholder left, ≥1,000 chain pages linking drives; live check below |

**Live agreement** (`node tools/trip_plan_check.mjs --live`, the real Nominatim and OSRM, all 152): 88 identical. 61 differ only by a mile (the stored line keeps a point every ~450 m) or a clock by one 5-minute step; 3 pick a different stop or one more break (San Francisco → Yosemite Valley, Salt Lake City → West Yellowstone, New York → Burlington), where the plan sits on a threshold. Before re-fetching the 43 old routes from the app's own end points, 11 of the 12 sampled differed.

**Final runs** on a snapshot of the last commit: `node tools/breaks_check.mjs` 25/25, `node tools/search_audit.mjs` 272/272 (no retries needed). `node tools/trip_plan_check.mjs` (offline, all trips) 152/152.

## Changes made: batch 6 (2026-11-11, open issues from the verify pass)

Each change: gate `./check.sh` green before its commit, a guard (`verify.py`, `tools/breaks_check.mjs`, `tools/search_audit.mjs`, `tools/trip_plan_check.mjs`, `sw_test.mjs` or the new `tools/corridor_check.mjs`), every guard mutation-tested with `tools/mutate.py`. Visible changes screenshotted at 375 px and 1280 px, light and dark.

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1 | A drive from "Your location" (welcome card, the route form's location button, "on my way to …") writes `from=me`, not its coordinates. A reload locates you and plans from where you are now; with no location it asks for a start and keeps the destination. `shareUrl()` puts the coordinates back into a link you send (the itinerary link too). A typed start is never "Your location". No new URL parameter (the iOS allow-list already has `from`) | `from=34.050,-118.250` in the address bar; a reload after moving showed "Dropped pin" at the old spot | Headless Chrome with a faked location: card "Your location → Las Vegas, NV", URL `from=me`, share link carries the start; moved to Bakersfield, reloaded, the drive starts there; location denied: "Type where you're starting from". `breaks_check` case `me -> Bakersfield`; `verify.py` |
| 2 | Each "emoji chain N min" in a trip plan's food cell is one nowrap unit (the brand's own `bn()` span kept inside). 141 trip pages regenerated; the diff is only the added span | "Denny's 3 / min," and emojis stranded at line ends at 375 px | Before/after screenshots; `verify.py` (page and `build.py` mutations) |
| 3 | Trip pages take their stops from the plan's corridor (`planner.corridor`, the app's port) and count every DC fast charger, as the app does: "about 235 DC fast chargers" on LA → Las Vegas. The lists still keep to 50 kW and up and say so; the FAQ gives both ("about 235, 228 of them 50 kW or more") | The page said 228 (50 kW+, and its own grid narrower than the corridor), the app 236 | The residual is geometry: on the stored line the app shows exactly the page's number (`trip_plan_check` now compares it, 152/152); the live OSRM line moved it by 0–2 on 11 sampled drives, hence "about". No list changed on any page. `verify.py` |
| 4 | `applyCorridor`'s cell sweep uses the same longitude bound as its per-stop search (from `hav()`, at the cell's poleward edge); `planner.py` mirrors it | 1–2 edge stops lost north of ~43.5° at 25 mi | New `tools/corridor_check.mjs` (in `check.sh`, ~4 s): the app's own `applyCorridor` and `planner.corridor` against brute force, 10 northern and southern drives plus an 8x-dense line (every-third-point path), 5/10/25 mi: 6 of 33 differed before, 33/33 after. LA → New York at 4x CPU, corridor taps: 152–317 ms (HEAD 149–355 ms). Trip pages unchanged |
| 5 | A category search nothing bundled answers clears the chains the last search left, and writes the URL, before its lookup | Offline "gym" after "bakery in denver" said "Couldn't look up gym" with `chain=Dunkin'` still in the state and URL | `search_audit` `@nosignal` case (in `--quick`): no chain, clean URL, the title; both halves mutation-tested |
| 6 | The page knows its shell version (`SW_VER` = `sw.js` `VERSION`) and asks the installing worker for its own; only a page older than its worker is offered "New version — tap to reload" | Network-first: the first visit after a deploy already is the new page and still got the toast | Local "deploys" in headless Chrome: v52 page + worker, first visit: toast before, none now; worker v53 under a v52 page: toast. `verify.py` (versions equal, the call), `sw_test` (the worker's answer) |
| 7 | About's title and × are one sticky header on the sheet's background, with a hairline once text is under it | The lone sticky × floated over the body text (web and iOS) | Screenshots scrolled and not, 375/1280, light/dark, and on CC Shots 6.9; `verify.py` |
| 8 | Opened from a break or meal, the stop card's tip leads with the plan's chain ("time for a quick meal at Taco Bell"), no slack for it; if it cannot fit, the tip says the charge is tight for that chain | "Break · Taco Bell", then "time for a coffee run at Starbucks" | Seen on the simulator before; `breaks_check` (car set: every break's tip names its chain); `verify.py` |
| 9 | iOS share: for Copy, the plan text carries the link and the link item steps aside (one pasteboard item); other activities unchanged | Copy left two pasteboard items and a paste took only the text | CC Shots 6.9 Debug build: `pbinfo` before two items / `pbpaste` text only; after one item with the link. `verify.py` |

Done differently: item 3 counts every DC fast charger (the app's way) with "about" for the live-route residual, rather than making the app count 50 kW and up. Item 1 leaves the route form's Edit view showing coordinates for a "Your location" start, as before; only the URL and reload changed. Item 6 needs `SW_VER` bumped with `VERSION` from now on (`verify.py` fails otherwise).

**Final runs** on an rsync snapshot of a3d402fb1: `node tools/breaks_check.mjs` 26/26, `node tools/search_audit.mjs` 272/273, the one miss "the woodlands" on Nominatim's "That service is slow right now" (timed out), passing when run again (1/1). `node tools/trip_plan_check.mjs` (all trips, offline) 152/152 after item 3; `tools/corridor_check.mjs` 33/33.

## Changes made: batch 7 (2026-11-11, growth before Thanksgiving: backlog 21–22, growth #5/#11/#17)

Each change: gate `./check.sh` green before its commit, `verify.py` guards mutation-tested with `tools/mutate.py` (generated outputs and `build.py`, rebuilt where the mutation was in the generator). Pages screenshotted with headless Chrome (CDP) at 375 px and 1280 px, light and dark; no horizontal overflow, no console errors.

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1 | **`/road-food-index/`**: five findings chosen by the data (whoever is first or last), then chains next to the most fast chargers (top 25 of 90), chains with a charger at the most of their own locations (top 15, chains with 50+ locations; one location = a chain's OSM entries within 250 m), all 30 interstates ranked by share of chargers with food (the `/along/` corridor: 50 kW+, 3 mi; per-100-mi density; longest gap, blank for I-24/I-35/I-74 whose mapped line is not continuous), the 10 longest gaps on the 152 drives (planner.py, the trip pages' own figure), 49 states ranked (25+ sites), a "Driving for Thanksgiving" table of the 12 longest drives with the 8 am lunch stop (heading only in November up to the 4th Thursday; computed, not hard-coded), method, data date, sources, how to cite. Four CSVs (`chains`, `interstates`, `states`, `drives`), Dataset JSON-LD (name, description, date, distribution) matching the page, OG card. `tools/road_food_index.py` computes everything; `build.py` passes it its trip plans | Press and answer engines link and quote data pages, not apps | `verify.py` recomputes independently and requires: the CSVs byte-equal, every finding sentence in the page text, every shown chain/interstate/state row, each interstate's count = its `/along/` page, each drive's gap = its `/trip/` page, Dataset name = h1, description = meta, dateModified = data date, distributions exist, sitemap, publish.py. 11 mutations caught |
| 2 | **`/llms.txt`**, generated by `build.py`: what the app does (and does not: no charge modelling, no live availability), key pages, data sources and limits, privacy, the index's findings and a citation line. In publish.py FILES; linked from nowhere | AI answer-engine hygiene (growth #17) | `verify.py`: counts and findings equal the recomputed index, every link resolves, published; 4 mutations caught |
| 3 | **`/in/<city>/`** for `data/metros.json` (118 curated metros: roughly the 2020 Census ranking plus a few trip destinations; downtown coordinates checked against the data's own city centroids). The chargers within 25 mi counted as the app's area view counts them (`planner.hav` ≤ 25 × `MI`; the app opened at `?at=…&r=25` says "79 stops" for Austin, as the page does), the 12 fastest with food a walk away (stop links open the app at the stop in that area), chains, trips starting/ending there, nearby cities, 5–6 data-derived FAQs with FAQPage markup from the same strings. **106 published, 12 skipped**: 9 below 12 stops with food (New Orleans 8, El Paso 8, Myrtle Beach 8, Anchorage 2, Santa Barbara 10, Baton Rouge, Wichita, Fayetteville, Lexington 11) and 3 within 25 mi of a larger metro (New Haven, Springfield MA, Durham). Index `/in/` by region; 2,369 chain×state pages list their state's cities; all 152 trip pages link their end cities; one shared OG card | People search "[city] EV chargers", not chain×state (growth #11) | `verify.py` recounts every city from metros.json + data.js: counts, map link, first card is the fastest, in index and sitemap, not noindexed, FAQ markup = visible FAQ, skipped metros have no page, near/trip links. 10 mutations caught |
| 4 | Footer of every generated page links Road Food Index and Cities; About (web only) links both; trip, along and near indexes link them; each `/along/` page states its index rank ("I-5 ranks 1st of 30 interstates for food: 90.4%…"). robots.txt unchanged | Discoverability and internal links to the new pages | `verify.py`: footer on all ~3,100 generated pages, About links, each index's own link (not the footer's), along rank = recomputed rank; 9 mutations caught |

Sitemap 1,993 → 2,101 URLs (+1 index, +106 cities, +1 city index), every one with lastmod. Build 9 s → ~12 s; `verify.py` +~4 s.

Not done / noted: no per-city OG cards (106 × ~150 KB; one shared card instead). Dataset JSON-LD carries no `license` (OSM-derived data is ODbL; the page and llms.txt credit it, but choosing a license for the CSVs is the owner's call). Found in passing, not changed: the shared stylesheet has a stray `}` after `h2+p,h2+.lead{…}` and an unclosed `@media(max-width:520px){` at its end (in `build.py` CSS), so the `table.trip{…}` rule after the stray brace is dropped by the CSS parser (measured on a trip page at 1280 px: `border-collapse: separate`, `min-width: 0px` instead of `collapse`/`460px`). Fixing it changes every trip table's look, so it is left for a decision; the new styles sit before it and are unaffected.

## Changes made: batch 8 (2026-11-11/12, "Smarter stops": next-level ideas #1 and #4)

Each change: gate `./check.sh` green before its commit, guards in `verify.py` / `verify_ui.py` / `verify_hours.py` / `tools/breaks_check.mjs`, every guard mutation-tested with `tools/mutate.py` (47 mutations, all caught; three guards were tightened after their first mutation slipped through). Screenshots at 375 px and 1280 px, light and dark: stop card (night, day, rest area), list rows, breaks card, Filters, a trip page.

**What shows where.** Rows carry at most two small outline tags (the batch-3 badge style): "late food" (only when it is night at that stop), "restroom likely", "playground N min" (it leads when Good for kids is on). The stop card has one quiet line under its places; each item is a button whose reason opens under it (hover shows it too). A planned break gets one small line ("open late · restroom likely · playground 3 min"). "across hwy" sits inside the place's own chip, on rows, the card and the static pages.

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1 | **Food open late** (`3e5fcd282`). The planner's `LATE` chains plus 24-hour travel stops with hot food (`TRAVEL_STOPS`). Night = 10 pm–6 am at the stop, at the plan's arrival (else now). Rows: "late food" at night only. Stop card: "Open late: Taco Bell, IHOP" by day, "Likely open ~12:15 am: …" at a planned night arrival, "Food may be closed" when nothing late is there; OSM hours of the nearest places overrule the rule (`lateKeysByHours`). Night breaks: "open late" / "may be closed then". 7,493 of 13,926 DC sites have late food a walk away | Night drives lose amenities (design.md §4) | `verify.py` node run of the real block; `verify_hours.py` 7 override cases; `breaks_check` LA → NY at 9 pm; 11 mutations |
| 2 | **Restroom likely + the data** (`3875d0db5`). Only on a solid reason, always "likely", reason on tap/hover: at a rest area or service plaza (780 sites); a travel stop within 250 m; public toilets mapped within 150 m (643); a 24-hour diner next door; Walmart/Target/Costco/Sam's/Meijer within 250 m, 6 am–10 pm; a mall (460), 10 am–9 pm; never across a highway. 3,726 sites by day, 2,189 at 11 pm. Data: `data/amenities.json` filled from the Geofabrik US extract by `data/amenities_from_pbf.py` (osmium, 104 s); `data/fetch_amenities.py` is the weekly Overpass gap-fill for new chargers' cells (step in `refresh-data.yml`). Cache 3.6 MB (lines merged and delta-encoded, cells run-length; 7.1 MB raw) | Restrooms decide whether a stop works (§4) | Extract vs Overpass on the 2,750 chargers Overpass had finished: wc/ra/ml/pg/xh identical (99/167/98/194/813 sites, 2,643 crossing pairs). `verify.py`: synthetic crossing unit test, cache completeness, coverage floors, pbf rules = Overpass selectors, clip/merge/encoding; node run of the rule (16 cases); 18 mutations |
| 3 | **Good for kids** (`648009501`). "playground N min" (1,485 sites: a playground within ~300 m, this side of any highway). Filters toggle "Good for kids (playground)", saved in `cc_filters`, `kids=1` in links, `VIEW_KEYS` and the iOS allow-list | Families need somewhere kids can run (§4) | `verify_ui.py` rendered: saved filter and link both narrow to rows that all carry the tag; `verify.py` node run; 9 mutations |
| 4 | **Honest walk times** (`5d355b963`). Where the straight line from charger to place crosses a motorway or divided trunk road at street level: "across hwy" on rows, card, breaks, share text, static pages and trip FAQ; such places list after this side's. Minutes stay straight-line (the data supports the fact of a crossing, not a detour length). `nearestOf` prefers this side, `farWalk` counts a crossing as not a short walk; `planner.py` mirrors. 11,205 of 74,659 chain pairs (3,556 sites) cross. 10 of 152 trip plans changed: 8 only the chain named at the same stop; Atlanta → Miami breaks at the Turnpike service plaza instead of a Cracker Barrel across I-95; Denver → Moab eats in another town. ~2,680 pages regenerated (marks and chip order) | A 2-minute walk across a freeway is not 2 minutes | `trip_plan_check` 152/152 (329 rows); `verify.py` page parse (every plan row's mark = data), static and node checks, planner check; 9 mutations |

**Size and speed.** data.js 4,705,928 → 4,780,717 bytes (+1.6%), gzipped 1,038,384 → 1,066,977 (+2.8%); `xh` is stored as positions in the site's matches (names cost 17 KB more gzipped) and decoded at boot and in `data_reader`. At 4x CPU, phone size, median of 5 (two interleaved rounds): first list row 744/738 → 759/767 ms (+15–29 ms); "Any food" chip tap to frame 240/241 → 259/260 ms (+19 ms, the per-row signal work on 300 rows).

**Done differently.** Overpass refused this machine after the first ~19% of the fetch, so the full fill comes from the Geofabrik extract (agreement above); the Overpass path stays as the CI weekly gap-fill. Divided (oneway) trunk roads count as highways, undivided ones do not. data.js "generated" kept at 2026-11-11 (the chargers are that day's) so the sitemap and Road Food Index dates did not churn.

**Final runs** on an rsync snapshot of `5d355b963` (Overpass mapped to NXDOMAIN in Chrome, so no traffic went to it): `node tools/breaks_check.mjs` all pass, `node tools/trip_plan_check.mjs` 152/152 (329 rows), `node tools/search_audit.mjs` 273/273 (no retries).

## Changes made: batch 9 (2026-11-12, "Take the plan with you": Add to Calendar)

Each change: gate `./check.sh` green before its commit, guards in `verify.py` / `verify_ui.py` / `tools/breaks_check.mjs`, every guard mutation-tested with `tools/mutate.py` (35 mutations, all caught; one, a fold that split a 4-byte emoji into two 3-byte halves, slipped through at first and got its own unit case). Screenshots at 375 px and 1280 px, light and dark (breaks card, stop card), and the whole iOS flow on CC Shots 6.9.

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1 | **Web** (`2395db282`). The breaks card ends with "Add N stops to calendar"; a stop card on the plan has one line, "Lunch on your plan · ~12:30 pm", with its own Add to calendar. One VEVENT per stop: "Charge + lunch: Carl's Jr., Primm NV"; start = the card's clock (whole minute, rounded to 5 like `clockLabel`), end = start + the plan's dwell (20 break, 40 meal); written in UTC (`…Z`), so a drive across zones is right wherever the phone is, with no VTIMEZONE to get wrong; the stop's own clock and zone ("About 12:40 pm CST") in the description, with the chain and walk, up to three other places (this side first, "across hwy" marked), the batch-8 signals (open late / restroom likely with its reason / playground), mile, leaving time, Google directions and the drive's link at that stop (`leave=`, `stop=`, `ref=cal`; `nosw`/`src` stripped). LOCATION is "network, street, city, ST" when the site's name is its address; GEO and X-APPLE-STRUCTURED-LOCATION give Apple Calendar its map. RFC 5545: CRLF, 75-octet folding by UTF-8 bytes on code-point boundaries, TEXT escaping of `\ ; , newline`, quoted parameters, DTSTAMP. UID = drive slug + leaving day + stop id, so re-adding the same day's drive updates rather than doubles (in clients that honour UID). File `charge-and-chew-los-angeles-to-las-vegas.ics` / `charge-and-chew-lunch-primm.ics`, Blob + `a.download`, toast. Only with a plan that has stops; never in a car browser; in the iOS app only when the shell's bridge reports version 2 | The plan lived only on the screen; a road trip runs on the phone's calendar | `verify.py` node run of the real block with the real `tzOf`/`localAt`/`clockLabel`: CRLF only, every line ≤ 75 octets, folds whole characters, every SUMMARY/LOCATION/DESCRIPTION round-trips, UTC starts on a Denver → Kansas City plan (Limon 8:30 MST = 15:30Z, Goodland KS on Mountain time, Colby 12:40 CST = 18:40Z), 5-minute clock, dwell, UIDs stable across exports and leaving hours, new on another day, one stop alone, no events without a plan; call-site guards. `verify_ui`: a planned drive rendered offline (route seeded into the app's own cache) shows the button with the right count; none without a plan. `breaks_check` LA → Denver (Pacific → Mountain, past midnight): every event = the card's clock in its zone, dwell, title; the stop card's own export |
| 2 | **iOS** (`e01c48af7`). The page posts `calendar` over the bridge (allow-listed; 1–40 events, each validated or all refused; links only to chargeandchew.com; `.ics` ≤ 256 KB). `CalendarExport.swift`: one stop opens the system event editor pre-filled (no permission from iOS 17; full access on iOS 16); a whole drive asks for write-only access (`requestWriteOnlyAccessToEvents`, `requestAccess` on 16), saves every stop in one commit to the default calendar with the stop's time zone, a map location, notes and URL, then "Added 2 stops to your calendar" with Open Calendar (`calshow:`). Adding a drive again warns first (write-only cannot read the calendar back, so added UIDs are remembered, including single-stop saves). Refused access: Open Settings, or Share File (the page's .ics through the share sheet). Bridge version 1 → 2; usage strings `NSCalendarsWriteOnlyAccessUsageDescription` and `NSCalendarsUsageDescription` in project.yml | A web view cannot hand a blob download to Calendar | Debug build on CC Shots 6.9 (simulator only; nothing archived or uploaded): stop card → editor with title, 10:05–10:25, map, notes → saved; breaks card → write-only prompt with our string → two events in Calendar at 10:05 and 12:30; again → "Already in your calendar"; access revoked → fallback → share sheet with the 3 KB .ics. `verify.py` guards (8 mutations) |

**Done differently / notes.** The `verify_ui` "no button without a plan" check guards rendering only: a mutation that put a literal button into the template was caught because `--dump-dom` includes the page source, not because it rendered. Times are UTC rather than TZID + VTIMEZONE (the brief allowed either; UTC cannot be wrong on a zone change and needs no tables). When leaving "now", the events use the plan's current clock, and the link carries that leaving time so it reopens the same plan. No VALARM: the calendar's own default alerts apply. `sw.js` VERSION / `SW_VER` not bumped (the shell is network-first and `verify.py` only requires the two to match). The iOS editor path (iOS 17+) adds a stop without any permission; the duplicate warning only knows what this app added. Overpass: every headless run mapped `overpass-api.de` (and the mirrors) to NXDOMAIN and intercepted requests; the simulator check made one Overpass call per stop card opened (the stop card's opening-hours lookup), which the ban refuses.

Screenshots: `scratchpad/b9/la-375-{light,dark}-{card,stop}.png`, `la-1280-light-{card,stop}.png`, `den-1280-dark-{card,stop}.png`, `ios-1-card.png` … `ios-9-share-file.png`.

**Final runs** on an rsync snapshot of `e01c48af7` (Overpass and its mirrors mapped to NXDOMAIN in Chrome): `node tools/breaks_check.mjs` all 27 pass (incl. the new calendar case), `node tools/trip_plan_check.mjs` 152/152 (329 rows). `search_audit` full not run: search was not touched.

---

# Audit, 2026-11-12: performance, visuals, overall (after batches 1–9)

Sources: `.director/bugs-2026-11-12.md` (bugs + performance), `.director/ui-2026-11-12.md` (30 visual findings),
`.director/design-2026-11-12.md` (product, IA, growth, competitors, App Store listing).

## Top 3
1. **The map can go blank with "API KEY REQUIRED" (BUG-B01, S1).** CARTO now serves a watermark tile to everyone: users who picked CARTO, everyone on Auto after an Esri error burst, and the service worker caches it.
2. **A plan can only be for today (BUG-B02 + design #1).** `leave=0800` on 3,742 trip-page links plans "this morning". Calendar events can land in the past. There's no way to plan Wednesday the 25th, and no Thanksgiving or Sunday closures.
3. **Phones hide the stop card's Directions button (UI-26, P1)** now that the card carries the new signal lines. Close behind: the boot waits on Google Fonts (B03: a 3 s font stall means a 3.1 s first paint).

## Bugs
- **S1:** B01.
- **S2:**
  - B02
  - B03
  - B04 (hours after midnight use the wrong day)
  - B05 (a network tap saves a sticky "Non-Tesla only")
  - UI-26
  - UI-27 (iPad portrait 761–899 px)
  - UI-28 (welcome card at 320 px)
- **S3:** B06–B13. B11 and B12 are suspected only.

## Backlog (impact ÷ effort)

**Batch A: correctness and speed**
- B01: retire CARTO, purge cached tiles, migrate the saved choice.
- B03: fonts never block (self-host).
- Service worker serves the cached page first.
- UI-26, UI-27, UI-28.
- B02 + departure day: past times roll to tomorrow; Thanksgiving/Sunday closures, worded "usually closed".
- B04, B07, B05, B06.
- Performance: time-zone lookup and plan computed once; search regexes compiled once.

**Batch B: plan travels, cleaner rows, accessibility**
- Labelled "Send plan".
- The share link matches the text.
- A first-run "Plan a drive" row.
- Search reads "thanksgiving" / "wednesday 7am".
- UI-29/30/31: row hierarchy, one signal component.
- UI-32–42.
- B08–B10.
- Keyboard and VoiceOver fixes; the iOS text-size cap.

**Batch C: polish and the App Store**
- P3 polish (UI-43–55).
- Batch 10 App Store refresh: 5-line What's New, keywords, 6 captioned screenshots with the meal plan first, 1.1.1 (AFTER_APPROVAL, owner OK 2026-11-12).

**Deferred:** column-stored data.js (−23%; touches the build, Python and Swift).

**Needs the owner:**
- App name/subtitle change.
- In-App Event and featuring nomination.
- Holiday promotional text.
- `track('geo')` analytics.

## Changes made: audit batch A (2026-11-12/13, correctness and speed)

Each change: gate `./check.sh` green before its commit; guards in `verify.py` / `verify_hours.py` / `sw_test.mjs` / `tools/breaks_check.mjs`, every guard mutation-tested with `tools/mutate.py` (70 mutations, all caught in the end; two guards were tightened after their first mutation slipped through: the tile retry's offline check and the fallback faces' names; a no-op control mutation was, correctly, not caught). Every headless Chrome run, the repo's harnesses included (`e59f9bbd8`), maps Overpass hosts to NXDOMAIN; no request reached it. Numbers: phone 390×844, 4x CPU, the same CDP harness and cached routes against a snapshot of the audit commit ("before") and the working tree ("after").

| # | What changed | Why | Verified by |
|---|---|---|---|
| B01 (`322415f50`) | CARTO is gone: from the basemap table, the Map style picker (removed with it: Esri was its only other choice) and the Auto error fallback. A burst of Esri tile errors while online redraws the Esri layers 15 s later, at most once a minute (Leaflet never retries a tile). A saved `cc_basepref`/`cc_base` of `carto` becomes automatic at boot. The service worker no longer intercepts cartocdn at all and purges any CARTO tile from every tile cache on activate. Privacy page: CARTO removed | CARTO answers every tile, for every Referer, with an "API KEY REQUIRED" watermark (CDN hit, immutable) | Browser: seeded `carto` → `auto`, only arcgisonline tiles; `sw_test` (not intercepted, purged); 10 mutations |
| B03 (`13b558ac0`) | Inter, Bricolage Grotesque and JetBrains Mono self-hosted under `assets/fonts` (latin subset, variable WOFF2, 157 KB, OFL licences and a README beside them), `font-display: swap`, in `index.html` and `pages.css`; metric-matched fallbacks (local Arial with `size-adjust`/`ascent-override`/`descent-override` computed from the fonts' own metrics). Not preloaded: Chrome holds the first paint for a preloaded font (FCP 904 ms preloaded vs 156 ms without, fonts 3 s away). Precached by the service worker; `ios/sync-web.sh` bundles them. No page loads Google Fonts; privacy page updated | A slow fonts.googleapis.com held first paint and the whole boot | Fonts 3 s away: FCP **3,124 → 156 ms** (cold) / 152 ms (warm), first row 3,878 → 792 ms. Guide pages, Slow 4G: CLS `/road-food-index/` **0.232 → 0.003**, `/in/austin-tx/` 0.089 → 0.003, trip page 0.013 → 0.001. Screenshots identical before/after. 14 mutations |
| PERF-B2, B08, B09 (`01f6feff4`) | Pages: the cached copy is served at once and revalidated behind it with a conditional `no-cache` fetch; when the new copy differs (ETag / Last-Modified, else bytes) the worker posts `page-updated` and the page shows the existing "New version — tap to reload". Per-page keying (BUG-20) kept; a never-cached page still waits up to `NAV_TIMEOUT`; redirected answers never stored. Tiles: one unversioned `cc-tiles` cache (an older `cc-vNN-tiles` is moved over on activate, CARTO dropped); cached by status 200 + image content type + a body, not by size. `SW_VER` = `VERSION` = `cc-v52` | A warm visit waited on the HTML; each release wiped the offline map; label tiles (small) were never cached | Warm boot, HTML no-store and 1.1 s / 3 s away: first row **1,800 / 3,700 → 670–680 ms**. Real browser: a changed page shows the toast, a tap loads it, an unchanged one shows nothing. `sw_test` 26 checks; 17 mutations |
| UI-26/27/28 (`ee5bb8ddd`) | The stop card's More/Directions row is sticky at the bottom of the card's scroll, over a fade; Leaflet's `.leaflet-map-pane svg{z-index:200}` (which made the signal icons, flex items, paint through it) is reset inside popups. The phone CSS block runs to 899 px, matching `wideLayout()`; installCard and the initial sheet height follow. Welcome card: `minmax(0,1fr)` tracks, Leaving on its own row, the button full width, tighter padding under 350 px. The sheet does not drop to peek (not needed once the actions are pinned) | Directions was cut off on phones; 761–899 px ran the phone layout unstyled; the welcome card overflowed at 320 | Concord `?stop=102008` at 375/390, light/dark, scrolled and not: Directions inside the card every time; 768/834 area and route; 320/375/1280 welcome: nothing past the card. 5 mutations |
| B02 (`dfd00e357`) | A day picker beside the hour, on the breaks card and the welcome card: Today, Tomorrow, two weeks, and through the Sunday after Thanksgiving while it is under a month away ("Thanksgiving" labelled). `leave=HHMM` unchanged, but a time more than 30 min gone today is the next one, and the picker says Tomorrow; `day=YYYY-MM-DD` picks a day (past ones dropped), written by `syncUrl` and carried by the share and calendar links; `day` is a view key and in the iOS allow-list. Plan, hours checks, late/restroom windows, calendar events and the share text ("leaving tomorrow 8:00 am", "leaving Wed, Nov 25, 7:00 am") use that date; the stop card's plan line names the day. Add to calendar never sends a stop already over, and says so. The leaving clock starts on the whole minute. Usual closures, "usually" with the reason on tap: Thanksgiving Day for Chick-fil-A, Costco, Target, Walmart, Sam's Club, Trader Joe's, Aldi, Best Buy, Home Depot, Lowe's, Publix (IKEA and H-E-B left out: unsure); Sundays for Chick-fil-A. Meals and breaks pick an open alternative, a big store is no restroom reason that day, the stop card lists the closed chains, an empty plan says why | A plan could only be for today: 3,742 trip-page links planned "this morning" and calendar events landed in the past | `breaks_check` +4 cases (leave=0800 at 3 pm → Tomorrow in the picker, share text and every DTSTART; Thanksgiving with no Chick-fil-A; Saturday vs Sunday Chick-fil-A with the note); `verify.py` node-runs the real blocks; iOS Debug build on CC Shots 6.9, `ccapp://open?…&day=2026-11-26` opens the Thanksgiving plan. 11 mutations |
| B04, B07 (`30ffa0249`) | A span past midnight counts in the next day's small hours only (Thursday's 23:00 close is the one that matters at 1 am Friday); 24:00 reads "midnight". PH/SH rules are skipped instead of failing the spec; comma-joined rules are split (after a time, before a day; no lookbehind, for iOS 16.0–16.3) | False "Open until 03:00"; common OSM shapes unreadable | `verify_hours.py` 27 → 43 cases; 4 mutations |
| B05, B06 (`d2c6de623`) | A network picked under Networks here or named in a search is not saved (only the Tesla/Other segment, its chip's × and Clear all save it). Filters are saved one key at a time onto what was saved, so a shared link's view never overwrites them; Clear all saves only what it cleared | Every later visit was "Non-Tesla only"; a link's filters replaced yours | Browser, before → after: EVgo then reload: `cc_net` other, 0 Tesla rows → unset, 78 Tesla rows; link `kids=1` over saved {CCS, 24h}, kids off: saved wiped → kept. 4 mutations |
| PERF-B3, B4 (`63052fe66`) | `localAt` calls Intl once per zone per UTC hour, the rest arithmetic (equal to `formatToParts` on 30,060 instant×zone pairs, DST edges included); the plan is memoised per route/stops/leaving time/day/chains/minute; parseQuery's ~300 regexes are built once and compiled in idle slices after boot | Long-route planning and the first search were the longest tasks | LA → New York longest task **396/403 → 327/232 ms**, Seattle → San Diego 346 → 217, Miami → Boston 313 → 239, LA → Las Vegas 208 → 134. First search Enter **488 → ~290 ms** (the rest is that chain's first render; a repeat is 80). 4 mutations |

**Done differently / notes.**
- The Map style picker is gone rather than left with "Automatic | Esri", which would be the same map twice.
- Fonts are not preloaded (measured above).
- `trip_plan_check` now pins its clock before 8 am on a day that is neither a Sunday nor Thanksgiving: the app knows the usual closures and the trip pages (8 am, any day) do not. `planner.py` was not changed.
- Trip pages' `leave=0800` links needed no rebuild.
- The iOS bridge was not changed for past events: the page never sends one. B11 (silent refusal) is still open (batch B).
- The "Thanksgiving" / Sunday lists are a rule, not data: the owner should confirm the 2026 announcements (design audit §4a).
- iOS: only the deep-link allow-list changed (`day`); built for CC Shots 6.9 only, nothing archived or uploaded.

Screenshots (scratchpad `bA/shots/`): `b01-375-*`, `b03-{before,after}-*`, `ui26-{before,after}-*`, `ui27-{before,after}-*`, `ui28-{before,after}-*`, `b02-*`, `ios-b02-thanksgiving.png`.

**Final runs** on an rsync snapshot of `63052fe66` (Overpass and its mirrors mapped to NXDOMAIN in every Chrome): `node tools/breaks_check.mjs` 31/31 (4 new), `node tools/trip_plan_check.mjs` 152/152 (329 rows), `node tools/search_audit.mjs` 273/273 (search changed: the regexes are built once).

## Changes made: audit batch B (2026-11-13: the plan travels, cleaner rows, accessibility)

Process for each change:
- `./check.sh` was green before its commit.
- Guards in `verify.py`, `verify_ui.py`, `verify_search.py`, `tools/search_audit.mjs` and `tools/breaks_check.mjs`.
- Every guard was mutation-tested with `tools/mutate.py`: 66 mutation runs; all caught except 3 equivalent ones in data/build_data.py.
  - `title()` restored in `pretty_name`, in `unshout`, and the `'S` fix removed: each layer covers the other, and breaking both at once is caught.
  - 3 guards were tightened after their first mutation slipped through: "leaving at 3" means 3 pm, the guide CSS lives in build.py, and the iOS text-size line.
- Overpass was never reached. Every headless Chrome mapped it to NXDOMAIN, and the iOS Simulator only used bundled data.
- Branch `director/audit-b-2026-11-13`. Not pushed.

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1, 2 (`958e00e08`) | **Send plan.** A labelled "Send plan" button sits beside "Add N stops to calendar" on the breaks card. It uses the same handler as Share. Below 360 px the calendar label drops its count; when the two stack, each is full width. **The link matches the text.** `sharePlan()` links the /trip/ guide only when the plan is the guide's own: 8 am, every chain and network, the 5-mile corridor, typed city ends, and no Sunday or Thanksgiving on the drive. Any other plan sends the app link with `leave=` and `day=`. **First-run "Plan a drive".** A located first visit (no `cc_` keys at boot) gets "Going somewhere? Plan a drive with meal stops" on top of the list. It opens the welcome card with From = Your location. It disappears once it is used or hidden, or when a route is planned (`cc_planrow`). SW `cc-v53`. | Sharing was an unlabelled glyph. A 5:40 am or Thanksgiving plan linked the 8 am guide, so the friend saw other stops. Located first-time users never saw the pitch. | `breaks_check` +4 cases. Send plan sends the plan. The 5:40 am, Thanksgiving and Taco Bell plans send the app link; 8 am sends the guide. `verify_ui` checks the rendered button. Browser check, fresh profile, located: row shown; tap opens the welcome card with "Your location"; hide is remembered; a returning visitor gets no row. |
| 3 (`7c6c842c3`) | **Search reads a drive's day and time.** `tripWhen()` takes the leaving day and time, and the holiday and trip words, off a typed drive before its places are read. Days: today, tomorrow, a weekday where it reads as one, Thanksgiving, "day before" / "sunday after" Thanksgiving. Times: 7am, 6:30 am, "leaving 7" (1–4 mean pm), noon, "tomorrow morning". Filler: thanksgiving, holiday, road trip, drive. `applyWhen()` sets the plan as if picked on the card. "seattle to friday harbor" keeps its town. | "thanksgiving drive la to sf" found nothing. "LA to Vegas wednesday 7am" dropped the day and time. | `verify_search` 303 → **320/320**. `search_audit` has 4 new @when cases that check the plan's link (`day=`, `leave=`). |
| 4 (`e15913afb`) | **Rows (UI-29/30/31).** Order: name, then food on one line, then the speed line ([kW] 6 stalls · 24h · free, warnings, one signal), then network · city · distance on one ellipsised line. `chipsFit()` shows 1–3 chips and "+N", as many as fit. It estimates chip width from text length (fitted on 381 rendered chips) against one width read per render, with no per-row layout reads. A chip a few px short shortens its name, never its minutes. **One signal per row**, by priority: usually closed (that chip dims) > across hwy (all the food across) > restroom likely > late food at night > playground with Good for kids on. **One component**, `sigHtml` / `.sig` (12 px icon and words): rows, the stop card's tap-to-explain buttons and the breaks line, all saying "late food". "Hide isolated stops" gets a struck pin. | Rows were 4 metadata lines before the food. One signal looked three ways. The moon meant two things. | **Row height at 375 px, Barstow at night: 188–197 (avg 179) → 125–146 (avg 126)**. Concord with kids: 195–197 → 125. At 320 px the max went 263 → 165; at 1280 px, 195 → 148. LA → Denver route rows: 146–188 → 125–155 (155 = a two-line name). Before/after screenshots, light and dark. |
| 5a (`17665c08a`) | **UI-32**: `--warn` is #a14a07 (5.3:1 on the amber chip), and "across hwy" has a hairline divider (app and guides). **UI-33**: the plan line reads "**Break ~10:05 am** · on your plan" and the calendar button is 44 px. **UI-34 / B10**: offline, a category search fails at once into the offline panel, and the toast says the lookup needs a signal while the bundled chains work offline. A failed lookup clears its "Searching…". `body.offline` moves the search box down from under the bar. **UI-35**: Filters splits into "Only show" (24 h, free, kids) and "Hide" (dealership lots, isolated stops). **UI-40**: the route button says "Plan the drive"; the corridor reads "2 5 10 mi"; a place not found marks its field (`aria-invalid`, red) and suggests "Moab, UT". **UI-41**: on phones, place chips, Set your car and signal buttons are 44 px and the star's hit area is −14 px. **B13**: top/right/bottom/left come before every `inset`; `:has()` never shares a rule; a plain colour precedes every `color-mix()`. `verify.py` checks all three across the stylesheet. | Audit P2 items | `search_audit --quick` (gym offline: the toast says "needs a signal"). Screenshots of Filters and the stop card. CSS guards. |
| 5b (`794a8849e`) | **UI-36 names.** `fetch_chargers` keeps 120 characters. `title_case()` has no "Wendy'S" bug. `display_name()` runs *after* de-duplication; shortening names before it merged 37 Tesla sites into their neighbours, which was caught and fixed. It drops the "- Tesla Supercharger" tail, and a name the old fetch cut at 60 characters loses its partial word and ends in "…". `data.js` rebuilt from the same `chargers.json`. | 184 names were cut mid-word and 53 were "Wendy'S". | Only names changed (byte-identical otherwise; `generated` kept at 2026-11-11): 3,357 names; mid-word cuts 184 → 0; apostrophe capitals 53 → 0. **gzip 1,093,730 → 1,089,262 bytes**. Site count 13,926 unchanged. Pages rebuilt. |
| 5c (`d89eac4718`) | **Guides.** UI-37: one theme-color, set by the head script with the theme (also on 404.html). UI-38: a 44 px link row above the credits sentence. UI-39: "I-95" stays whole, and the state list ends "and more." UI-41: card buttons and table links are larger on phones. UI-42: the guides home has one primary CTA, then "By interstate · By city". | Audit P2 items | Generated-page guards; 4 rebuild mutations. Before/after shots at 375/1280, light/dark: theme-color `#121110` only on dark pages, no horizontal scroll. |
| 6, 7 (`1af282252c`) | **Web a11y.** After Plan the drive, focus goes to the plan heading, surviving the re-render. The stop card is `role=dialog` with `aria-labelledby` its name; opened from the keyboard, it focuses the name. A "Skip to search" link and a "/" shortcut were added. **iOS.** B11: a refused calendar payload calls `window.__ccCalRefused` and the page says so. Larger Text has no 120% cap: the body style's scale (~310% at AX5) goes to `-webkit-text-size-adjust`. `pageZoom` > 1 overflowed the page sideways in the Simulator, at both 1.35 and 1.2. `html.bigtext` lets fixed-height controls grow and chips wrap. Widget: Dynamic Type font for the name; VoiceOver reads "IHOP, 3-minute walk". **B12 not done**: a top-level `data:text/calendar` navigation does nothing in iOS Safari (tried in the Simulator), and `webcal:` needs a server, so the download stays (noted in code). | Audit a11y and B11–B13 | CDP keyboard run, before → after: "/" body → `placeIn`; after Plan, body → `.bh`; keyboard-opened stop, the star → `ppn-…` with role=dialog and its label; first Tab, logo → the skip link. iOS Debug build on CC Shots 6.9 at default, AX1 and AX5. |
| polish (`69a623d2a9`) | The calendar label sits in one span, which fixes the gaps "Add  2 stops  to calendar" at 1280. `chipsFit` sizes "+N" by digits and keeps 16 px slack. | Seen in the after screenshots: chips clipped 2–3 px on two LA → Denver rows | Re-measured: 0 clipped chip names on the Barstow, Concord and LA → Denver lists. |

**Done differently / notes.**
- Send plan: the simpler of the two options in the brief: the app link whenever the plan is not the guide's. Trip pages do not read `?leave=`.
- Row signals follow the brief's priority literally. With Good for kids on, a row near a likely restroom shows the restroom, not the playground. The filter itself guarantees the playground.
- UI-36: names are shortened only for display, after de-duplication. `level2.js` was not rebuilt (it needs an AFDC fetch); its names keep the old title-case until the next refresh.
- iOS text size: at AX5 the area label ("Ba…") and the car chip truncate, and the rest of the layout holds. Before this change, the app never grew past 120%.
- Not verified on a device: B11's refusal path (code read plus build; the Simulator never sends a malformed payload) and the widget at large sizes (build only).
- SW `cc-v53` (bumped once for the batch, with `sw.js`).

Screenshots: `scratchpad/bB/shots/`:
- `before-*` and `after-*`: rows, breaks, stop card and Filters at 320, 375 and 1280, light and dark.
- `before-guide-*` and `after-guide-*`: the guide pages.
- `pr-*`: the plan-a-drive row.
- `after-filters-onlyshow-*`.
- `a11y-skiplink-1280.png`.
- iOS: `ios-ta-accessibility-*`, `ios-ax5-rows-after.png` and `ios-b12-dataurl.png`.

**Final runs** were on an rsync snapshot of `1af282252c` (the tools' ROOT is their own directory, so they serve the snapshot), with Overpass at NXDOMAIN:
- `node tools/breaks_check.mjs`: 35/35, 4 of them new.
- `node tools/trip_plan_check.mjs`: 152/152 (329 rows).
- `node tools/search_audit.mjs`: **277/277** (273 + 4 new @when cases). The last code commit, `69a623d2a9` (calendar label span and chip slack), is cosmetic, and its gate was green.

## Changes made: audit batch C (2026-11-13/14: P3 polish, UI-43 to UI-55)

Process for each change:
- `./check.sh` was green on an rsync snapshot of exactly what each commit holds, and the commit was made from that snapshot.
- Guards in `verify.py` and `verify_ui.py`.
- Every new guard was mutation-tested: 37 runs, all caught.
  - `tools/mutate.py` for index.html.
  - A multi-file mutator for the generated pages.
  - Rebuild-then-verify for build.py and planner.py.
  - One guard was tightened after its mutation slipped through: the rest-area restroom reason is now checked by its own text.
- Overpass was never reached: every headless Chrome mapped it to NXDOMAIN, and there were no data refetches.
- Branch `director/audit-c-2026-11-13`. Not pushed. SW `cc-v54` (bumped once, with `sw.js`).

| # | What changed | Why | Verified by |
|---|---|---|---|
| UI-43 (`4a146490bf`) | The install card shows the app's mark (the bolt with a bite, inline SVG), not a green-to-amber square. | The only off-brand graphic in the app. | Screenshot, 375 light and dark. |
| UI-44 (`a36c02d902`) | The folded route card's trip may take two lines. Its numbers read "269 mi · 4h 57m · 236 stops": "stops", as in the list title, with no "within 5 mi". | At 320 the card read "Los Angeles, CA → Las Ve…" and "236 charge…". It said "chargers" while the list said "stops". | 320: the trip is 18 px tall and clipped → 35 px on 2 lines, not clipped; the numbers are no longer clipped. `verify_ui` checks the rendered card. `trip_plan_check` still reads the count. |
| UI-45 | The breaks subtitle is one unit (nowrap). Below 360 px it sits on its own line. | "…about every 1.7 h of" / "driving". | 320: the subtitle sits on its own line. 375 and 1280 are unchanged (one line). |
| UI-46 | Saved, with none of them in the area: the title reads "4 saved · none here" (or "none on this route"). | The title said "0 stops saved" and the body said "None of your 4…". | Before "0 stops saved" → after "4 saved · none here". |
| UI-47 | After "&lt;town&gt; to", the list shows the top 60 towns that are 75 to 1,200 mi from the start, nearest first, each with "N mi away". This applies when the start is a town we have; otherwise the old list shows. | "Los Angeles to …" led with Houston, "79 chargers". | Los Angeles: Bakersfield 100, San Diego 111, Fresno 207, Las Vegas 228, San Jose 300, Stockton 319 (straight-line miles). |
| UI-48/49 | "favorite". The separator is `role=separator` with a label (it was `aria-hidden`). "eat" uses `--chew` (#a6510a, 5.4:1). | US spelling; screen readers lost the section intro; "eat" was 4.04:1. | Screenshot; guard. |
| UI-53 | `:where(button,a,[role=button]):focus-visible{border-radius:8px}`. At zero specificity, a control's own radius always wins. Focus already went to the stop's name (batch B). | The star's square ring cut into the title. | CDP: a focused `.pp-fav` has `:focus-visible`, an 8 px radius and a solid outline (screenshot). The ring's top edge is still clipped by the card's scroll box. |
| UI-50/51/52/55 (`21749ae8e5`) | **Guides.** **Cards:** 4 chips + "+N" (class `.plus`: `.more` is the "Showing 60" box and drew a bordered pill); 24h on the speed line; one quiet signal from `planner.quiet_sig()`. That signal uses the app's `restroomSig` reasons that need no clock (rest area, travel stop ≤250 m, mapped toilets, 24-hour diner ≤150 m), else the playground. `TRAVEL_STOPS`, `RR_24` and the icons are read from index.html. **Trip table:** "Lunch" is the amber pill. **Counts:** chip counts read "4,649". One `N_CHAINS` (brands minus the ice cream category) = **90** on /near/, /along/, the Road Food Index and the app; /near/ said 91. **Text:** `.lead` is 17 px over the 16 px body; the guides' `.xh` is 11 px. **Road Food Index:** a "Copy citation" button (clipboard, "Copied" in a live region) and a download glyph on each CSV pill. Pages rebuilt (2,100). | Brand coherence and copy consistency | IHOP in California card height at 375: 285–336 → 225–279 (typical 285 → 255); at 1280: 187–217 → 187. A real click on Copy citation in headless Chrome, with clipboard permission, gave "Copied", and the clipboard held the citation. No horizontal scroll at 375. |
| test (`416f873dd4`) | `verify_ui`'s Good-for-kids check accepts the late-food signal in place of a playground. | Found at midnight: from 10 pm to 6 am late food outranks the playground on every row, so the check failed on the batch B code too. It was clock-dependent, not a regression. | Green at 00:30 and by day. |
| UI-54 (`1d97a039eb` + welcome tiles) | **Type scale.** Ten tokens: `--fs-2xs` 11, `xs` 12, `s` 13, `body` 14, `m` 15, `input` 16, `l` 17, `xl` 20, `2xl` 24, `3xl` 28. 171 text sizes map to them, rounding .5 up: 9.5–11 → 11, 11.5 → 12, 12.5 → 13, 13.5 → 14, 14.5 → 15, 16.5/18 → 17, 19/22 → 20. Two exceptions: row names 16.5 → **16** (at 17, "Danville, CA - Blackhawk Plaza" wrapped at 375), and the 22 px headings → 20. Map marks, emoji and close/star glyphs keep their own px; so do the two boot-failure inline styles (14/15). `chipsFit` allows 72 px for "across hwy" (66 before; measured 74 → 79.7 px with its gap). At 320 the welcome tiles put the emoji above the name, because "4,552 chargers" at 11 px ran past the tile. | About 20 half-pixel sizes; tags at 10–10.5 px and the mile ring at 9.5 px. | Row heights, before → after, taken in the same minute: see below. 0 clipped chip names on every list. No horizontal scroll at 320, 375 or 1280. |

**Row heights (first 10 rendered rows, px), before → after:**
- **Barstow:**
  - 375: 125–146 (avg 126) → 125–145 (avg 126).
  - 320: max 165 → 165.
  - 1280: 130–148 → 131 (with the 16 px names, no row takes two lines).
- **Concord, kids on:**
  - 375: 125–146 → 125–145.
  - 320: max 165 → 165.
- **LA → Denver route:** 125–165 → 125–165.
- **Santa Monica and Houston:** max 146 → 145 at 375.

**Other measurements, before → after:**
- **Breaks card**, LA → Las Vegas, taken at the same time: 320 411 → 410, 375 388 → 390, 1280 301 → 304.
  - The leaving-time picker's width depends on the clock: after 10 pm it offers "tomorrow 8:00 am", so a mid-day and a midnight shot differ by about 45 px. Compare same-time pairs only.
- **Stop card:** 315 → 315 at 320 and 375; 325 → 327 at 1280.
- **Filters:** unchanged (698 / 671).
- **Welcome card:**
  - 375: 1075 → 1080.
  - 320: 1075 → 1168 (stacked tiles; the card scrolls, and nothing is clipped).

**Not done / notes**
- UI-53's ring on the stop card's star is rounded now, but the popup's scroll box still clips its top 2 px. Fixing it needs padding in the card header; left alone.
- Pre-existing and out of scope: at 320 px, between 10 pm and 6 am the welcome card's time picker shows "this morr…" (the night option is longer than the select).
- UI-47 distances are straight-line ("mi away"), not road miles.
- The guide signal is the time-free subset. Store and mall restrooms and late food need an hour, and a static page has none.

**Final runs** were on an rsync snapshot of `1d97a039eb`, with Overpass at NXDOMAIN:
- `node tools/breaks_check.mjs`: all pass.
- `node tools/trip_plan_check.mjs`: 152/152 (329 rows).
- `node tools/search_audit.mjs`: **277/277**.
- The last commit, `563e3f1bbe` (welcome tiles at 320, CSS only), had its own green gate.

Screenshots are in `scratchpad/bC/shots/`:
- `before-*` and `after-*`: rows, breaks, stop card, Filters and welcome at 320, 375 and 1280, light and dark.
- `before2-*`/`after2-*` (same-time pairs) and `*-guide-*`.
- `mid-*`: install card, suggestions, saved, focus ring.
- `after-welcome-hp-*`: the welcome tiles.

## Changes made: small fixes 2026-11-27

Process: `./check.sh` green before every commit. Guards in `verify.py`, `verify_ui.py` and `tools/breaks_check.mjs`, each mutation-tested with `tools/mutate.py` (10 runs, all caught). Before/after shots taken at a fixed clock with a CDP harness, Overpass at NXDOMAIN. Branch `director/small-fixes-2026-11-27` from main `aad2f501d1`. Not pushed. SW `cc-v55` (bumped once, with `sw.js`).

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1 (`d8c0a88566`) | On phones the chip row reads **Filters, Fits my car, the car**, then the rest. Before, the car's two chips came first. The car bar re-renders when the layout switches. | An active Filters chip started at x 282–378. That is under the sticky "+ All chains" (from 216 at 320 px, 271 at 375, 286 at 390) and its fade, so it read "Fi" or was not visible at all. | Same-clock pairs, LA → Las Vegas, Tesla Model Y, 150 kW filter. Filters went from x 282–378 to **16–112** at 320, 375 and 390. 1280 is unchanged (Filters was already first). `verify_ui` renders at 375 px and checks the order. |
| 2 (`ce7dc0db02`) | 5 px of the stop card's 14 px top margin became padding inside its scroll box. | The star's focus ring (2.5 px + 2 px offset) lost its top 4 px (UI-53, left open in batch C). | Measured clipping: **4 px → 0** at 320, 375, 390 and 1280. The card height is unchanged, except −5 px at 320, where the card hits its max-height. Shots show the whole round ring. |
| 3 (`39b3d1398a`) | On the welcome card, the night default option is labelled "**morning**". The day picker beside it already says Today or Tomorrow. Its value (`m`) is unchanged. | At 1:30 am "this morning 8:00 am" (165 px of text) sat in a 102 px select and showed as "this morr…". After 11 pm it read "Tomorrow" next to "tomorrow 8:00 am", also cut. | Text width 165 → **64 px** (fits at 320 and 375), at both 1:30 am and 11:30 pm. |
| 4 (`b18cbcc40f`) | `lateSig()` returns nothing for a planned stop that is reached by day, as the plan row already does. This also covers the OpenStreetMap-hours refresh. Cards for stops off a plan are unchanged. | The card already judged the stop at its planned arrival, not the phone's clock. The inconsistency was the daytime label "Open late: Taco Bell, IHOP" on the card of the 10:05 am Barstow break, while its row said nothing. | `breaks_check`: 2 new fixed-clock cases. Planned at 10:30 pm for 8 am: the old code **fails** (the card says "Open late…") and the new code passes. Planned at 2 pm for 9 pm: the card says "Likely open ~11:… pm". `verify.py` node cases. Shots at 2 pm and 10:30 pm. |

**Item 5: first-run pass.**
- **Setup.** Cleared storage, 375 px. Light was tested at 2 pm and dark at 9:30 pm; the theme follows the clock. Tested both located (Santa Monica) and not located. Flows: boot, an example trip or the plan row, and a chain tile or chip.
- **Result.** No JS errors. Every flow reached its answer: LA → Vegas planned with breaks from both entries, and the IHOP and Starbucks lists. Nothing was clearly broken, so nothing in this pass was changed. These findings are bigger than a small fix:
  - **The first stop a Santa Monica user sees is named "Lot".** AFDC calls it "Lot 27", and `pretty_name`'s `_CODE_TAIL` strips the number as a unit code. 236 names end up as one word this way. Most are fine ("GLE", "Maverik"), but "Lot" (2), "Site", "Group" and "CITY" are not. Fix: keep the number when what is left is a generic word. This needs a `data.js` rebuild, so it is reported here, not done.
  - **The breaks card at night says "Tomorrow" next to "tomorrow 8:00 am".** At 375 the leaving row wraps onto two lines. It is the same redundancy as item 3. Left alone because `breaks_check` pins that label; change both together.
  - **Located first visits ask for location on page load.** If the prompt is left unanswered, the welcome card waits up to 9 s. This is an earlier deliberate decision, but it is the likeliest "confusing first minute" for the web.
  - **With no location, a chain tile opens a national list.** The first row is in Carbondale, IL; the map shows clusters. It works, but it has no sense of "near you".

**Not done: item 6 (App Store rating prompt).** The web half was written (bridge 3 `rateMoment`, with the triggers and limits as specified). The tool permission system then refused the edit to the iOS project (`ios/ChargeAndChew/*.swift`), which the original brief had put off-limits. The web half was taken back out, because on its own it would only remove the existing ask after Directions. It is kept as a patch at `scratchpad/sf/item6-web.patch`.

Screenshots: `scratchpad/sf/shots/`:
- `before-*`/`after-*` (chips at 2 pm; the card at 2 pm).
- `before-22h-*`/`after-22h-*` (the card at 10:30 pm).
- `*-hero-01h-*`/`*-hero-23h-*` (welcome card).
- `fr-first-*` (first-run pass).

## Changes made: first-run 2026-11-28

A 1-star rating with no text came in, so this batch works on the first minute. Branch `director/first-run-2026-11-28` from main `33d70beb3f`. Not pushed. Process: `./check.sh` green before every commit. Guards were mutation-tested with `tools/mutate.py`: 21 mutations, all caught in the end. One survived at first, and a case was added for it. A new offline suite, `tools/first_run_check.mjs` (11 cases, ~30 s), is in `check.sh`. Before/after shots were taken at a fixed clock with a CDP harness and Overpass at NXDOMAIN. SW `cc-v56` (bumped once, with `sw.js`).

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1 (`958905989f`) | **Station names keep a number that is the name.** `ungeneric()` runs after de-duplication, from each kept listing's own AFDC name, so no merge can change (the UI-36 trap). A one-word Lot/Site/Group/Point/Building/Bay/Garage/Hwy/Route/Exit gets its number back. So does a longer name ending in Lot/Hwy/Route/Exit/Building, and Phillips 66, Super 8 and Motel 6. A number that only counts the listings of one place stays off: `mark_counted()` looks for a twin with another number within the same-name merge's 200 m. A one-word generic leftover becomes the street. `data.js` was rebuilt from the local inputs only (no fetch). `generated` was kept at 2026-11-11. Pages were rebuilt. | The first stop a Santa Monica user saw was "Lot" (AFDC "Lot 27"). | **51 names changed, nothing else:** same 13,926 sites, every other field and key identical. Examples: Lot → Lot 27, Lot 29 (Santa Monica); Site → Site 2; Group → Group 101; Point → Point 50; Building → Building 125; BAY → Bay 13; Phillips → Phillips 66 (2); Super → Super 8; Motel → Motel 6; City of Los Angeles Lot → … Lot 702 (11); 2007 S Hwy → 2007 S Hwy 77; Esd Exit → Esd Exit 68; CITY → 28 E Columbus St; GUEST → 343 Harding Pl. `verify.py`: data and unit cases; 8 mutations. |
| 2 (`f4ce63594a`) | The plan card's night option is now "**morning**" beside the day picker (Tomorrow, or Today after midnight), as on the welcome card. Its value `m` is unchanged. Below 350 px the two pickers shrink toward the text they show. | At night the card read "Tomorrow" next to "tomorrow 8:00 am", and the time dropped to its own line at 375 and 320 px. A select is as wide as its longest option. | Leaving row went from **3 lines to 2** (leaving, then arrival) at 375 and 320, light and dark. The time picker went from 178 to 108 px. `breaks_check` cases were updated in the same commit (10:30 pm at 375, 1:30 am at 320, one-line check); "las vegas" cases all pass. `first_run_check` and `verify.py` were updated; 3 mutations. |
| 3 (`d5e9166e24`) | **The welcome card no longer waits on the location prompt.** While the prompt is up the card shows at once, and it updates when the prompt is answered. Allowed: From becomes "Your location", the example drives go, and the map and list move to you behind it. Refused: the card stays as it is. Already allowed: no card, as before. Already refused: card at once, as before. In the iOS app the card waits a 1.5 s grace instead of 9 s, because WebKit's permission state is not CoreLocation's. | A new web visitor who did not answer the prompt saw a bare national map for up to 9 s. | Card at **0.9 s** with the prompt pending (was 9 s). `first_run_check`: 8 cases (web and app, each answer). 7 mutations. |
| 4 (`510bc73ef1`) | **A chain tile with no location lists the nearest to the visitor's time zone.** This is the path the search box already takes for "ihop" with location refused (`nearestTz()`, factored out of `locate()`). It shows the same toast, "No location — showing IHOP stops nearest your time zone. Add a city, e.g. "ihop in Austin"", and frames the nearest 25. A position that arrives later re-sorts around the visitor. | The list opened in Carbondale, IL: the national list sorted by shortest walk. | On a Los Angeles clock the first rows are City National Plaza, 515 Flower and Francisco St, all in LA (were Carbondale IL, Marion IL, Lexington NC). Sort is "Nearest". `first_run_check` case; 3 mutations. |

**iOS first run (code reading only, no Swift edits):** the page's new behaviour needs no iOS change. The shim (`NativeBridge.swift`) parks the request while the system sheet is up; the card shows behind it after 1.5 s; an answer resolves or rejects the parked call.

**Found while reading, not changed (reported, Suspect S2):** a "Don't Allow" on the iOS system sheet is followed at once by the app's own "Location is off for Charge & Chew → Open Settings" alert. This is the nag `NativeBridge.locationManagerDidChangeAuthorization` says it avoids. The cause is the page's `locate()`: after any error it retries with high accuracy, even on PERMISSION_DENIED (code 1). That second call reaches `serve()` while the app is `.denied` and fires `onLocationDenied`. The same alert likely also shows on each later launch with no remembered area. The fix is web-only and one line: skip the retry when `err.code === 1`. It changes what happens after a denial, which this brief ruled out, so it is left for a decision.

**Not done / left alone:**
- A chain **chip** or the **picker** with no location still opens the national list by walk. Only the tile was in scope; the same `nearestTz()` call would fix both.
- `level2.js` was not rebuilt; it needs an AFDC fetch.
- The iOS bundle was not synced (`ios/sync-web.sh`).

Screenshots are in `scratchpad/fr/shots/`, as `before-*` / `after-*` pairs:
- `1-located` (Santa Monica, 2 pm light and 9:30 pm dark)
- `2-night-375` and `2-night-320` (10:30 pm)
- `3-pending-1s`, `3-granted`, `3-denied`
- `4-ihop-noloc`

## Changes made: data refresh fix 2026-12-08

The weekly "Refresh data" workflow failed four weeks running (Nov 16, 23, 30, Dec 7); the live data is still the 2026-11-11 build. Two checks in `verify.py` stopped it.

1. **UI-36 false positive** (`fix: a whole 60-character station name is not "cut"`). The guard guessed "cut mid-word" from a display name's length (exactly 60, ends in a short word). AFDC sent "Kennewick, WA Rechargery Relay @ Circle K - W Clearwater Ave" whole. The build made the same guess: in a chargers.json fetched at 120 characters it still put an ellipsis on every 60-character name.
   - `build_data.cut_limit()` now tells a 2026-10 file (cut at 60; nothing longer in it) from a current one (cut at 120).
   - verify now judges a cut from the raw AFDC name in chargers.json, matched by id.
   - The apostrophe and Tesla-tail parts are unchanged.
   - 7 mutations: all caught.
2. **Amenities cache stopped growing** (`fix: the amenities gap-fill no longer depends on Overpass`). Overpass returned 502 to every request from the runner, and the backoff took ~47 min of each run. The 180 new chargers never got their cells.
   - `fetch_amenities.py` now gets at most `OVERPASS_BUDGET_S` (300 s in CI) for the whole run.
   - The fallback is `amenities_from_pbf.py --fill-missing`. It fills only the missing cells, from the Geofabrik extracts of only the states those chargers are in (AFDC `st` mapped to Geofabrik slugs, md5-checked). The workflow downloads one state at a time and deletes each file once filtered.
   - It merges into the cache: kinds only grow, cells are only added (asserted), and nothing is replaced. `--dry-run` decides whether osmium-tool gets installed at all.
   - The verify threshold now warns above 1% uncovered and fails above 3%. An uncovered charger only lacks its quiet signals and never shows wrong data, so freezing every charger for it cost more than it protected. Both fills failing for weeks still stops the refresh at about 480 chargers, after weekly warnings. On the runner, verify's warnings are now `::warning::` annotations.
   - Verified locally (no Overpass contact; the budget test is offline):
     - WA simulation: 41 chargers' 66 cells were removed from a copy of the cache, then refilled in 7 s. Toilets 107/107, playground 111/111, mall 3/3 and rest 4/4 came back identical.
     - WA+RI+DE run (3 extracts and an osmium merge): 80 cells in 54 s. Two toilets in Hood River, OR, across the river from a WA charger, are left out. This is the known cross-state-line limit. One rest area was deleted in OSM since 11-12.
   - With the committed chargers.json, the real cache already covers every charger (0 cells missing). The 180 uncovered are in the AFDC list only CI fetches, so the next run fills them.
   - The rebuilt data.js and pages differed only in date stamps, so they were not committed. Committing them would have claimed "Data as of December 8" for November data.

## Changes made: 2026-12-10

- **Data refresh proved on the runner** (run 48025492559, `97e90b5ce4 Data refresh 2026-12-08`). Overpass gave 502 again and stopped at its 300 s budget. The Geofabrik fallback filled all 738 missing cells from 39 state extracts in ~70 min; nothing was left missing and verify passed. The data now holds 14,085 chargers. The run took 1 h 36 min of the 180-min limit; it was a one-time catch-up after four missed weeks. The Kennewick name is whole on the live site. iOS picks the data up via `DataUpdater` (same `fmt` 1, newer `generated`).
- **`6c215ca47c`**: with no area (no location, route or state), a chain chip, an "Any food/store" chip and the All-chains picker now list the nearest to the visitor's time zone, as a welcome tile does (`nowhere()` + `nearestTz()`). Before, they opened the national list by walk. `first_run_check` has 3 new cases. Its iOS grace case is now timed on the page's own clock: it had flaked twice under load. Guards were mutation-tested: 4 for verify, 5 for first_run. SW `cc-v58`.
- The full suites were run on the new data: trip_plan_check 152/152, search_audit 277/277, breaks_check all pass.
- Still open (known limit): a cell across a state line is filled only from the charger's own state's extract.

# Audit, 2026-12-10: toward "perfect" (after everything through c04fc95d8e)

Audits: `.director/bugs-2026-12-10.md` (23 bugs: 0 S1 · 7 S2 · 16 S3), `.director/ui-2026-12-10.md` (UI-56…UI-88: 3 P1 · 14 P2 · 16 P3), `.director/design-2026-12-10.md` (product, research, 20 items). Branch `director/perfect-2026-12-10`.

## First impressions
The road-trip planner is the best in its category: one tap gives a timed, readable plan that goes into the calendar, a group chat or an indexed trip page. What stands between this and "perfect" is mostly not polish:
1. Plans don't know the driver's car. 47 of 300 trip-page stops are Tesla Superchargers with no CCS plug, and plan rows don't name the network.
2. The store page: 1.0 stars from 1 rating, an October description, and one narrow rating moment.
3. No reason to come back: no recent or saved drives.
4. Positioning still says "chargers near restaurants".

On the fix side, search has holes around states, short forms and dates. The stop card hides the food on small phones. Larger Text breaks the welcome and breaks cards.

## Research summary
PlugShare 8.0 (Nov 2026) made saved trips its headline. ABRP, Tesla nav and Google Maps with Gemini now show food near chargers. The charge-and-dine chain deals (e.g. Steak 'n Shake with Tesla) make "meal-timed plan" the differentiator, not "chargers near food". Sources are in the design audit, §2.

## Scorecard (Nov 10 → now)
Value 7 → 8 · Onboarding 6 → 8.5 · Core flows 6 → 8 · Visual 7.5 → 8.5 · Features 7 → 8 · Retention 3 → 5 · Trust 6 → 7.5 · A11y 6.5 → 8 · Store/ASO 4 → 4.5 · Growth 3 → 5.

## Top 3 highest-leverage changes (all need approval)
1. **Plans that fit the car.** Name the network on plan rows and trip tables. Ask "Driving a Tesla? Yes / Another EV" once. For other EVs, rank a no-CCS Supercharger behind open sites.
2. **The store's first impression.** More rating moments (calendar added, plan sent, second-day Directions), a plan-first description and promo text, a holiday In-App Event, and the name/subtitle "EV Road Trips".
3. **A reason to come back.** Recent and saved drives on the device; "Lunch nearby, likely open now" for located users at meal hours.

## Backlog: fixes, built now without approval (in batch order)
**Batch D (search and correctness):**
- BUG-C01/C07: a state search uses the state view.
- C03/C13: aliases lv, sd, kc; ZIP → ZIP is a trip.
- C04: a leading filter word in a trip query is a filter.
- C05/C18: dates in trip queries, and a day picker that reaches the dates it accepts.
- C02: a dead page offline.
- UI-56: the empty state prints raw HTML.
- C06: charge-time model.
- C08: a partial chain plus Enter.
- C10: Send plan pins the leaving time.
- C11/C12: "near me" refused; `?from=me` refused.
- C16: share text from "Your location".
- C17: out-of-range `?at=`.

**Batch E (stop card, Larger Text, small UI):**
- UI-58/59/60: food first, a denser chip row, the name stays.
- UI-57/61/63: a Larger Text pass.
- UI-62, UI-69, UI-70.
- C09: removed saved stops.
- C14: power sort by plug.
- C23: focus after Escape.
- UI-P3 polish (UI-73…88) where it is clearly a fix.

**Batch F (data and copy):**
- C19: city casing and address-as-city.
- C20: code names.
- C21: kw 0.
- C22: duplicates, if confirmed.
- The "open 24 hours" page copy (design #12).
- Plain-language breaks subtitle (design #8).
- `ios/AppStore.md` 1.1.2 live (design #20).
- C15: break scoring keeps walk ahead of kW when the walk crosses a highway. A conservative fix.

**Batch G (layout):**
- UI-64: tablet layout.
- UI-65/66: desktop sidebar chips; route-mode order.
- UI-67/68: phone map density; national fit.
- UI-72: guide trip table.

## Needs approval (collected for the user)
- **Design #1–3:** car-aware plans.
- **#4:** more rating moments.
- **#5/#13/#14:** listing text, screenshots and name (an App Store release).
- **#6:** recent and saved drives.
- **#7:** Send plan / calendar sticky footer.
- **#9:** Lunch nearby.
- **#10/#11:** home title, trip-page holiday block.
- **#15:** Steak 'n Shake.
- **#17:** Universal Links.
- **#18:** widget.
- **#19:** metro radius.
- **UI-71:** the Tesla mark resembles Tesla's logo.
- **iOS 1.1.3 build:** bundles the 12-08/12-10 web fixes.
- **Owner-only tasks:** Bing Webmaster, submitting the In-App Event.

## What not to change
No state-of-charge routing. No live availability. Brand-style network marks only. Zero backend and free. The welcome, breaks and stop-card designs are adjusted, not redesigned.

## Changes made: batch D (2026-12-10, search and correctness)

Process: every item was implemented in the working tree, then its exact state was copied (rsync, no `.git` or iOS build products) to `scratchpad/buildD/gN` and gated there with `./check.sh` (log `scratchpad/gateD.log`, never piped); the commit is that gated state. Items 3–6 share one commit and one gate, and items 8–12 another, because they touch the same parser and boot code. New guards: `tools/search_flow_check.mjs` (offline, end to end: 32 cases), `tools/offline_check.mjs` (the server really stopped), 43 new `verify_search` cases (320 → 363), `verify.py` checks, `sw_test` cases and four `search_audit` `@state` cases. Each guard was mutation-tested with `tools/mutate.py` (28 mutations, all caught; one more, on a `knownPlace` change, was not caught, which showed that change was redundant, so it was taken out). Overpass was never contacted (NXDOMAIN in every harness). SW `cc-v59` (bumped once, with `sw.js`). Not pushed.

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1 (`e974756bae`) | The empty state uses its subject as built (already escaped), not `esc()` of it (UI-56). | "Nothing matches" printed `<span aria-hidden="true">🦫 </span> <span class="nw">Buc-ee's</span> has…` as text. | `verify.py` call-site guard; `search_flow_check` opens `/?at=44.80,-68.77&chain=Buc-ee's` and finds no markup in the text. |
| 2 (`1a221667f2`) | Offline, a guide page never opened (`/trip/…`, `/near/…`, `/in/…`, `/along/…`) is sent to the app asking the page's question: `/trip/atlanta-to-nashville/` → `/?q=atlanta to nashville`, `/near/ihop/tx/` → `ihop in tx`. Other paths go to `/` (BUG-C02). | The worker served `index.html` at the guide's address. Its relative `data.js` missed the cache, and the app stuck on "data.js failed to load". | New `tools/offline_check.mjs` (in `check.sh`): it installs the worker, **kills the server**, then opens 3 guide pages. Each reaches the booted app with the question in the search box. It fails with the old fallback. `sw_test`: 3 cases for the mapping. |
| 3–6 (`f030075558`) | **States** ("texas", "in n out in nevada", "free chargers in oregon", "waffle house georgia", "washington state", "chargers in sd") open the state view (`?state=XX`) before any place lookup, so they also work offline (BUG-C01/C07). "new york" and "washington" alone stay the cities. A place searched after a state view now leaves it: before, "denver" after a Texas landing listed Texas's 865 stops under "Denver, CO" (found while building this). **Short forms** `lv`, `kc`, `abq` and `jax` are cities. `sd` is San Diego only as one end of a drive and stays South Dakota elsewhere. A ZIP can be either end of a drive (C03/C13). **Leading filters** ("tesla only la to vegas", "150kw…", "ccs…", "free…") are filters, not the start (C04). **Dates** ("on dec 24", "12/24", "december 24th", "the 2nd of january", "for christmas", "christmas eve", "new years eve", "4th of july", "memorial/labor day") set the leaving day. Past the 60-day reach, a toast says so and the plan leaves today (C05; Thanksgiving out of range now says so too). The **day picker** reaches the same 60 days, with Thanksgiving, Christmas Eve, Christmas and New Year's named (C18). | All of these sent people somewhere wrong without a word: Leavenworth County, KS (1,603 mi) for "la to lv"; a 25-mile circle on Texas's middle; "Couldn't find Tesla Only, Louisiana"; a Christmas trip planned for now. | `verify_search` +38 cases, including names that must stay places ("orlando to christmas fl", "seattle to friday harbor"). `search_flow_check`: 10 state cases (offline), 8 date cases at a fixed clock, and the picker. `verify.py` day-picker node test and wiring checks. 11 mutations caught. |
| 7 (`df707a414a`) | The 10–80% estimate follows the car's curve (a straight line from its peak down to 0.26 of it, which averages the old 0.55), capped flat at 0.9 of a slower charger's rating (BUG-C06). `planner.py` has the same model. 9 trip pages' FAQ answers changed, for example Charlotte → Asheville 39 → 29 min. | 0.55 was applied to the charger's kW, so a Model Y on a 50 kW unit read 1h 55m (it is ~70 min). That affected 2,600+ sites, the "sit-down meal" advice and the charge sort. | Model Y 50 kW: 115 → **70** min; 62 kW: 92 → 56; 150 kW: 38 → 27. 250 and 350 kW are unchanged (23). Bolt (55 kW peak) is unchanged at 90 except 50 kW (99 → 92). `verify.py`: ranges, the call site, `CHARGE_TAPER` and the formula kept equal in JS and Python. `search_flow_check` reads the row badges in LA. `build.py` rerun. 4 mutations caught. |
| 8–12 (`f612476146`) | **C08**: a chain half typed ("taco bel") drops the leftover when it only begins a word of the chain's name. It still keeps "taco bell bellflower", "in bel air" and "starbucks in star". **C10**: "Send plan" always pins `leave=` (the plan's own start), so a leave-now plan opens at the same time for a friend. **C16**: a drive from coordinates (Your location, a pin) is named by our town within 3 miles of the start, else "My location"; it used to take the first charger's town ("Pacific Palisades → Las Vegas" from Santa Monica). **C11**: "X near me" with location refused lists X nearest the time zone, like "X". **C12**: a `from=me` link with location refused toasts and focuses From on phones too. **C17**: `?at=` outside the US (lat 18–72, lon −180 to −60) or unreadable is dropped from the URL, with a toast. | Each was a dead end or a wrong answer with no message (bugs audit, 12-10). | `verify_search` +5 (C08). `search_flow_check`: share text and link at a fixed clock from a cached route (C10/C16), refused-location cases (C11/C12, phone touch), 5 `?at=` cases, "taco bel" (C08). 7 mutations caught. |

**Full suites** on an rsync snapshot of the final tree (`scratchpad/buildD/fin`): `search_audit` (full, live Nominatim and OSRM) **281/281**, `trip_plan_check` (every trip) **152/152** (330 rows), `breaks_check` **all pass**.

**Left open / decisions:**
- **C12 was mostly a harness artifact.** The toast already showed; the audit's observer was installed after boot. The real gap was the missing focus on touch devices, which is now fixed for the link case only. Typed "on my way to X" still doesn't focus on phones (deliberate: the keyboard would come back).
- **A bare state as a trip end** ("la to texas") still routes to the state's middle. Only `sd` was given a trip meaning. Rejecting states as ends is a product call.
- **"non tesla la to vegas"**: the parser has no "non-Tesla" filter at all ("non tesla" reads as Tesla). This is a pre-existing gap, not in this batch.
- **check.sh lost its executable bit** in commits `1a221667f2` and `f030075558` (staged with mode 644); `df707a414a` restores 755. `bash check.sh` worked throughout; `./check.sh` at those two commits would not.
- **Charge model**: slow-peak cars (Bolt) still read long (~90 min vs ~60 real), because the straight-line taper suits fast-peak cars. It is unchanged from before, not made worse.
- The iOS bundle still needs `ios/sync-web.sh` and a build to get these fixes (NOTE in the bugs audit).

## Changes made: batch E (2026-12-10, stop card, Larger Text, small UI)

Process: as batch D. Every item was built in the working tree; each commit's exact files were assembled from the diff (no working-tree writes, `scratchpad/buildE/build_stage.py`), copied over an rsync snapshot of the tree (`scratchpad/buildE/gN`) and gated there with `./check.sh` (log `scratchpad/gateE.log`, never piped). The commit is that gated state, staged blob by blob (`check.sh` stays 100755). New guard: `tools/ui_fit_check.mjs` (offline, in `check.sh`, 22 cases, ~1 min), which runs the iOS shell's own `textAdjustJS` at 150/200/310 % in Chrome's mobile emulation; on the batch-D tree 21 of its 22 cases fail. `verify.py` gained live-statement checks for every JS fix. Mutation tests with `tools/mutate.py`: 15 against `verify.py` and 14 against `ui_fit_check`. Three of the 14 first came back NOT CAUGHT. The "From" label check now measures the label's text, not its box, and is caught. The UI-70 mutation had targeted the wrong text; once fixed, it is caught. The network-line layout (UI-59) still passes `ui_fit_check` when broken, so a `verify.py` rule pins it, and that rule catches it. Every fix has at least one guard that fails when it is reverted. Overpass was never contacted (NXDOMAIN in every harness). SW `cc-v60` (once, with `sw.js`). Not pushed. Before/after screenshots at fixed clocks (8 am for the LA → Vegas plan, 6 pm MT for Denver → SLC): `.director/screens/2026-12-10/E-before-*.png` and `E-after-*.png`. Those are 33 before and 31 after, and `.director/` is git-ignored.

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1–2 (`629f6f5c24`) | **Stop card** (an adjustment of the protected design): "How long would I charge here? Set your car" moves under the places and their signals; speed, stalls and 24h are line 1 and the network a quiet line 2 on phone and desktop alike (UI-59); place chips are 36 px to the eye and 44 to the finger, and only the name ellipsizes, never the minutes; a short card opens scrolled just far enough to show the first two places, with the name pinned (sticky, hairline once stuck, at most two lines; one at Larger Text) (UI-58/60). The network mark's svg no longer paints over the pinned name (Leaflet's svg z-index 200). **Larger Text** under `html.bigtext`: welcome card labels above fields, one-column drives and chain tiles, smaller heading, wrapping pickers (UI-57); breaks clock/meal/mile on one line and the food line wraps, route card count no longer cut (UI-61); area line: radius on its own line, "+" only on the pinned chip, sort/share under the count when needed (UI-63); icons grow with the text through `--tsa`, read from the shell's `-webkit-text-size-adjust` (UI-86: `em` does not follow text-size-adjust in Chrome, measured). | 320×568 showed **0** places, 375×812 two and a half, 200 % none; the welcome card overflowed from 150 %. | `ui_fit_check`: 320×568 ≥1 place wholly above the actions (was 0), 375×812 3 (was 2), the meta order on phone and 1280, the name pinned after a scroll, 150/200 % a place with whole names, 310 % the food starting above the actions; welcome card at 150/200/310 % nothing past its edge, "From" clear of its field, the day picker whole; area label whole and icons ≥ 14 px × factor; breaks rows. `verify.py`: `foodFirst(box, head);`, the stuck toggle, template order, `--tsa` observer. |
| 3 (`cebcaf211e`) | **UI-62**: "across hwy" is the first item of a break's signal line (it was the cut end of the food line). The hairline meant for the small mark after the minutes no longer draws a stray bar before the `.sig.xh` signal (rows had it too). The break's walk minutes are amber, as on the stop card (UI-78, part). **UI-69**: example tags "route", "instant", "chain", "brand", "place" gone; live lookups say "near you". **UI-70**: `#useLoc` 25×25 → 45 px to the finger, Filters segments 42 → 50, the About mark 36 → 44 (`::after`, coarse pointer only). | Each was measured in the 12-10 UI audit. | `ui_fit_check`: Denver → SLC at 6 pm MT, the Laramie row's food line has no "across", its signal has no border; suggestion tags are only "near you"; taps 8 px off each side of `#useLoc` land on it. `verify.py` live-statement checks. |
| 4 (`ad04b1d142`) | **BUG-C09**: the badge, the Saved title and the empty state count only saved ids the data has now (`favLive()`; Level 2 ones once `level2.js` loads, recounted then). Stored ids are untouched. With none left to show, the empty state says they are no longer in the charger data (or are Level 2) instead of "No saved stops yet". **BUG-C14**: "Fastest charger" sorts by `kwFor(s, F.plug)`. **BUG-C23**: after Escape on the first-run welcome card (opened with nothing focused), focus goes to `#placeIn`; only after Escape, so a tap never raises a phone keyboard and Plan / a chain tile keep their own next step. | Bugs audit 12-10. | `ui_fit_check`: `cc_favs=[251905,172043,375431]` → badge 1, 1 row, all 3 ids still stored; with an area "1 saved · none here" and "Your saved stop isn't in this area"; `/?at=34.05,-118.24&r=50&plug=ccs` Fastest charger → kW non-increasing (was 400, 150, 400…); real Escape key via CDP → focus `placeIn`. `verify.py`: call sites, and `favs.delete(` only in the user's own unstar. |
| 5 (`2ba703f2f6`) | P3 fixes: UI-73 placeholder "Chain, place or trip" under 360 px; UI-74 "every network, no filters" a quiet block line, no dangling "·"; UI-75 a scrolled chip row fades its leading edge; UI-76 the phone map credit wraps (dead `max-width:62%` removed); UI-77 Leaving pickers sized to their content (`field-sizing`, ignored by old engines), "arrive" stays on the line; UI-79 "Include Level 2" with "slower, at the chains" in the hint, CHAdeMO padding at 320; UI-80 car specs under the name on phones; UI-81 "10-minute" / "10–80%" don't break in About; UI-82 an empty `#routeInfo` takes no space; UI-83 the filter bar's "Show all chargers" is an outline reset (filled only in the empty state); UI-87 404 "This page doesn't exist". | Clearly fixes from the P3 table. | `ui_fit_check` (placeholder at 320), `verify.py` (UI-73/75 call sites), `verify_ui` (the sheet title markup), `first_run_check` (night leaving row at 320/375 still one line), screenshots. |

**Full suites** on an rsync snapshot of the final tree (`scratchpad/buildE/fin`): `search_audit` (full, live Nominatim and OSRM) **281/281**, `trip_plan_check` (every trip) **152/152** (330 rows), `breaks_check` **all pass**. Each commit was gated (`check.sh` all suites passed; `ui_fit_check` 14 → 17 → 21 → 22 cases as they landed).

**Skipped, and why:**
- **UI-71** (Tesla mark): the owner chose it.
- **UI-78** mile style: the route list's green mile badge is that list's index marker; making it dim text is a design choice, not a fix. Only the amber walk minutes were done.
- **UI-81** About as a bottom sheet on phones, **UI-82** a "Try again" button on route errors, **UI-85** radius tokens, **UI-88** guide-card chip wrapping (`build.py`, regenerates ~1,800 pages; fits batch F/G): redesign or refactor, not a fix.
- **UI-84** signal-line density: tightening it trades the 44 px targets the batch just added.

**Left open:**
- **310 % on a 375 px phone**: the stop card's visible band is 315 px (the sheet takes the rest), so it holds the pinned name, the stacked More / Directions and the top of the first place. Showing more needs a full-height stop sheet under Larger Text: a design change for approval.
- **Larger Text was verified in Chrome's emulation**, the shell's own JS; WebKit itself was not run (no simulator in this batch). `--tsa` is read from the inline style the shell sets, which is engine-independent.
- At Larger Text the full sheet (82 % of the screen) still covers the route card's second line; unchanged in size, now visible in mid state.
- The car-set stop card still puts its compatibility line and dwell advice above the places (only the set-up prompt moved).
- iOS bundle: needs `ios/sync-web.sh` and a build.

## Changes made: batch F (2026-12-10, data and copy)

Process: as batch E. Each item was built in the working tree, its exact state copied (rsync, no `.git`, `.claude` or iOS build products) to `scratchpad/buildF/gN` and gated there with `./check.sh` (log `scratchpad/gateF.log`, never piped); the commit is that gated state, staged blob by blob from the snapshot (`check.sh` stays 100755). `data.js` was rebuilt only from the committed inputs (`data/chargers.json`, `pois.json`, `amenities.json`), never fetched; `generated` kept at **2026-12-08**. Overpass was never contacted. SW **`cc-v61`** (once, with `sw.js`, in the first commit). Each new guard is a live-statement, unit or generated-output check in `verify.py` (or `breaks_check`), and each was mutation-tested with `tools/mutate.py`: **30 mutations, all caught** (rebuilding `data.js` or the pages first where the mutation was in a generator). Not pushed.

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1 (`43fb3f35fe`) | **BUG-C19**: `build_data.city_case()` gives a lower-case city its capitals, particles kept ("Truth or Consequences", "Coeur d'Alene"); `fix_address_cities()` gives a city with a digit the nearest same-state listing's city within 25 km. **10 cities**: "los Angeles", "sierra vista", "old saybrook", "colorado springs", "Delhi charter Township", "Whitehouse station", "Yorktown heights", "Schiller park", "Mount joy"; "8900 E. Buckeye Ave." → **Spokane Valley**. | They reached rows (the second IHOP row in the LA time zone), `/in/` and `/near/` pages and JSON-LD `addressLocality`. | `verify.py`: no such city in `data.js`, unit tests, both calls live in `clean()`; 4 mutations caught. Diff: only those 10 `city` fields. |
| 2 (`d44a4b975e`) | **BUG-C20**: after de-duplication only (the UI-36 trap), `uncode()` after `ungeneric()`: a **code name** (one token of vowel-less letters and a number, or no word of 3+ letters: "COM1-1", "L840", "HSM1", "CPWS1", "Txb #65", "620", "6345 US", "DC CR4", "N 3Rd St EV") becomes the street, or "<Network> · <city>" when the street is prose ("COM1-1" → "ChargePoint · New York"); "Lot 27", "Bay 13", "Wawa #655", "One9", "H-E-B" stay. A leading **"(Host) - "** is dropped (7). **Typos** "Southboun", "Coutny". A whole name **over 72 characters** loses a "(City, ST)" / ", ST" tail, then a leading network or operator part, before any ellipsis ("Florida Power & Light - EVolution - West Palm Beach Turnpike Service Plaza" → "West Palm Beach Turnpike Service Plaza"). Two cabinets that were both codes and now share a street merge as `merge_ports()` does (NYC "COM1-1"/"Commercial 1 Com1", Smyrna "L582 CL1/CL2"). | 65 names changed; 4 "…" names → 0; 7 bracketed hosts → 0; codes → 0. 14,085 → 14,083 sites (stalls summed: 2+2 → 4, 2+1 → 3). | `verify.py`: no code, bracket, typo or uncut "…" name in the data; 20 unit cases; live calls; the existing port-split check caught the first build (the two NYC rows had become two identical names), which led to the merge. 7 mutations caught. |
| 3 (`7289b646c4`) | **BUG-C21**: no kW is invented. The 45 sites with no power (25 Zefnet, 12 Superchargers, 6 Red E, 2 others) get **no charge estimate**: `chargeMin()` took the car's own peak for them, so they read as the fastest charge and led "Fastest for my car". They now sort after the rated stops in Charge and Power sorts, show no speed badge (as before), and the card still says whether the car fits, with "Power not listed". `planner.charge_min()` the same. | AFDC's only power field is the connectors' `power_kw`, which is what `kw` already is; a network default would be a guess shown as a fact. | `verify.py`: live statements, planner unit test, and the kw-0 count watched (≤ 60). Seen in the app: Plaza Continental with a Model Y set reads "✓ fits your car · Power not listed". 4 mutations caught. |
| 4 (`559f432f93`) | **BUG-C22**: `merge_ports()` also joins two listings whose names are the same street address spelled one way (N/North, Rd/Road…), same network, within 50 m: "1715 N Brown Rd" + "1715 North Brown Road" (Lawrenceville, GA; AFDC "M3 FAST CHARGER" 24 kW and "M3 CPE250" 62 kW) → one stop, 2 stalls, 62 kW. Only this pair changed (14,083 → 14,082). | Two rows for one site. | `verify.py` unit cases (and a 1717/1715 negative); the data-wide port-split check now applies the rule. 3 mutations caught. |
| 5 (`bcbb1c6876`) | **BUG-C15**: the break score, in `breakPicks` and `planner.py` alike. Inside the window: `[off, shut, under 100 kW, far walk, -kW, …]` (kW used to come before the walk; meals already had this order). Outside it, where the nearest stop wins: food across the highway and a charger under 100 kW each count as 10 more minutes of driving. A 5-minute walk on this side does not. | Atlanta → Nashville broke at the 500 kW Buc-ee's charger with Subway a 10-minute walk across the highway; it now stops at the 325 kW Murfreesboro Supercharger, Wendy's 1 min. | 11 trip pages changed, all to a shorter walk or a stronger charger (Benton Harbor 6–7 min → Stevensville 1 min; Tehachapi across-hwy 8 min → Mojave 1 min; Pocatello 50 kW → Chubbuck 350 kW). One trade-off: Victoria, TX takes a 180 kW Ford dealer, Whataburger 3 min, over a 400 kW Walmart, 6 min. `verify.py` live statements and the Atlanta plan; `trip_plan_check` (app vs `planner.py`). 4 mutations caught. |
| 6 (`90722b40d9`) | **Design #12**: "60 of the stops with food are listed as open 24 hours" → "60 of the chargers with food nearby are listed as open 24 hours (the restaurants keep their own hours)" on city pages; the chain and interstate pages and the city FAQ (and its JSON-LD) say "chargers" too. | It read as if the food were open all night. | `verify.py` on generated `/in/`, `/near/`, `/along/` pages; 2 mutations caught. |
| 7 (`b77be0994b`) | **Design #8** (text only; the breaks card design is unchanged): the subtitle says "3 stops · lunch and dinner"; with no meal on the drive, the one soon after arrival ("dinner after you arrive"); "longest leg ~X" only when nothing else is said and never beside the gap row. "about every 1.8 h of driving" is gone. The arrival stays where it was, on the Leaving line (repeating it in the subtitle would say it twice). | Planner language (11-12 review §1c, 12-10 design A3). | `breaks_check` gained a subtitle check on every case (and prints the subtitle): all 37 pass, e.g. "2 stops · lunch", "24 stops · breakfast, lunch and dinner", "dinner after you arrive". `verify.py` pins the code. 2 mutations caught (one in `breaks_check`). |
| 8 (`fafbbd3107`) | **UI-88**: a guide card's last chip and "+N" are one nowrap unit, so "+6" never sits alone on a line. **UI-72**: a trip-plan stop is one charger line ("500 kW · 16 stalls"), no station name under the town when it repeats the town or a listed chain ("Burger King" under Barstow read as the food; "Murfreesboro, TN" twice), the walk minutes amber as in the app, the arrival's city kept whole. | UI audit 12-10. | At 375 px in the browser: 13/13 "+N" on their chip's line, no horizontal overflow, Barstow's row 4 lines → 3. `verify.py` on the generated pages and CSS; `trip_plan_check` and `verify.py`'s plan parser read the new markup. 5 mutations caught. |
| 9 (`54b2cb0022`) | **Design #20**: `ios/AppStore.md` records 1.1.2 (build 47) as live, released 2026-11-29; the stale "waiting for release" lines updated. | Docs. | Read. |

**Full suites** on an rsync snapshot of the final tree (`scratchpad/buildF/fin`): `trip_plan_check` (every trip) **152/152** (329 rows), `breaks_check` **all pass** (37 cases, with the new subtitle check), `search_audit` (full, live Nominatim and OSRM) **281/281**. Each of the 10 commits was gated (`check.sh`, all suites passed).

**Diff of `data.js`** (start of batch → end): sites **14,085 → 14,082** (171737, 313682, 375617 merged into their twins); **65 names**, **10 cities**, **3 stall counts** (the merges), 1 dealership flag (a new street name contains "Subaru"); **kW: none changed** (45 sites still have none, by choice). `matches` differ only by the removed ids; brands identical.

**Left open:**
- **Bay Plaza (Bronx)** stays two stops: 149299 (12 stalls, 75 kW, NACS only, free) and 470870 (8 stalls, 325 kW, NACS + CCS, paid) differ in hardware, plugs and pricing, so they are two installations, not one listed twice (Tesla's site lists only the 12-stall one). **Culver City** 189097/238764 (two named garages at one address) also stay.
- **kW 0**: 12 Superchargers will show no speed until AFDC lists their power; the next weekly refresh may fill some. Power sort puts them last, because an unrated stop cannot be claimed as fast.
- **Victoria, TX** (Houston → Corpus Christi / South Padre) now breaks at a Ford dealership; breaks don't consider dealer hours.
- Some FPL EVolution names still start "Florida Power & Light - EVolution - …": only names over 72 characters are shortened.
- **Lowercase streets** ("515 south Flower st") were left as typed; only cities were in scope.
- `level2.js` was not rebuilt (it needs an AFDC fetch), and `build_level2.py` uses only `pretty_name()`, not `clean()`: Level 2 names and cities do not get the C19/C20 fixes. A follow-up.
- The iOS bundle needs `ios/sync-web.sh` and a 1.1.3 build to get batches D–F.

## Changes made: batch G (2026-12-10, layout)

Process: as batch F. Each item was built in the working tree; each commit's exact files were copied over an rsync snapshot (`scratchpad/buildG/gN`; for UI-67 and UI-65/66 the later items' edits were taken back out of the snapshot) and gated there with `./check.sh` (log `scratchpad/gateG.log`, never piped). The commit is that gated state, staged blob by blob from the snapshot (`check.sh` stays 100755). New guards are `tools/ui_fit_check.mjs` cases (22 → 40, measured at 375, 768, 820, 1024 and 1280) and `verify.py` live-statement and unit checks; each new case was also run against the pre-batch tree, where it fails. **Mutation tests** (`tools/mutate.py`): **26, all caught**. SW **`cc-v62`** (once, with `sw.js`, in the first commit). Overpass, Nominatim and OSRM were NOTFOUND in every harness. `level2.js` was not rebuilt. Not pushed. Screenshots: `.director/screens/2026-12-10/G-before-*.png` and `G-after-*.png` (15 views each; `.director/` is git-ignored).

| # | What changed | Why | Verified by |
|---|---|---|---|
| 1 (`936055623b`) | **UI-68**: a fit keeps clear of the map's button column by stopping *above* it as well as beside it, whichever draws the frame larger, on phones and on maps much taller than wide. `settleFit()` compares `map.getBoundsZoom()` for both. | On a 375 px phone the national view kept the column's side free and lost a half step: the lower 48 was 233 px wide (62 %) in the top third, with Mexico and Bogotá below. Now zoom 3, 328 px (87 %). Beside a landscape sidebar map the column is 4 buttons tall, and stopping above it pushed LA → Vegas into the map's corner, so that case keeps the side. | `ui_fit_check` "national fit": IHOP at 375 (dark), 768, 1024, 1280, plus 375 with no location: width ≥ 0.8 / 0.75 / 0.7 of the map, wholly below the search bar, clear of the buttons. Before: 0.62 at 375. `verify.py` live statements. 4 mutations caught. |
| 2 (`041f825bcf`) | **UI-67**: below zoom 11, a result whose disc would overlap one already drawn becomes a small dot in its network's colour (r 3.4 / 3). Results are taken in list order, so the top of the list keeps the full marks. It is measured in map pixels at the zoom (a pan changes nothing). Zooming restyles through `styleMarks()`, which was split out of `render()` so a zoom doesn't rebuild the list. Full marks are drawn above the dots, the list's first on top. The mark designs are unchanged; red stays Tesla's. | Santa Monica at 25 mi on a phone: 319 full marks, **1,385** overlapping pairs, city names covered. | `ui_fit_check` "map marks" at 375/768/1024/1280: every result drawn, ≥ 40 full marks, **0** overlapping pairs (before 1385/499/499/302). Zoomed to 11.5, every result is a full mark. 5 mutations caught (no thinning, thinning when zoomed in, no restyle on zoom, dots hidden, a wrong overlap radius). Cost: +7 ms per zoom with all 14k sites in scope (24 → 31 ms, desktop Chrome). |
| 3 (`9a3e0e2b10`) | **UI-65**: beside the map the chip row wraps. Filters, Saved, Any food, Any store, Tesla and Other networks fill two lines. The chains get a line of their own that scrolls (the mouse wheel too), with "+ All chains" pinned at its end. The phone row is unchanged. **UI-66 / UI-17**: a planned drive's card comes first, then the search box (while the card is folded), then the chips. A chain typed there narrows the drive ("122 stops near Starbucks on route"). | 2 of 6 quick chips and no "+ All chains" were in view at 1024/1280. The drive's card sat under the chips, and there was no search box in route mode. | `ui_fit_check` "desktop chips" (6/6 quick chips, a chain and "+ All chains" whole, ≤ 3 lines, wheel scrolls) and "desktop route order" (card, then search box, then chips; Starbucks typed narrows the drive), each at 1024 and 1280. `verify.py` chip-scroll and UI-75 checks follow `chipScroller()`. 5 mutations caught. |
| 4 (`753f90050f`) | **UI-64 / UI-18**: the sidebar layout starts at **700 px** (`wideLayout()` and every phone/desktop media query; one breakpoint). From 700 to 899 the sidebar is 360 px, and the legend and buttons sit above the map's two-line credit. At ≥ 900 the legend moves up 10 px (it sat 5 px on the credit at 1024). A tall, narrow map may stop a fit above the buttons (the lower 48 at 768: 57 % → 80 %). | iPads in portrait got the phone layout stretched across the screen: a 748 px route card, "Edit" 700 px from the trip. | `ui_fit_check` "tablet" at 768×1024, 820×1180, 1024×768, touch: sidebar, card ≤ 400 px, map ≥ half the width, nothing past the column, buttons and legend clear of the credit, every quick chip in view. "phone at 699 px stays the phone". `verify.py` UI-27 now pins a single breakpoint (no 900/899 media queries left). 6 mutations caught. |
| 5 (`3e3f6608ec`) | **BUG-C19/C20 follow-up**: `build_level2.tidy()` runs the same `build_data` steps that `clean()` gives data.js, after the per-spot merge: `unshout`, `city_case`, `fix_address_cities`, `mark_counted`, `display_name` (no more `[:60]` mid-word cut), `ungeneric` and `uncode`. Dealerships are flagged on the final name. | Level 2 names and cities missed the 12-10 fixes. | `verify.py` runs `distill()` + `tidy()` on four AFDC-shaped records ("COM1-1" → "ChargePoint · New York", "(Wawa) - Alachua, FL", a long name shortened at a word, an address city → "Spokane Valley", "Lot 27" kept) and pins the call. The committed `level2.js` still passes `verify.py`. 6 mutations caught. |

**Full suites** on an rsync snapshot of the final tree (`scratchpad/buildG/fin`): `breaks_check` **all pass**, `trip_plan_check` (every trip) **152/152** (329 rows), `search_audit` (full, live Nominatim and OSRM) **279/281**. Both failures are live lookups. "central park" (NYC) hit "OpenStreetMap is busy" and passes on a rerun. "penn station" from LA now gets "Couldn't find Penn Station" from Nominatim; it fails the same way on the pre-batch tree (`e50c829603`), so the upstream answer changed (batch G touches no search code). Each of the 5 code commits was gated (`check.sh`, all suites passed; `ui_fit_check` 22 → 27 → 32 → 36 → 40 cases as they landed).

**Left open:**
- **Chip height in the sidebar.** The wrapped row costs space: 3 lines (136 px) at 1280 with a mouse; 4 lines (205 px) on touch tablets, where chips are 44 px and the 360 px sidebar fits Any store and Tesla but not Other networks on one line. Every chip is reachable; making it more compact (icon-only Saved/Filters, shorter "Other networks") is a design call.
- **Thinned dots are still tappable** (14 px tolerance), but in a dense spot a tap may open a dot's stop rather than the full mark next to it. The order is the list's, so the dot is never the better stop. Clustering at zoom 7–9 (UI-67 option b) was not done; that is a product call.
- **iPad landscape with the sidebar was already the layout** (≥ 900). Phones in landscape from 700 to 899 px (iPhone mini/13/14 at 812/844) now get the sidebar too, as the Pro Max already did at 932. Not measured on WebKit.
- **"237 stops on route"** wraps to two lines in the 360 px sidebar beside the sort and share buttons (as on a 375 px phone).
- `level2.js` is not rebuilt here: the weekly refresh will apply `tidy()`. Its first run will change many Level 2 names (whole names instead of 60-character cuts, codes → streets). The `MAX_DROP` guard counts sites, not names.
- **"penn station"** from a non-NYC start no longer resolves via Nominatim (see above). An alias to Penn Station, NYC, like the city short forms, would fix it; that is a search change, outside this batch.
- The iOS bundle needs `ios/sync-web.sh` and a build to get batches D–G.
