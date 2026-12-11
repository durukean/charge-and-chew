#!/usr/bin/env python3
"""Regression tests for the search-query parser.

The parser is the part users touch first and it has broken twice in ways that sent people to
the wrong state:
  - "tesla supercharger near westwood" -> Augusta, Georgia   (network word leaked into the place)
  - "tesla charger near costco in my area" -> New York       ("area" survived and got geocoded)

Runs the real parser from index.html in headless Chrome. No network calls: geocoding is not
exercised, only what the parser hands it.

    python3 verify_search.py
"""
import json, os, re, shutil, subprocess, sys, tempfile, threading, http.server, socketserver, functools, time

HERE = os.path.dirname(os.path.abspath(__file__))
# overpass-api.de has banned this machine; no test run may reach it (NXDOMAIN).
OVERPASS_BLOCK = "--host-resolver-rules=MAP *overpass* ~NOTFOUND, MAP overpass-api.de ~NOTFOUND"
CHROME = ("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          "/Applications/Chromium.app/Contents/MacOS/Chromium",
          "/usr/bin/google-chrome", "/usr/bin/chromium")

# query -> expected {here, chains, net, place}. None means "don't care".
CASES = [
    ("tesla charger near costco in my area", dict(here=True,  chains=["Costco"], net="tesla", place="")),
    ("chargers near me",                     dict(here=True,  chains=[],         net=None,    place="")),
    ("costco near my location",              dict(here=True,  chains=["Costco"], net=None,    place="")),
    ("chargers around here",                 dict(here=True,  chains=[],         net=None,    place="")),
    ("supercharger nearby",                  dict(here=True,  chains=[],         net="tesla", place="")),
    ("best chargers with food",              dict(here=False, chains=[],         net=None,    place="")),
    ("tesla supercharger near westwood",     dict(here=False, chains=[],         net="tesla", place="westwood")),
    ("superchargers in brooklyn",            dict(here=False, chains=[],         net="tesla", place="brooklyn")),
    ("evgo near target in austin",           dict(here=False, chains=["Target"], net="EVgo",  place="austin")),
    ("chargers near in n out in san diego",  dict(here=False, chains=["In-N-Out"], net=None,  place="san diego")),
    ("costco 92602",                         dict(here=False, chains=["Costco"], net=None,    place="92602")),
    ("starbucks charger seattle wa",         dict(here=False, chains=["Starbucks"], net=None, place="seattle wa")),
    ("charging station near buc-ees texas",  dict(here=False, chains=["Buc-ee's"], net=None,  place="texas")),
    ("cheapest fast charging near walmart",  dict(here=False, chains=["Walmart"], net=None,   place="")),
    ("ihop",                                 dict(here=False, chains=["IHOP"],   net=None,    place="")),
    ("mcdonalds near me",                    dict(here=True,  chains=["McDonald's"], net=None, place="")),
    ("electrify america near walmart in dallas tx",
                                             dict(here=False, chains=["Walmart"], net="Electrify America", place="dallas tx")),
    # Regressions: filler words used to survive into the place text and get geocoded to a
    # real town ("wheres to" -> West Springfield, MA), teleporting the map mid-search.
    ("wheres the nearest supercharger to an in n out",
                                             dict(here=False, chains=["In-N-Out"], net="tesla", place="")),
    ("whats the closest charger to a target",dict(here=False, chains=["Target"],   net=None,    place="")),
    ("i want to find a charger near costco", dict(here=False, chains=["Costco"],   net=None,    place="")),
    ("show me chargers near walmart",        dict(here=False, chains=["Walmart"],  net=None,    place="")),
    # Category queries: "somewhere to eat" is a chain query that names a category. The
    # trigger word must never survive into the place text -- "hungry in denver" geocoding
    # "hungry denver" is exactly the class of bug that sent people to the wrong state.
    ("somewhere to eat near me",             dict(here=True,  chains=[], place="",       anyCat="food")),
    ("food near me",                         dict(here=True,  chains=[], place="",       anyCat="food")),
    ("hungry in denver",                     dict(here=False, chains=[], place="denver", anyCat="food")),
    ("tesla charger with lunch in barstow",  dict(here=False, chains=[], net="tesla", place="barstow", anyCat="food")),
    ("shopping near me",                     dict(here=True,  chains=[], place="",       anyCat="store")),
    # A named chain wins: the category word must not override what they actually asked for.
    ("ihop lunch",                           dict(here=False, chains=["IHOP"], place="", anyCat=None)),
    # No category word means no category filter.
    ("superchargers in brooklyn",            dict(anyCat=None)),
    # Trips typed into the search bar. The route planner is one unlabelled icon in a stack
    # of four, so this is how people will actually reach it.
    ("LA to Las Vegas",                      dict(trip="Los Angeles, CA|Las Vegas")),
    ("denver - salt lake city",              dict(trip="Denver|Salt Lake City")),
    # A hyphenated place name is one place, not two.
    ("winston-salem",                        dict(trip=None)),
    # Run-together names: "lasvegas" is nothing to a geocoder but obvious to a person.
    ("la to lasvegas",                       dict(trip="Los Angeles, CA|Las Vegas, NV")),
    ("sanfrancisco to sacramento",           dict(trip="San Francisco, CA|Sacramento")),
    ("newyork to boston",                    dict(trip="New York, NY|Boston")),
    # A real one-word city is left alone for the geocoder to disambiguate.
    ("portland to seattle",                  dict(trip="Portland|Seattle")),
    # A picked suggestion arrives comma-less ("las vegas nv"); the state code must come back
    # as ", NV" rather than being title-cased into "Nv".
    ("las vegas nv to los angeles ca",        dict(trip="Las Vegas, NV|Los Angeles, CA")),
    # ...but a trailing two-letter word that is not a state is left alone.
    ("denver to el paso tx",                  dict(trip="Denver|El Paso, TX")),
    ("los angeles to las vegas",             dict(trip="Los Angeles|Las Vegas")),
    ("chargers from denver to moab",         dict(trip="Denver|Moab")),
    ("toledo to detroit",                    dict(trip="Toledo|Detroit")),
    ("nyc -> boston",                        dict(trip="New York, NY|Boston")),
    # A chain named alongside a trip must keep BOTH: route the drive, filter to the brand.
    ("ihop from la to vegas",                dict(trip="Los Angeles, CA|Las Vegas, NV",
                                                  chains=["IHOP"])),
    # False positives are the whole risk here: every one of these contains " to " and is a
    # chain or place search, not a drive. Hijacking one would be worse than the feature.
    ("wheres the nearest supercharger to an in n out", dict(trip=None)),
    ("whats the closest charger to a target",dict(trip=None)),
    ("i want to find a charger near costco", dict(trip=None)),
    # These two were "not a trip" when a trip needed both ends typed; since "driving to X"
    # starts from where you are, they are drives too (2026-10-28). They used to look up a
    # town called "Take Denver".
    ("take me to denver",                    dict(trip="|Denver")),
    ("can i get to denver",                  dict(trip="|Denver")),
    ("go to san diego",                      dict(trip=None)),
    ("closest charger to me",                dict(trip=None)),
    ("chargers near me",                     dict(trip=None)),
    ("ihop",                                 dict(trip=None)),
    ("superchargers in brooklyn",            dict(trip=None)),

    # ── A category wanted ALONG a drive. This is the app's whole premise and it was
    # broken: "LA to las vegas near ice cream shop" put the entire tail into the
    # destination and routed to a town called "Las Vegas Ice Cream Shop". A wrong
    # destination that the geocoder happily resolves is worse than no route at all.
    ("LA to las vegas near ice cream shop",
        dict(trip="Los Angeles, CA|Las Vegas", filter="ice cream shop",
             poi="amenity=ice_cream+shop=ice_cream", poiLabel="ice cream shop")),
    # No joining word: the tail is cut where the known place ends.
    ("la to vegas ice cream",
        dict(trip="Los Angeles, CA|Las Vegas, NV", filter="ice cream",
             poi="amenity=ice_cream+shop=ice_cream")),
    ("denver to moab near coffee shop",
        dict(trip="Denver|Moab", filter="coffee shop", poi="amenity=cafe")),
    ("la to vegas with a gas station",
        dict(trip="Los Angeles, CA|Las Vegas, NV", poi="amenity=fuel",
             poiLabel="gas station")),
    # A named chain alongside a trip stays a chain: no live lookup, no category.
    ("la to vegas with starbucks",
        dict(trip="Los Angeles, CA|Las Vegas, NV", chains=["Starbucks"], poi=None)),
    ("ihop from la to vegas",
        dict(trip="Los Angeles, CA|Las Vegas, NV", chains=["IHOP"], filter="", poi=None)),

    # Destinations that must NEVER be cut. Every one of these is a real place whose name
    # has more than one word, or ends in something that looks like a qualifier.
    ("la to salt lake city",      dict(trip="Los Angeles, CA|Salt Lake City", filter="")),
    ("denver to el paso tx",      dict(trip="Denver|El Paso, TX", filter="")),
    ("la to san francisco",       dict(trip="Los Angeles, CA|San Francisco", filter="")),
    ("chicago to st louis",       dict(trip="Chicago|St Louis", filter="")),
    ("la to las vegas",           dict(trip="Los Angeles, CA|Las Vegas", filter="")),
    ("phoenix to new york",       dict(trip="Phoenix|New York", filter="")),
    # A destination we have no chargers in is left whole rather than guessed at.
    ("denver to moab",            dict(trip="Denver|Moab", filter="")),

    # ── Brand names typed split or joined any which way. The user's own phrase,
    # "la to santa barbara chick fila", drew the right route but matched NO chain, because
    # "chick fila" was the one spelling not in the alias table. Adjacent words are now also
    # compared with their spaces removed.
    ("la to santa barbara chick fila",
        dict(trip="Los Angeles, CA|Santa Barbara", chains=["Chick-fil-A"])),
    ("chick fila from la to santa barbara",
        dict(trip="Los Angeles, CA|Santa Barbara", chains=["Chick-fil-A"])),
    ("mc donalds near me",   dict(chains=["McDonald's"], here=True)),
    ("star bucks in austin", dict(chains=["Starbucks"], place="austin")),
    # A chain at the END of a destination is never part of the place -- even an unknown one.
    # "la to sb chick fila" used to route to a town called "Sb Chick Fila".
    ("la to sb chick fila",   dict(trip="Los Angeles, CA|Santa Barbara, CA", chains=["Chick-fil-A"])),
    ("la to ojai chick fila", dict(trip="Los Angeles, CA|Ojai", chains=["Chick-fil-A"])),
    # Zzyzx, CA is real (on I-15) but has no chargers, so it is NOT a known place: this is the
    # case that exercises the trailing-chain rule by itself -- the others are caught earlier.
    ("la to zzyzx chick fila", dict(trip="Los Angeles, CA|Zzyzx", chains=["Chick-fil-A"])),
    ("fort wayne to chicago sonic", dict(trip="Fort Wayne|Chicago", chains=["Sonic"])),
    # Squashing must never invent a chain out of ordinary words or places.
    ("coffee shop",          dict(chains=[])),
    ("la to santa barbara",  dict(trip="Los Angeles, CA|Santa Barbara", chains=[])),

    # ── Found by typing what road-trippers actually type.
    # "dc" is ALSO a noise word ("DC fast charger"), stripped before the city alias was tried,
    # so "dc to nyc" was not a trip at all -- it searched around NYC.
    ("dc to nyc",            dict(trip="Washington, DC|New York, NY")),
    ("nyc to dc",            dict(trip="New York, NY|Washington, DC")),
    ("washington dc to nyc", dict(trip="Washington, DC|New York, NY")),
    ("dc fast chargers in austin", dict(trip=None, place="austin")),   # ...and still noise here
    ("la to san diego in and out", dict(trip="Los Angeles, CA|San Diego", chains=["In-N-Out"])),
    # Words describing the visit must never reach the geocoder as a place name.
    ("where can i charge near costco", dict(chains=["Costco"], place="")),
    ("denny's 24 hours",               dict(chains=["Denny's"], place="")),
    ("starbucks drive thru",           dict(chains=["Starbucks"], place="")),
    ("mcdonalds drive-thru in phoenix", dict(chains=["McDonald's"], place="phoenix")),

    # ── Round two of real typing.
    # One slip of the thumb used to send the misspelling to the geocoder as a place.
    ("starbuks near me",       dict(chains=["Starbucks"], place="", here=True)),
    ("mcdonals in dallas",     dict(chains=["McDonald's"], place="dallas")),
    ("chik fil a",             dict(chains=["Chick-fil-A"], place="")),
    ("chikfila near me",       dict(chains=["Chick-fil-A"], place="", here=True)),
    ("chipolte in austin",     dict(chains=["Chipotle"], place="austin")),
    ("starbuck near me",       dict(chains=["Starbucks"], here=True)),
    ("walmarts near me",       dict(chains=["Walmart"], place="", here=True)),
    ("targets in houston",     dict(chains=["Target"], place="houston")),
    # ...but a real town one letter from a brand is still the town.
    ("culver city",            dict(chains=[], place="culver city")),
    ("casey",                  dict(chains=[], place="casey")),
    # The kind of stop is not a place.
    ("walmart supercenter near me", dict(chains=["Walmart"], place="", here=True)),
    ("costco gas",             dict(chains=["Costco"], place="")),
    ("free chargers in sf",    dict(place="San Francisco, CA", free=True)),
    ("chargers in sf",         dict(place="San Francisco, CA", free=False)),
    # Two-letter nicknames fell under the 3-letter floor and the search became "near me".
    ("starbucks in la",        dict(chains=["Starbucks"], place="Los Angeles, CA")),
    ("chargers in dc",         dict(place="Washington, DC")),
    ("starbucks in washington dc", dict(chains=["Starbucks"], place="Washington, DC")),
    ("tesla dc",               dict(net="tesla", place="")),
    # "or", "me" and "in" are state codes as well as filler words.
    ("portland or to seattle", dict(trip="Portland, OR|Seattle")),
    ("portland me to boston",  dict(trip="Portland, ME|Boston")),
    ("seattle to portland or", dict(trip="Seattle|Portland, OR")),
    ("chargers in portland or", dict(place="portland, OR", trip=None)),
    ("evansville in",          dict(place="evansville, IN")),
    ("find me a charger",      dict(place="")),
    ("new orleans la to houston", dict(trip="New Orleans, LA|Houston")),
    # Another way of saying a drive.
    ("halfway between la and sf", dict(trip="Los Angeles, CA|San Francisco, CA")),
    ("starbucks between dallas and houston", dict(trip="Dallas|Houston", chains=["Starbucks"])),
    # Plugs. "ccs" never names a place, on either side of a trip.
    ("ccs chargers near me",       dict(plug=1, here=True, place="")),
    ("la to vegas ccs",            dict(plug=1, trip="Los Angeles, CA|Las Vegas, NV")),
    ("ccs la to vegas",            dict(plug=1, trip="Los Angeles, CA|Las Vegas, NV")),
    ("la to vegas with ccs chargers", dict(plug=1, trip="Los Angeles, CA|Las Vegas, NV")),
    ("ccs from sf to sacramento",  dict(plug=1, trip="San Francisco, CA|Sacramento")),
    ("chademo in portland or",     dict(plug=4, place="portland, OR")),
    ("nacs near costco",           dict(plug=2, chains=["Costco"], place="")),
    ("ccs starbucks in dallas",    dict(plug=1, chains=["Starbucks"], place="dallas")),
    ("starbucks in dallas",        dict(plug=0)),
    ("ccs",                        dict(plug=1, place="", poi=None)),
    # Level 2 ("regular") chargers switch the optional layer on; the words are never a place.
    ("level 2 chargers near target", dict(l2=True, chains=["Target"], place="")),
    ("j1772 in austin",              dict(l2=True, place="austin")),
    ("la to vegas level 2",          dict(l2=True, trip="Los Angeles, CA|Las Vegas, NV")),
    ("level 2 la to vegas",          dict(l2=True, trip="Los Angeles, CA|Las Vegas, NV")),
    ("destination chargers near me", dict(l2=True, here=True, place="")),
    ("chargers in austin",           dict(l2=False)),
    # ── Round three of real typing.
    # Speed in words is a filter, never part of the place ("350kw denver" was geocoded).
    ("350kw chargers in denver",     dict(kw=350, place="denver")),
    ("150 kw chargers near me",      dict(kw=150, here=True, place="")),
    ("200kw near costco",            dict(kw=150, chains=["Costco"], place="")),
    ("chargers in denver",           dict(kw=0)),
    # One generic word is a kind of place; amenities are never places.
    ("chargers near the beach",      dict(place="")),
    ("chargers with bathrooms",      dict(place="")),
    ("chargers in long beach",       dict(place="long beach")),
    ("starbucks near the airport",   dict(chains=["Starbucks"], place="")),
    # Abbreviations the geocoder and the trip card want spelled out.
    ("ft worth to austin",           dict(trip="Fort Worth|Austin")),
    ("chargers in mt shasta",        dict(place="mount shasta")),
    # A destination with no start: a drive from where you are.
    ("where to charge on the way to tahoe", dict(trip="|South Lake Tahoe, CA")),
    ("sacramento to lake tahoe",     dict(trip="Sacramento|South Lake Tahoe, CA")),
    ("on my way to vegas with in n out",    dict(trip="|Las Vegas, NV", chains=["In-N-Out"])),
    ("driving to san diego",         dict(trip="|San Diego")),
    # Interstates are corridors, never places.
    ("chargers on i-5 with in n out", dict(hwy="I-5", chains=["In-N-Out"], place="")),
    # "in n out burger" kept "burger" as a place to geocode; "in & out" matched nothing (2026-10-24).
    ("in n out",                     dict(chains=["In-N-Out"], place="", trip=None)),
    ("in n out burger",              dict(chains=["In-N-Out"], place="")),
    ("in-n-out burgers",             dict(chains=["In-N-Out"], place="")),
    ("in & out",                     dict(chains=["In-N-Out"], place="")),
    ("in n out burger in fresno",    dict(chains=["In-N-Out"], place="fresno")),
    # Search audit 2026-10-24: plurals were not chains, and short typos went off to be
    # geocoded as towns ("walmat", "costo", "subwy": 61 of 249 common typos).
    ("ihops",                        dict(chains=["IHOP"], place="")),
    ("taco bells near me",           dict(chains=["Taco Bell"], place="", here=True)),
    ("waffle houses",                dict(chains=["Waffle House"], place="")),
    ("del tacos",                    dict(chains=["Del Taco"], place="")),
    ("wawas in philly",              dict(chains=["Wawa"])),
    ("tacos",                        dict(chains=["Taco Bell", "Del Taco", "Chipotle"], place="")),
    ("walmat",                       dict(chains=["Walmart"], place="")),
    ("costo",                        dict(chains=["Costco"], place="")),
    ("subwy",                        dict(chains=["Subway"], place="")),
    ("publx",                        dict(chains=["Publix"], place="")),
    ("h e b",                        dict(chains=["H-E-B"], place="")),
    ("best by",                      dict(chains=["Best Buy"], place="")),
    ("buffalo wild wings",           dict(chains=["Buffalo Wild Wings"], place="")),
    ("dennis",                       dict(chains=[], place="dennis")),
    ("from here to san diego",       dict(trip="|San Diego")),
    ("my location to vegas",         dict(trip="|Las Vegas, NV")),
    ("from home to vegas",           dict(trip="|Las Vegas, NV")),
    ("culver city",                  dict(chains=[], place="culver city")),
    ("wendover",                     dict(chains=[], place="wendover")),
    ("superchargers on i95",         dict(hwy="I-95", net="tesla", place="")),
    # The App Store text uses these two exact phrasings.
    ("i-5 with starbucks",           dict(hwy="I-5", chains=["Starbucks"], place="")),
    ("I-95 with Chick-fil-A",        dict(hwy="I-95", chains=["Chick-fil-A"], place="")),
    ("interstate 10",                dict(hwy="I-10", place="")),
    # Probe 2026-10-28: a destination in other words, regions, "downtown", cuisines.
    ("directions to san diego",      dict(trip="|San Diego")),
    ("route to vegas",               dict(trip="|Las Vegas, NV")),
    ("take me to vegas",             dict(trip="|Las Vegas, NV")),
    ("how to get to vegas",          dict(trip="|Las Vegas, NV")),
    ("get to a charger",             dict(trip=None)),
    ("downtown la",                  dict(place="Los Angeles, CA", trip=None)),
    ("chargers in downtown austin",  dict(place="austin")),
    ("downtown disney",              dict(place="downtown disney")),
    ("bay area",                     dict(place="San Francisco, CA")),
    ("chargers in the bay area",     dict(place="San Francisco, CA")),
    ("socal",                        dict(place="Los Angeles, CA")),
    ("i want coffee",                dict(poi="amenity=cafe", poiLabel="coffee")),
    ("pharmacy open now",            dict(poi="amenity=pharmacy", poiLabel="pharmacy")),
    ("sushi",                        dict(poi="amenity=restaurant;cuisine=sushi+amenity=fast_food;cuisine=sushi")),
    ("bbq in austin",                dict(poi="amenity=restaurant;cuisine=barbecue|bbq+amenity=fast_food;cuisine=barbecue|bbq")),
    ("chargers in ca",               dict(place="california")),
    ("buc-ees in tx",                dict(place="texas", chains=["Buc-ee's"])),
    ("starbucks in wa",              dict(place="washington state", chains=["Starbucks"])),
    ("chargers in me",               dict(place="")),
    ("us 101",                       dict(place="", hwy=None, trip=None, road="US-101")),
    ("pch",                          dict(place="", road="the Pacific Coast Highway")),
    ("highway 1",                    dict(place="", road="Highway 1")),
    ("la to sf via 101",             dict(trip="Los Angeles, CA|San Francisco, CA")),
    ("need a good bbq spot",         dict(poi="amenity=restaurant;cuisine=barbecue|bbq+amenity=fast_food;cuisine=barbecue|bbq", poiLabel="bbq")),
    ("I-75 ccs",                     dict(hwy="I-75", plug=1, place="")),
    ("i want chargers near me",      dict(hwy=None, here=True)),
    ("la to sf on i-5",              dict(trip="Los Angeles, CA|San Francisco, CA")),
    # ── Probe 2026-10-28 (2): chain names with their own descriptor, nicknames, compass towns.
    #    "starbucks reserve" flew to Reserve, NM; "tractor supply co" to Colorado; "mcd" to
    #    Mackinac Island. The descriptor goes with the chain; "starbucks in co" is still Colorado.
    ("starbucks reserve",            dict(chains=["Starbucks"], place="")),
    ("tractor supply co",            dict(chains=["Tractor Supply"], place="")),
    ("loves travel stop",            dict(chains=["Love's"], place="")),
    ("pilot travel center on i-40",  dict(chains=["Pilot"], place="", hwy="I-40")),
    ("chipotle mexican grill in phoenix", dict(chains=["Chipotle"], place="phoenix")),
    ("popeyes louisiana kitchen",    dict(chains=["Popeyes"], place="")),
    ("five guys burgers and fries",  dict(chains=["Five Guys"], place="")),
    ("starbucks in co",              dict(chains=["Starbucks"], place="colorado")),
    ("mcd",                          dict(chains=["McDonald's"], place="")),
    ("qt",                           dict(chains=["QuikTrip"], place="")),
    ("bdubs",                        dict(chains=["Buffalo Wild Wings"], place="")),
    ("jitb",                         dict(chains=["Jack in the Box"], place="")),
    ("seven eleven",                 dict(chains=[], place="seven eleven")),   # not Circle K
    ("e los angeles",                dict(place="east los angeles")),
    ("n las vegas",                  dict(place="north las vegas")),
    ("n out",                        dict(place="n out")),                     # not "north out"
    # A name in front of a kind of place is its name, not a town (kind carries the position).
    ("memorial hospital",            dict(poi="amenity=hospital", poiLabel="memorial hospital")),
    # Nicknames and airport codes; "frisco" is Frisco, Texas, left to the geocoder.
    ("chi town",                     dict(place="Chicago, IL")),
    ("atx",                          dict(place="Austin, TX")),
    ("h town",                       dict(place="Houston, TX")),
    ("mile high city",               dict(place="Denver, CO")),
    ("jfk",                          dict(place="John F. Kennedy International Airport, NY")),
    ("ord",                          dict(place="O'Hare International Airport, IL")),
    ("frisco",                       dict(place="frisco")),
    ("sea",                          dict(place="sea")),            # a word, not SeaTac
    # "low battery" means here; "while" is no place.
    ("low battery",                  dict(here=True, place="")),
    ("somewhere to eat while charging", dict(place="", anyCat="food")),
    # Trips without "to": "la-sf", "sf from la", "vegas and back". A hyphenated town stays one.
    ("la-sf",                        dict(trip="Los Angeles, CA|San Francisco, CA")),
    ("sf from la",                   dict(trip="Los Angeles, CA|San Francisco, CA")),
    ("vegas and back",               dict(trip="|Las Vegas, NV")),
    ("round trip to tahoe and back", dict(trip="|South Lake Tahoe, CA")),
    ("winston-salem",                dict(trip=None, place="winston-salem")),
    ("chargers from la",             dict(trip=None)),
    # ── 2026-11 (a user: "outlet still goes to a different state"). Outlets are a kind of
    #    place; everyday words alone are not towns elsewhere; towns named after them stay towns.
    ("outlet",                       dict(poi="shop=mall;name=outlet+shop=outlet")),
    ("outlets",                      dict(poi="shop=mall;name=outlet+shop=outlet")),
    ("outlet mall",                  dict(poi="shop=mall;name=outlet+shop=outlet")),
    ("outlet stores",                dict(poi="shop=mall;name=outlet+shop=outlet")),
    ("casino",                       dict(poi="amenity=casino")),
    ("school",                       dict(poi="amenity=school")),
    ("brewery",                      dict(poi="craft=brewery")),
    ("plaza",                        dict(place="")),
    ("springs",                      dict(place="")),
    ("village",                      dict(place="")),
    ("palm springs",                 dict(place="palm springs")),
    ("college station",              dict(place="college station")),
    ("falls church",                 dict(place="falls church")),
    ("harbor springs",               dict(place="harbor springs", poi=None)),   # a town, no chargers of its own
    # ── 2026-11-11 (app review BUG-07..10): a town whose name holds a filler word or charger
    #    talk, asked for with charger talk around it or a state after it. "great falls" did
    #    nothing; "college station tx" searched colleges in Texas; "chargers in college
    #    station" universities near you; "great bend" went to Bend, Oregon.
    ("great falls",                  dict(place="great falls")),
    ("chargers in great falls",      dict(place="great falls")),
    ("great falls mt",               dict(place="great falls, MT")),
    ("great falls montana",          dict(place="great falls, MT")),
    ("great falls chargers",         dict(place="great falls")),
    ("great bend",                   dict(place="great bend")),        # no fast charger: the geocoder's
    ("great bend ks",                dict(place="great bend ks")),
    ("great neck",                   dict(place="great neck")),
    ("great barrington",             dict(place="great barrington")),
    ("college station tx",           dict(place="college station, TX")),
    ("chargers in college station",  dict(place="college station")),
    ("chargers near college station texas", dict(place="college station, TX")),
    ("college station chargers",     dict(place="college station")),
    ("culver city la",               dict(place="culver city")),       # LA here is Los Angeles
    ("new orleans la",               dict(place="new orleans, LA")),   # ...and here Louisiana
    # ...and the words alone are still nothing, and still filler around other places.
    ("great",                        dict(place="")),
    ("falls",                        dict(place="")),
    ("station",                      dict(place="")),
    ("charging station",             dict(place="")),
    ("great chargers in denver",     dict(place="denver")),
    ("great food",                   dict(place="", anyCat="food")),
    ("best chargers in great falls", dict(place="great falls")),
    ("supercharger westwood",        dict(net="tesla", place="westwood")),
    # A station is a landmark, asked for by its whole name, in the town named after it:
    # "union station" went to Union County, Illinois and "penn station la" to New Orleans.
    ("union station",                dict(place="union", station="union station|")),
    ("chargers at union station",    dict(station="union station|")),
    ("penn station la",              dict(station="penn station|Los Angeles, CA")),
    ("union station denver",         dict(station="union station|denver")),
    ("union station in kansas city", dict(station="union station|kansas city")),
    ("grand central station",        dict(station="grand central station|")),
    ("starbucks near union station", dict(chains=["Starbucks"], station="union station|")),
    ("gas station",                  dict(station=None)),
    ("charging station",             dict(station=None)),
    ("police station",               dict(station=None)),

    # ── Ice cream is a precomputed category (2026-10-18): every way of asking for it, and the
    #    common misspellings, must resolve to it -- "icea cream" used to say "Couldn't find".
    ("ice cream",            dict(chains=["Ice cream shop"])),
    ("icea cream",           dict(chains=["Ice cream shop"])),
    ("icecream",             dict(chains=["Ice cream shop"])),
    ("icecream shop",        dict(chains=["Ice cream shop"])),
    ("ice cream shops",      dict(chains=["Ice cream shop"])),
    ("gelato",               dict(chains=["Ice cream shop"])),
    ("ice cream near me",    dict(chains=["Ice cream shop"], here=True)),
    ("ice cream in phoenix", dict(chains=["Ice cream shop"], place="phoenix")),
    # Food words mean a set of chains (2026-10-19): "tacos" listed McDonald's and Wendy's.
    ("tacos",                dict(chains=["Taco Bell", "Del Taco", "Chipotle"])),
    ("pizza in denver",      dict(chains=["Domino's", "Pizza Hut", "Little Caesars"], place="denver")),
    # The About panel suggests these two.
    ("tacos in denver",      dict(chains=["Taco Bell", "Del Taco", "Chipotle"], place="denver")),
    ("bakery",               dict(poi="shop=bakery")),
    ("fried chicken near me", dict(here=True)),
    ("donuts",               dict(chains=["Dunkin'", "Krispy Kreme"])),
    ("taco bell",            dict(chains=["Taco Bell"])),
    # ── "ice cream" as a plain search, with no trip.
    ("ice cream",            dict(poi="amenity=ice_cream+shop=ice_cream", trip=None)),
    ("ice cream shop",       dict(poi="amenity=ice_cream+shop=ice_cream", poiLabel="ice cream shop")),
    ("ice cream near me",    dict(poi="amenity=ice_cream+shop=ice_cream", poiLabel="ice cream", here=True)),
    ("frozen yogurt",        dict(poi="amenity=ice_cream+shop=ice_cream")),
    # The two-word phrase must beat the single word: matching "ice" alone left "cream" as a
    # NAME filter, so every result had to be called "cream" and Baskin-Robbins was dropped.
    ("ice cream shop",       dict(poi="amenity=ice_cream+shop=ice_cream")),
    # Categories that already worked must keep working, labels included.
    ("tire shop",            dict(poi="shop=tyres", poiLabel="tire shop")),
    ("bank near me",         dict(poi="amenity=bank", poiLabel="bank", here=True)),
    ("pharmacy",             dict(poi="amenity=pharmacy", poiLabel="pharmacy")),
    ("gym",                  dict(poi="leisure=fitness_centre")),
    # A chain we precompute must not be hijacked into a live category lookup.
    ("ihop",                 dict(chains=["IHOP"])),
    ("starbucks",            dict(chains=["Starbucks"])),
    # ── Batch B: a drive typed with its day and time (the week before Thanksgiving). The holiday
    #    and trip words are not places, and the day and time are the leaving day and time
    #    (when = "<day>@<minutes>"). "thanksgiving drive la to sf" found nothing at all.
    ("thanksgiving drive la to sf",       dict(trip="Los Angeles, CA|San Francisco, CA", when="tg@")),
    ("la to sf for thanksgiving",         dict(trip="Los Angeles, CA|San Francisco, CA", when="tg@", filter="")),
    ("LA to Vegas wednesday 7am",         dict(trip="Los Angeles, CA|Las Vegas, NV", when="wd3@420", filter="")),
    ("wednesday 7am la to vegas",         dict(trip="Los Angeles, CA|Las Vegas, NV", when="wd3@420")),
    ("road trip la to sf",                dict(trip="Los Angeles, CA|San Francisco, CA", when=None)),
    ("holiday road trip denver to moab",  dict(trip="Denver|Moab", when=None)),
    ("la to sf tomorrow at 6:30 am",      dict(trip="Los Angeles, CA|San Francisco, CA", when="tomorrow@390")),
    ("la to vegas leaving 7",             dict(trip="Los Angeles, CA|Las Vegas, NV", when="@420")),
    ("la to vegas leaving at 3",          dict(trip="Los Angeles, CA|Las Vegas, NV", when="@900")),   # 3 pm, not 3 am
    ("la to vegas on friday",             dict(trip="Los Angeles, CA|Las Vegas, NV", when="wd5@")),
    ("la to sf the day before thanksgiving", dict(trip="Los Angeles, CA|San Francisco, CA", when="tg-1@")),
    ("sf to la sunday after thanksgiving", dict(trip="San Francisco, CA|Los Angeles, CA", when="tg+3@")),
    ("la to vegas tomorrow morning with in n out", dict(trip="Los Angeles, CA|Las Vegas, NV", when="tomorrow@480", chains=["In-N-Out"])),
    ("on my way to vegas tomorrow",       dict(trip="|Las Vegas, NV", when="tomorrow@")),
    # ...and names that only look like it stay places.
    ("seattle to friday harbor",          dict(trip="Seattle|Friday Harbor", when=None)),
    ("la to vegas",                       dict(when=None)),
    ("thanksgiving",                      dict(trip=None)),
    # ── Batch D (2026-12-10). Short forms: "la to lv" drove to Leavenworth County, Kansas and
    #    "la to sd" to South Dakota; "lv"/"kc" alone dead-ended; ZIP to ZIP was no drive (C03/C13).
    ("la to lv",                          dict(trip="Los Angeles, CA|Las Vegas, NV")),
    ("phx to lv",                         dict(trip="Phoenix, AZ|Las Vegas, NV")),
    ("la to sd",                          dict(trip="Los Angeles, CA|San Diego, CA")),
    ("sd to la",                          dict(trip="San Diego, CA|Los Angeles, CA")),
    ("la to sd ice cream",                dict(trip="Los Angeles, CA|San Diego, CA", filter="ice cream")),
    ("lv",                                dict(place="Las Vegas, NV", trip=None)),
    ("kc",                                dict(place="Kansas City, MO")),
    ("starbucks in kc",                   dict(place="Kansas City, MO", chains=["Starbucks"])),
    ("abq",                               dict(place="Albuquerque, NM")),
    ("jax",                               dict(place="Jacksonville, FL")),
    # ...but "sd" outside a drive is still the state (the state view).
    ("sd",                                dict(place="south dakota", trip=None)),
    ("chargers in sd",                    dict(place="south dakota")),
    ("90210 to 89109",                    dict(trip="90210|89109")),
    ("la to 89109",                       dict(trip="Los Angeles, CA|89109")),
    ("costco 92602",                      dict(trip=None, place="92602")),
    # A filter in front of a drive is a filter, not its start ("Couldn't find Tesla Only,
    # Louisiana", C04). The probe reads net/kw/plug from the trip's filter as the app does.
    ("tesla only la to vegas",            dict(trip="Los Angeles, CA|Las Vegas, NV", filter="tesla", net="tesla")),
    ("150kw la to vegas",                 dict(trip="Los Angeles, CA|Las Vegas, NV", kw=150)),
    ("ccs la to vegas",                   dict(trip="Los Angeles, CA|Las Vegas, NV", plug=1)),
    ("free la to vegas tomorrow",         dict(trip="Los Angeles, CA|Las Vegas, NV", free=True, when="tomorrow@")),
    ("evgo only from la to vegas",        dict(trip="Los Angeles, CA|Las Vegas, NV", filter="evgo")),
    ("tesla la to vegas with starbucks",  dict(trip="Los Angeles, CA|Las Vegas, NV", chains=["Starbucks"])),
    # ...and a town whose name starts like one stays whole.
    ("fast chargers from la to vegas",    dict(trip="Los Angeles, CA|Las Vegas, NV", filter="")),
    # Dates and holidays in a drive are its leaving day; they were dropped without a word (C05).
    ("la to vegas on dec 24",             dict(trip="Los Angeles, CA|Las Vegas, NV", when="md12-24@", filter="")),
    ("la to vegas 12/24",                 dict(trip="Los Angeles, CA|Las Vegas, NV", when="md12-24@")),
    ("la to vegas 12/24/2026 at 7am",     dict(trip="Los Angeles, CA|Las Vegas, NV", when="md12-24@420")),
    ("la to vegas december 24th",         dict(trip="Los Angeles, CA|Las Vegas, NV", when="md12-24@")),
    ("la to vegas the 2nd of january",    dict(trip="Los Angeles, CA|Las Vegas, NV", when="md01-02@")),
    ("la to vegas for christmas",         dict(trip="Los Angeles, CA|Las Vegas, NV", when="md12-25@", filter="")),
    ("christmas eve la to sf",            dict(trip="Los Angeles, CA|San Francisco, CA", when="md12-24@")),
    ("christmas drive la to sf",          dict(trip="Los Angeles, CA|San Francisco, CA", when="md12-25@")),
    ("new years eve la to vegas",         dict(trip="Los Angeles, CA|Las Vegas, NV", when="md12-31@")),
    ("la to sf for new years",            dict(trip="Los Angeles, CA|San Francisco, CA", when="md01-01@")),
    ("la to vegas 4th of july",           dict(trip="Los Angeles, CA|Las Vegas, NV", when="md07-04@")),
    ("memorial day la to vegas",          dict(trip="Los Angeles, CA|Las Vegas, NV", when="mem@")),
    ("labor day weekend la to sf",        dict(trip="Los Angeles, CA|San Francisco, CA", when="lab@")),
    ("la to vegas for the holidays",      dict(trip="Los Angeles, CA|Las Vegas, NV", when=None)),
    # ...and places named like one stay places.
    ("orlando to christmas fl",           dict(trip="Orlando|Christmas, FL", when=None)),
    ("la to vegas 13/40",                 dict(when=None)),
    # A chain half typed is the chain, not a town: "taco bel" looked up "bel" in Ohio (C08).
    ("taco bel",                          dict(chains=["Taco Bell"], place="")),
    ("chick fil",                         dict(place="")),
    ("taco bell bellflower",              dict(chains=["Taco Bell"], place="bellflower")),
    ("taco bell in bel air",              dict(chains=["Taco Bell"], place="bel air")),
    ("starbucks in star",                 dict(chains=["Starbucks"], place="star")),
]


class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def main():
    binpath = next((c for c in CHROME if os.path.exists(c)), None)
    if not binpath:
        print("SKIP: Chrome not found")
        return 0

    handler = functools.partial(_Quiet, directory=HERE)
    socketserver.TCPServer.allow_reuse_address = True
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    time.sleep(0.4)

    # A tiny page that loads the app's script context and prints parse results into the DOM.
    probe = os.path.join(HERE, "__search_probe.html")
    cases_json = json.dumps([c[0] for c in CASES])
    open(probe, "w").write(f"""<!doctype html><meta charset=utf-8>
<div id=out>pending</div>
<script>
window.__ready = function () {{
  var P = window.__parseQuery, qs = {cases_json}, r = [];
  for (var i = 0; i < qs.length; i++) {{
    var p = P(qs[i]);
    var tp = window.__parseTrip(qs[i]);
    /* The app hands parseQuery only the trip's trailing filter when there is one, so the
       probe has to do the same or it tests a code path nobody runs. */
    var pq = (tp && tp.filter) ? P(tp.filter) : p;
    var poi = window.__detectPoiIntent((tp && tp.filter) ? tp.filter : qs[i]);
    r.push({{q: qs[i], here: !!p.here, chains: pq.chains, net: p.net, place: p.place, free: !!(pq.free || p.free), plug: pq.plug || p.plug || 0, l2: !!(pq.l2 || p.l2), kw: pq.kw || p.kw || 0, hwy: p.hwy || null, road: p.road || null,
              anyCat: pq.anyCat == null ? null : pq.anyCat,
              trip: tp ? tp.from + '|' + tp.to : null,
              filter: tp ? tp.filter : null,
              when: tp && tp.when ? (tp.when.day || '') + '@' + (tp.when.min == null ? '' : tp.when.min) : null,
              poi: poi ? poi.tags.join('+') : null,
              poiLabel: poi ? poi.label : null,
              station: (function (s) {{ return s ? s.name + '|' + s.town : null; }})(window.__stationAsked(qs[i], p.place))}});
  }}
  document.getElementById('out').textContent = JSON.stringify(r);
}};
</script>
<!-- Poll for the parser instead of sleeping a fixed 6 s after onload. Chrome dumps the DOM when
     a VIRTUAL-time budget runs out; when loading was slow, onload arrived late, onload + 6 s
     overshot the budget, and the dump caught "pending" -- measured failing 2 runs in 6 on
     unchanged code. This suite gates the monthly data refresh, so a flake here silently
     skipped a month's data. Now it runs the moment the parser exists. -->
<iframe src="/?nosw=1" style="width:900px;height:700px" onload="(function (f) {{
  var n = 0, t = setInterval(function () {{
    var w = f.contentWindow; n++;
    if (w && typeof w.__parseQuery === 'function' && typeof w.__parseTrip === 'function'
          && typeof w.__detectPoiIntent === 'function' && typeof w.__stationAsked === 'function') {{
      clearInterval(t);
      try {{ window.__parseQuery = w.__parseQuery; window.__parseTrip = w.__parseTrip;
             window.__detectPoiIntent = w.__detectPoiIntent; window.__stationAsked = w.__stationAsked;
             window.__ready(); }}
      catch (e) {{ document.getElementById('out').textContent = 'ERR ' + e.message; }}
    }} else if (n > 240) {{
      clearInterval(t);
      document.getElementById('out').textContent = 'ERR the app never exported its parser';
    }}
  }}, 250);
}})(this)"></iframe>""")

    def run_probe():
        prof = tempfile.mkdtemp()
        try:
            domfile = os.path.join(prof, "dom.html")
            cmd = [binpath, "--headless=new", "--disable-gpu", "--no-sandbox",
                   f"--user-data-dir={prof}", "--virtual-time-budget=90000",
                   "--disable-features=ServiceWorker", OVERPASS_BLOCK, "--dump-dom",
                   f"http://127.0.0.1:{port}/__search_probe.html"]
            with open(domfile, "w") as fh:
                proc = subprocess.Popen(cmd, stdout=fh, stderr=subprocess.DEVNULL)
                # Generous: measured 45-101 s under load, and a slow CI runner must not turn a
                # correct parser into a failed data refresh. It exits as soon as the dump lands.
                deadline = time.time() + 240
                while time.time() < deadline:
                    if proc.poll() is not None:
                        break
                    if os.path.getsize(domfile) > 400:
                        time.sleep(2)
                        proc.terminate()
                        break
                    time.sleep(0.5)
                else:
                    proc.kill()
            return open(domfile, encoding="utf-8", errors="replace").read()
        finally:
            shutil.rmtree(prof, ignore_errors=True)

    # An EMPTY probe (Chrome dumped before the app had exported its parser) is an
    # environment hiccup, not a parser bug: it happened once in ~20 runs on a busy machine
    # with the code unchanged, and because this suite gates the monthly data refresh a
    # flake costs a month of data. Retry that case only; a probe that produced results, or
    # an explicit ERR, is final.
    try:
        for attempt in range(3):
            dom = run_probe()
            m = re.search(r'<div id="out">(.*?)</div>', dom, re.S)
            if m and m.group(1).strip() not in ("pending", ""):
                break
            print(f"  (probe empty on attempt {attempt + 1}; retrying)")
    finally:
        httpd.shutdown()
        try:
            os.remove(probe)
        except OSError:
            pass

    if not m or m.group(1).strip() in ("pending", ""):
        print("FAIL: parser probe produced no result in 3 attempts (is __parseQuery still exported?)")
        return 1
    if m.group(1).startswith("ERR"):
        print("FAIL:", m.group(1)[:200])
        return 1
    try:
        got = json.loads(m.group(1))
    except Exception as e:
        print("FAIL: could not read probe output:", e)
        return 1

    bad = []
    for (q, want), g in zip(CASES, got):
        for key, exp in want.items():
            actual = g.get(key)
            if key == "chains":
                actual = list(actual or [])
            if actual != exp:
                bad.append(f"{q!r}: {key} = {actual!r}, expected {exp!r}")
    for (q, _), g in zip(CASES, got):
        print(f"  {'ok  ' if all(g.get(k) == v or (k=='chains' and list(g.get(k) or [])==v) for k, v in dict(CASES[[c[0] for c in CASES].index(q)][1]).items()) else 'FAIL'}  {q}")
    if bad:
        print("\nFAILED:")
        for b in bad:
            print("  ✗", b)
        return 1
    print(f"\nsearch parser: {len(CASES)}/{len(CASES)} cases pass")
    return 0


if __name__ == "__main__":
    sys.exit(main())
