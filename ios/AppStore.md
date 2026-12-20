# App Store listing

Everything App Store Connect asks for. 1.0.5 released 2026-10-19; 1.0.6 (build 35, the redesign)
released 2026-10-20; 1.0.7 (build 36) released 2026-10-22; **1.0.8** (build 39, search audit
fixes) approved 2026-10-26 and never released: it is folded into **1.1.0** (build 45, READY_FOR_SALE).
**1.1.1** (build 46) released automatically after approval and was live 2026-11-28.
**1.1.2** (build 47) released 2026-11-29. **1.1.3** (build 48) was
approved 2026-12-11 and never released: the user chose to fold it into **1.1.4** (build 49), submitted
2026-12-12 and released 2026-12-18. **1.1.5** (build 50) is **live**: released 2026-12-20. The old-design preview video is gone and still needs re-recording in
the new design.

**Name** (30): `Charge & Chew: EV Stops`
**Subtitle** (30): `Fast chargers near good food`
**Category:** Navigation · secondary Travel · **Age:** 4+ · **Price:** Free

---

## 1.1.5 (build 50; released 2026-12-20)

The 2026-12-18 speed work (site cc-v69): hidden chargers neither painted nor tappable, one canvas
repaint per restyle, zooming keeps the list, the first 40 rows at once; plus the 2026-12-18 data.
No Swift change. Submitted 2026-12-19: version `67a29b71-bf8c-49ec-bc48-d9e2f5e158b3`, build
`5e40ad66-744a-40a5-9faf-b0326e9a36f4`, reviewSubmission `60049a80-01bb-415a-bf46-2caee04b9424`.
Release is MANUAL: do not release until the user says "release".

**Promotional text, keywords, screenshots, age rating:** unchanged.

**What's New:**
> • Faster: tapping a chain, searching a city and planning a drive all respond more quickly.
> • Chargers hidden by your filters no longer catch your taps on the map.
> • Zooming the map keeps your place in the list.
> • Updated charger data: more than 14,200 fast chargers across the US.

**Review notes** (complete, as sent):
> Charge & Chew finds US DC fast chargers that have a restaurant or store within a short walk.
>
> No account, no login and no demo credentials are needed. Every feature works on first launch.
>
> WHAT IS NEW IN 1.1.5 — how to try it:
> 1. This is a speed and data update; there are no new screens and no new permissions.
> 2. Search:  Denver   then tap a chain chip such as Starbucks: the list and the map update together.
> 3. Pinch the map out and back in: the list below stays where it was.
> 4. Search:  LA to Las Vegas   — the plan with timed breaks appears, each naming its charging network.
> 5. Location is optional: after Don't Allow, everything except "near you" results works.
>
> Data comes from the US DOE/NREL Alternative Fuel Stations database and OpenStreetMap. Contact details are in the review information.

---

## 1.1.4 (build 49; released 2026-12-18)

Everything in 1.1.3 (below, never released) plus the web work of 2026-12-11 evening: plans that fit
the car, recent and saved drives, meals near you, the privacy fixes, and the largest-text fixes.
No Swift change. Submitted 2026-12-12: 1.1.3's release was cancelled in the App Store Connect web UI
and its version record renamed. Version `f9a66dac-4a31-49e3-813d-ea99ed685199`, build
`8d391e37-433e-494a-bef4-20993ce94674`, reviewSubmission `17ed0f4a-0d35-4885-9d84-8ab19ecfa2a8`.
Release is MANUAL: do not release until the user says "release"
(`POST /v1/appStoreVersionReleaseRequests`).

**Promotional text:** unchanged (the everyday line). **Keywords, screenshots, age rating:** unchanged.

**What's New:**
> • Plans that fit your car: every stop names its network, and stops that need an adapter say so.
> • Your recent and saved drives are one tap away in the search box.
> • Lunch near you: at meal times, up to three places to eat by a fast charger.
> • Search understands states ("In-N-Out in Nevada"), short forms ("LA to LV") and dates ("LA to Vegas on Dec 24").
> • More realistic charge times on 50–60 kW chargers.
> • Said no to location? The app no longer asks you to open Settings every time it starts.
> • Larger Text fits better, and iPad has a roomier layout.

**Review notes** (complete, as sent):
> Charge & Chew finds US DC fast chargers that have a restaurant or store within a short walk.
>
> No account, no login and no demo credentials are needed. Every feature works on first launch.
>
> WHAT IS NEW IN 1.1.4 — how to try it:
> 1. On first launch the welcome card appears at once, while iOS asks for location. Tap Don't Allow: no further alert, now or on later launches. Everything except "near you" results works without location.
> 2. Search:  LA to Las Vegas on Dec 24   — the plan is for December 24, with timed breaks, each naming its charging network.
> 3. Answer "Driving a Tesla?" above the breaks: the plan is made again for that plug.
> 4. Tap Save under the plan, clear the route, then tap the search box: the drive is listed under "Your drives". Drives are stored on the device only.
> 5. With location allowed, around 12:30 pm the list starts with "Lunch near you".
> 6. "Add to calendar" uses write-only EventKit access; declining offers Share File (.ics).
>
> Data comes from the US DOE/NREL Alternative Fuel Stations database and OpenStreetMap. Contact details are in the review information.

---

## 1.1.3 (build 48, approved 2026-12-11, never released: folded into 1.1.4)

Everything on the web from 2026-12-08 to 2026-12-11 (batches D–G, the data clean-up, the
analytics bot filter), plus two fixes found in the 1.1.3 simulator pass: a refused location no
longer brings up the Settings alert at every launch, and with Larger Text the map's cluster
counts and credit keep their size. Built from branch director/ios-113-2026-12-11 (main
`2be20a9f47` plus the version bump); the IPA's Web/index.html, data.js, level2.js and highways.js
are byte-identical (sha256) to the repo. Build 48 processed VALID, usesNonExemptEncryption false.
Version `f9a66dac-4a31-49e3-813d-ea99ed685199`, reviewSubmission
`a4b6183a-b109-4bbf-80f3-29dc38cef030` (WAITING_FOR_REVIEW 2026-12-11). Release is MANUAL: do not
release until the user says "release" (`POST /v1/appStoreVersionReleaseRequests`).

**Promotional text:** unchanged (the everyday line). **Keywords, screenshots, age rating:** unchanged.

**What's New:**
> • Search understands states ("Texas", "In-N-Out in Nevada"), short forms ("LA to LV") and dates ("LA to Vegas on Dec 24", "for Christmas").
> • Realistic charge times on 50–60 kW chargers: about 70 minutes for a Model Y, not nearly two hours.
> • Stop cards show the food first, and Larger Text now fits everywhere.
> • Said no to location? The app no longer asks you to open Settings every time it starts.
> • Better breaks: no long walks across a highway. Clearer station names and towns.
> • A real iPad layout and a tidier map in busy cities.

**Review notes** (the 1.1.2 notes, "what is new" steps replaced; the opening "finds US DC fast
chargers… No account, no login…" and closing data-source lines are kept around them):
> WHAT IS NEW IN 1.1.3 — how to try it:
> 1. On first launch the welcome card appears at once, while iOS asks for location. Tap Don't Allow: no further alert, now or on later launches. Everything below works without location.
> 2. Search:  LA to Las Vegas on Dec 24   — the plan is for December 24, with timed breaks (e.g. 12:30 pm Lunch in Primm, NV).
> 3. Search:  Texas   — every fast charger in Texas with food nearby.
> 4. Tap a break: the stop card lists the restaurants first. "Add to calendar" uses write-only EventKit access; declining offers Share File (.ics).

---

## 1.1.2 (build 47, submitted 2026-11-28; released 2026-11-29, live)

First-run fixes from "Next (after 1.1.1)" below. Built from main `2fd2da44bc` plus the version
bump (branch director/ios-112-2026-11-28); the IPA's Web/index.html, data.js, level2.js and
highways.js are byte-identical (sha256) to the repo. Build processed VALID,
usesNonExemptEncryption false. Version `b5d18cbf-87d6-4f01-a3f7-9b2ae662ce70`,
reviewSubmission `206d8cfa-17a1-4a27-a380-e034a2781330`. Release is MANUAL: do not release
until the user says "release" (`POST /v1/appStoreVersionReleaseRequests`).

**Promotional text:** back to the everyday line from 1.1.0 (the Thanksgiving event ends Dec 1):
> Search that knows where you are: type a chain, a kind of place or a town and get the fast chargers near it, even on a weak signal.

With 1.1.2 released (2026-11-29), this everyday line is the live one.

**Keywords:** unchanged from 1.1.1. **Screenshots:** the six 1.1.1 shots, inherited. **Age rating:** unchanged.

**What's New:**
> • Station names keep their numbers: "Lot 27", not "Lot".
> • The welcome screen shows right away, without waiting for the location question.
> • Tapping Don't Allow on location no longer brings up a Settings alert.
> • Fixes for the plan at night, Filters always visible, and a daytime break no longer says "Open late".

**Review notes** (the 1.1.1 notes, "what is new" steps replaced):
> WHAT IS NEW IN 1.1.2 (first-run fixes) — how to try it:
> 1. On first launch the welcome card appears at once, while iOS asks for location.
> 2. Tap Don't Allow: the app carries on without location and shows no further alert or Settings prompt. Everything below works without location.
> 3. Search:  LA to Las Vegas   — the "Suggested breaks" card times each stop (e.g. 12:30 pm Lunch in Primm, NV).
> 4. Tap "Add 2 stops to calendar" under that card (write-only EventKit access; declining offers Share File (.ics)).
> 5. A single stop's "Add to calendar" uses the system event editor and needs no permission.

---

## 1.1.1 (build 46, submitted 2026-11-28, live 2026-11-28; release AFTER_APPROVAL)

Carries everything in "Next" below (live on the web since 2026-10-28 … 2026-11-14): meal-timed
breaks, Add to calendar (EventKit, write-only), Send plan, day/time-aware search, smarter stops,
audit batches A, B and C. Built from main `ec4e03a37c` (web app byte-identical to the live site).
The user asked that 1.1.1 release automatically once approved (`releaseType: AFTER_APPROVAL`);
that covers 1.1.1 only. Submission waits until the In-App Event's reviewSubmission (7272acc4)
is no longer open: only one reviewSubmission can be open at a time.

**Promotional text:** unchanged (the Thanksgiving line on 1.1.0; change it back after Thanksgiving).

**Keywords** (98/100; nothing already in the name or subtitle, no brand names; dropped
`tesla`, `supercharger`, `ihop`, `ice cream`, `dining`):
`charging,road trip,electric car,restaurant,meal,lunch,dinner,calendar,nacs,ccs,route,restroom,kids`

**What's New:**
> • Meals on the way: plan a drive and your breaks land at breakfast, lunch and dinner, with a real meal a short walk from the charger. Pick the day you leave, add every stop to your calendar in one tap, or Send plan to whoever is riding along.
> • Search the way you say it: "thanksgiving drive LA to SF" or "LA to Vegas wednesday 7am" plans that day and time.
> • Cleaner stops: the food first, then the charger, with the one thing that matters most (usually closed, across the highway, restroom likely, late food or a playground). Names are never cut off mid-word.
> • Larger Text goes all the way, in the app and the widget, and VoiceOver lands you on your plan.
> • Offline, a search that needs a signal says so right away. Long drives plan faster, plus many fixes.

**Review notes** (replace the "what is new" steps):
> WHAT IS NEW IN 1.1.1 (meal-timed break plan, Add to calendar) — how to try it:
> 1. Allow location when asked (or decline: everything below works without it).
> 2. Search:  LA to Las Vegas   — the "Suggested breaks" card times each stop (e.g. 12:30 pm Lunch in Primm, NV).
> 3. Tap "Add 2 stops to calendar" under that card. iOS asks for WRITE-ONLY calendar access (EventKit requestWriteOnlyAccessToEvents): the app adds the planned stops and cannot read any existing events. Declining offers Share File (.ics) instead.
> 4. A single stop's "Add to calendar" (open a stop on the plan) uses the system event editor and needs no permission.
> 5. Search:  thanksgiving drive la to sf   — the plan is for Thanksgiving Day, leaving 8:00 am.

**Screenshots** (6.9", `ios/screenshots/1.1.1/`, captioned, no alpha): 1-plan, 2-rows, 3-stop,
4-search, 5-kids, 6-map. See `ios/screenshots/README.md`.

---

## Next (after 1.1.1): shipped in 1.1.2 (build 47)

First-run fixes (2026-11-28, branch director/first-run-2026-11-28). Draft What's New lines:
> • The welcome screen no longer waits for you to answer the location question.
> • With location off, tapping a favorite like IHOP lists the ones nearest your time zone instead of a list that starts across the country.
> • Stations named by a number keep it: "Lot 27", "Phillips 66", "Super 8".
> • At night the leaving time reads "Tomorrow · morning" on one line.

Small fixes (2026-11-27, branch director/small-fixes-2026-11-27). Draft What's New lines:
> • Filters always shows first in the chip row, even with your car set.
> • A planned daytime stop no longer says "Open late" on its card; night stops still say what is likely open when you get there.
> • Fixes for the welcome card's leaving time on small phones and the keyboard focus ring on a stop's star.

The App Store rating prompt (asked for this batch) is **not** in it yet: the iOS side was not changed (see APP-DIRECTOR-REVIEW.md, small fixes 2026-11-27). No review-notes change is needed until it lands.

## Next (after 1.1.0): live on the web 2026-10-28 onward; all of it ships in 1.1.1 (build 46)

From two probes (93, then ~150 queries) the audit did not cover, and meal-timed breaks.
Draft What's New lines:
> • Meals on the way: pick when you leave and long drives suggest where to stop for breakfast, lunch and dinner, at local time, with a real meal a short walk from the charger.
> • "outlet", "casino", "brewery", "school" and other everyday words search near you instead of a town of that name in another state.
> • Cuisines: "sushi", "bbq in Austin", "thai food", "korean bbq near me" find that kind of restaurant.
> • "Directions to San Diego", "take me to Vegas" and "route to Tahoe" plan the drive from where you are.
> • Regions and downtowns: "bay area", "socal", "downtown LA".
> • State codes and street addresses: "chargers in CA", "123 Main St Boise".
> • Roads we can't follow yet (US-101, PCH) say so instead of doing nothing.
> • Landmarks: "Central Park", "Griffith Park", "Mall of America", "Bellagio hotel" go there.
> • Chains by their full or short names: "Chipotle Mexican Grill", "Pilot Travel Center", "mcd", "bdubs".
> • Chains we don't list yet, in a town: "P.F. Chang's in Phoenix", "7-Eleven in Reno".
> • Neighborhoods keep their names: Brooklyn, Harlem, East Los Angeles.
> • Misspelled cities find the city: "pheonix", "sacremento", "cincinatti", "san fransisco".
> • Nicknames and airport codes: "chi town", "atx", "mile high city", JFK, O'Hare (ORD).
> • More ways to plan a drive: "LA-SF", "SF from LA", "Vegas and back".

Also for the next build, from the 2026-11-10/11 app review (branch director/improve-2026-11-10).
Draft What's New lines, most important first:
> • Going somewhere? The app now opens on your drive: From, To, when you leave, and one tap to plan it. No location? Try LA → Vegas, Denver → SLC and more.
> • Planning at night? Your drive leaves at 8 am tomorrow by default, so the plan reads like a real day on the road ("now" is one tap away).
> • Meal stops that keep time: clocks count the time you spend at each stop, long drives say "next day" and "day 3", and late-night breaks go to places open late.
> • Share the plan, not just a link: "LA → Las Vegas · leaving 8:00 am, 12:30 pm lunch in Primm: Carl's Jr. 3 min from a 350 kW charger…", with a link to the trip guide.
> • Route lists show the best stop in each half hour of driving, with "Show all" one tap away. Stations split into one listing per plug now show as one stop.
> • Opening hours are checked at the stop's own time zone, for when you will actually get there.
> • Long cross-country routes no longer freeze for seconds while they plan.
> • Search: "Great Falls", "College Station TX", "Union Station" and "Penn Station LA" go where you mean; offline, a station search says it needs a signal.
> • Accessibility: VoiceOver announces messages and selected options, the results sheet handle is a real button, and the map respects Reduce Motion.
> • Polish: brand names never break mid-word, no hairline seams on the map, 44-point chips, one badge style.
> • After you plan a drive and tap Directions, the app may ask once (per version) for a rating; "Rate the app" is in About.

Smarter stops (batch 8, 2026-11-11, branch director/smarter-stops-2026-11-11). Draft What's New lines:
> • Open late: at night, stops say where food is likely still open (Taco Bell, Denny's, Wawa and other late chains, checked against the hours OpenStreetMap lists), and a night break says "open late" or "may be closed then".
> • Restroom likely: stops at a rest area, a travel stop like Buc-ee's or Love's, mapped public toilets, a 24-hour diner or a big store in store hours say so. Tap it for the reason. Always "likely", never a promise.
> • Good for kids: stops with a playground a short walk away show "playground 4 min", and a new filter shows only those.
> • Honest walk times: a place across a freeway or divided highway from the charger is marked "across hwy" and listed after the ones on your side; plans prefer food on your side of the road.

Take the plan with you (batch 9, 2026-11-12, branch director/calendar-2026-11-12). Draft What's New lines:
> • Add to calendar: put every stop of a planned drive in your calendar in one tap ("Charge + lunch: Carl's Jr., Primm NV"), at the right time in each stop's time zone, with the food there, what's likely open and a link back to the plan. Charge & Chew can only add events; it never sees your calendar.
> • One stop at a time: a stop on your plan says "Lunch on your plan · ~12:30 pm" with its own Add to calendar.

Audit batch A (2026-11-12/13, branch director/audit-2026-11-12). Draft What's New lines:
> • Pick the day you leave: Today, Tomorrow or any day in the next two weeks, Thanksgiving included. The plan, opening hours, calendar events and the plan you share all use that day.
> • A leaving time that has already passed today means tomorrow, and the app says so.
> • Thanksgiving and Sundays: chains that usually close then (Chick-fil-A on Sundays; Walmart, Target, Costco and others on Thanksgiving Day) are marked "usually closed", and plans pick somewhere open.
> • Directions is always one tap away on a stop, however much the stop has to say.
> • Faster: the app's fonts are built in, and long cross-country routes plan in about half the time.
> • iPad in portrait gets the proper layout; on small iPhones the welcome card fits.
> • Opening hours after midnight are read correctly: a place that closed at 11 pm is no longer "open until 3".
> • Picking one network no longer hides Tesla stops on later visits, and opening a shared link no longer changes your saved filters.
> • The map no longer goes blank for anyone who had picked the CARTO map style.

Audit batch B (2026-11-13, branch director/audit-b-2026-11-13). Draft What's New lines:
> • Send plan: a labelled button next to Add to calendar. The link opens the same plan your friends read: the same leaving time and day.
> • Search understands how people say it: "thanksgiving drive LA to SF", "LA to Vegas wednesday 7am", "Denver to Moab leaving tomorrow at 6" plan that day and time.
> • Cleaner results: each stop shows the food first, then the charger, then where it is, with the one thing that matters most: usually closed, across the highway, restroom likely, late food, or a playground.
> • Larger Text now goes all the way: the app follows your largest text size, and so does the widget.
> • VoiceOver and keyboards: after Plan the drive you land on the plan, a stop opens as a labelled card that starts with its name, and "/" jumps to search.
> • Station names are never cut off mid-word ("Wendy's", not "Wendy'S").
> • Offline, a search that needs a signal says so right away.

Audit batch C (2026-11-13/14, branch director/audit-c-2026-11-13). Draft What's New lines:
> • Start typing a drive ("Los Angeles to …") and destinations show how far away they are, nearest first.
> • Your planned drive's card shows the whole trip and "236 stops", the same count as the list.
> • Saved stops elsewhere: the list says "4 saved · none here" instead of "0 stops saved".
> • One consistent type scale: no text smaller than 11 points, and clearer keyboard focus rings.

## 1.1.0 (build 45): historical

Submitted 2026-10-28 (it was WAITING_FOR_REVIEW then); approved and released, READY_FOR_SALE
(checked via the API 2026-11-14), manual release. The text below is as submitted.

1.1.0 carries everything in 1.0.8 and in the 1.0.9 draft (build 42, never submitted). The
approved 1.0.8 was cancelled (Developer Rejected) and its version record renamed to 1.1.0.
Screenshots: the five in `ios/screenshots/1.1.0/`. No preview video.
**Promotional text:** Search that knows where you are: type a chain, a kind of place or a town and
get the fast chargers near it, even on a weak signal.
Apple's age rating gained a required "social media" question (2026): answered **No**.

**What's New:**
> Search, rebuilt to find what you mean, wherever you are.
>
> • Search a chain that isn't near the map (In-N-Out while looking at New York) and you get the ones near you, or the nearest ones, instead of an empty map.
> • A kind of place plus a town searches that town: "pharmacy in Denver", "coffee in Austin".
> • Towns that share a name pick the one near you: Pasadena from Dallas is Pasadena, Texas.
> • Landmarks and nicknames work: LAX, Yosemite, Disney World, Zion National Park, Philly, NOLA.
> • Plurals ("ihops"), common typos ("walmat") and town + state ("jackson ms") all work.
> • "From here to San Diego" starts the drive where you are, and adding a chain keeps your route.
> • Town searches work on a weak signal: any town with chargers is found without a connection.
> • A new search no longer keeps the last one's filters, and the x in the search box takes you back to where you were.
> • Dealership chargers come after public stations, under their own heading.
> • On long drives, the suggested breaks name the longest leg when a stretch has no good stop.
> • Walk times read the same everywhere ("5 min"), and station names and addresses are cleaner.

**Review notes** (replace the "what is new" steps):
> WHAT IS NEW IN 1.1.0 (search) — how to try it:
> 1. Allow location when asked (or decline: search a city instead).
> 2. Search:  pharmacy in denver   — the map goes to Denver and lists stops near pharmacies there.
> 3. Search:  in n out   — the stops nearest you, or the nearest ones in the country.
> 4. Search:  from here to san diego   — a route from your location.

---

## 1.0.8 (build 39, approved 2026-10-26, not released: folded into 1.1.0)

**What's New:**
> Better search, clearer lists:
>
> • Searching a chain that isn't near the area on screen (In-N-Out while looking at New York) now finds the ones near you, or the nearest ones, instead of an empty map.
> • Search understands more: plurals ("ihops"), common typos ("walmat"), "jackson ms" and other town + state searches, and it keeps your route when you add a chain.
> • Dealership chargers are listed after public stations, under their own heading, since they're often for that brand's drivers.
> • Walk times read the same everywhere: "5 min".
> • On long drives, the suggested breaks say the longest leg when a stretch has no good stop.
> • Cleaner station names and addresses.
> • Saved stops and the search box behave more predictably.

**Review notes** (replace the 1.0.7 "what is new" steps):
> WHAT IS NEW IN 1.0.8 (small list and wording fixes) — how to try it:
> 1. Allow location when asked (or decline: search a city instead).
> 2. Search:  tacos in phoenix   — public stations come first; dealership chargers follow under the heading "At car dealerships".
> 3. Search:  denver to salt lake city with starbucks   — the "Suggested breaks" card gives the longest leg.

---

## 1.0.7 What's New

> Smoother everyday use:
>
> • Charge times read clearly: "~23 min" or "~1h 55m".
> • Set your car from a stop and that stop comes back, showing how long you'd charge and what the time is good for.
> • The suggestion favors what you searched for: search Starbucks and it suggests a coffee run there.
> • Filters show how many stops you'll get before you close them.
> • The route card puts distance and drive time first.
> • City searches zoom to the stops found, not the whole search circle.
> • Clearing the search box no longer loses the area you were looking at.

---

## 1.0.6

Numbers are from the 2026-10-19 data: 14,239 US DC fast chargers, 90 chains plus ice cream
shops, and 83% of those chargers have at least one of the chains within a 10-minute walk.

**Keywords** (94 of 100). Words already in the name or subtitle (ev, stops, fast, chargers, near,
good, food) are indexed anyway, so they are left out:
`charging,tesla,supercharger,road trip,electric car,ihop,restaurant,ice cream,nacs,dining,route`

**Promotional text** (170). This can be changed at any time without a new version:
> New look, and a stop card that tells you what your charge is good for: "23 min here, time for
> a coffee run at Starbucks." Long drives now suggest where to break.

**What's New** (about 900 of 4,000):
> A redesign, and a smarter road trip.
>
> • A new look: warm, calm and easier to read in the sun. Green means charging, amber means food.
> • Every big network has its own mark, so you can tell a Tesla Supercharger (red T) from
>   Electrify America, EVgo, ChargePoint and others at a glance.
> • The app opens where you are, with bigger stops that are easier to tap.
> • Set your car and each stop says what the charge is good for: a coffee run, or a sit-down meal.
> • Places say whether they're open, and on a route, whether they'll be open when you get there.
> • Long drives suggest where to take a break, show each stop's mile on the drive, and warn you
>   about the longest stretch without a fast charger.
> • Search an interstate ("I-5 with Starbucks"), a food ("tacos", "pizza"), or ice cream:
>   ice cream shops are now built in, and work offline.
> • Dark and tinted app icons. The widget opens the stop it shows.
> • Lots of smaller fixes.

**Description** (about 1,100 of 4,000):
> Charging takes 30 minutes. Might as well spend it somewhere good.
>
> Charge & Chew finds DC fast chargers within a short walk of the restaurants and stores you'd
> actually stop at: IHOP, In-N-Out, Buc-ee's, Starbucks, Target, ice cream shops and 85 more.
> 14,000+ US chargers, every network, free, no account.
>
> • Search a chain, a food ("tacos"), a city, an interstate ("I-95 with Chick-fil-A"), or a whole
>   drive: type "LA to Las Vegas" and see every stop on the way with food a few minutes' walk from
>   the charger, where to take a break, and the longest gap between fast chargers.
> • Tap a stop for walk times to each place, whether it's open, and one-tap directions.
> • Set your car for plug compatibility and a rough charge time, matched to what's nearby: long
>   enough for coffee, or for a meal.
> • Tesla, Electrify America, EVgo, ChargePoint, IONNA, Rivian and more, each with its own mark.
> • Works offline: the charger database is on your phone. Only the map needs a signal.
> • Your location never leaves your device. No ads, no tracking.
>
> Charger data: US DOE / NREL. Places: OpenStreetMap. Not affiliated with Tesla, any charging
> network or any chain.

**Screenshots** (6.9", 1320×2868): `ios/screenshots/1.0.6/`, captions in
`ios/screenshots/README.md`. Upload in order: 1-route, 2-stop, 3-nearby.

**Build:** 35.

---

## Unchanged from 1.0.5

**Privacy policy URL:** https://chargeandchew.com/privacy/
**Support URL:** https://chargeandchew.com/support/

**App Privacy (nutrition label)**:
- Location → *Precise Location* → used for App Functionality → **not linked** to identity, not used for tracking.
- Usage Data → *Product Interaction* (anonymous page counts via GoatCounter) → Analytics → **not linked**, not tracking.
- Nothing else collected. No third-party SDKs.

**Review notes:**
> The app bundles its charger database and works without a network; the map tiles are the only
> remote asset. Location is native (CoreLocation) and optional: deny it and search a city instead.
> Directions open Apple Maps or the Google Maps app. The app asks for a rating at most once, through
> the system prompt, after real use. (1.0.6 sent a step-by-step "how to try what's new" list.)

---

## 1.0.5 (live text, for reference)

**Keywords:** `ev,charger,charging,tesla,supercharger,road trip,electric car,ihop,restaurants,map,route,walk`

The description said "13,000+ US chargers", "85 more chains" and used "tire shop" as the example
search. The What's New covered plug-based route planning, per-plug speeds, Level 2, speed and
readability, and the widget.
