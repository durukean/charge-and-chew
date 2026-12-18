#!/usr/bin/env python3
"""Fill data/amenities.json from an OpenStreetMap extract instead of Overpass.

    python3 data/amenities_from_pbf.py us-latest.osm.pbf [--out data/amenities.json]
    python3 data/amenities_from_pbf.py --fill-missing [--downloads DIR] [--out data/amenities.json]

The full fill: every cell within a kilometre of a charger, all kinds at once, from a Geofabrik
.osm.pbf (the US extract is ~12 GB; a state extract for testing).

--fill-missing is the weekly refresh's fallback when Overpass will not answer (it 502'd every
request from the GitHub runner for four weeks running, 2026-11-16 .. 12-07, and the refresh froze):
only the cells new chargers need that the cache does not cover yet, from the Geofabrik extracts
of just the states those chargers are in (their AFDC "st"), one state downloaded at a time and
deleted once filtered, so a run needs the disk of one state (California, the largest, ~1.3 GB).
It merges into the existing cache: kinds only grow, cells only get added, nothing is replaced.
A cell across a state line gets only the charger's own state's objects (Geofabrik's state
polygons run a little past the line, so this is rare and only ever leaves something out).

Needs osmium-tool on PATH. Two passes: `osmium tags-filter` keeps only the objects the Overpass
selectors in fetch_amenities.KINDS would match (plus the nodes their geometry needs), then
`osmium export` writes them as GeoJSON text sequences, read here a line at a time. The same
rules as the Overpass queries: access=private/no left out of toilets and playgrounds; motorways,
and trunk roads only where oneway=yes; neither on a bridge or in a tunnel. Positions as Overpass
gives them: a node's own, the centre of a way's or relation's bounding box ("center"), or the
bounding box itself ("bb"). Then the same clip, simplification and de-duplication as a fetch.
"""
import argparse, hashlib, json, os, shutil, subprocess, sys, tempfile, time, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fetch_amenities as F

PRIVATE = {"private", "no"}
BRIDGE = {"yes", "viaduct", "cantilever", "covered"}
TUNNEL = {"yes", "building_passage", "culvert"}
FILTERS = ["nwr/amenity=toilets", "nwr/leisure=playground", "nwr/shop=mall", "nwr/highway=rest_area,services",
           "w/highway=motorway,trunk"]
GEOFABRIK = "https://download.geofabrik.de/north-america/us/%s-latest.osm.pbf"
# AFDC state code -> Geofabrik's region name under north-america/us/
STATES = {"AL": "alabama", "AK": "alaska", "AZ": "arizona", "AR": "arkansas", "CA": "california",
          "CO": "colorado", "CT": "connecticut", "DE": "delaware", "DC": "district-of-columbia",
          "FL": "florida", "GA": "georgia", "HI": "hawaii", "ID": "idaho", "IL": "illinois",
          "IN": "indiana", "IA": "iowa", "KS": "kansas", "KY": "kentucky", "LA": "louisiana",
          "ME": "maine", "MD": "maryland", "MA": "massachusetts", "MI": "michigan", "MN": "minnesota",
          "MS": "mississippi", "MO": "missouri", "MT": "montana", "NE": "nebraska", "NV": "nevada",
          "NH": "new-hampshire", "NJ": "new-jersey", "NM": "new-mexico", "NY": "new-york",
          "NC": "north-carolina", "ND": "north-dakota", "OH": "ohio", "OK": "oklahoma", "OR": "oregon",
          "PA": "pennsylvania", "RI": "rhode-island", "SC": "south-carolina", "SD": "south-dakota",
          "TN": "tennessee", "TX": "texas", "UT": "utah", "VT": "vermont", "VA": "virginia",
          "WA": "washington", "WV": "west-virginia", "WI": "wisconsin", "WY": "wyoming",
          "PR": "puerto-rico", "VI": "us-virgin-islands"}


def kinds_of(t):
    """The fetch_amenities kinds an object with these tags belongs to (the Overpass selectors)."""
    out = []
    if t.get("amenity") == "toilets" and t.get("access") not in PRIVATE:
        out.append("toilets")
    if t.get("leisure") == "playground" and t.get("access") not in PRIVATE:
        out.append("playground")
    if t.get("shop") == "mall":
        out.append("mall")
    if t.get("highway") in ("rest_area", "services"):
        out.append("rest")
    return out


def is_hwy(t, osm_type):
    if osm_type != "w" or t.get("bridge") in BRIDGE or t.get("tunnel") in TUNNEL:
        return False
    return t.get("highway") == "motorway" or (t.get("highway") == "trunk" and t.get("oneway") == "yes")


def coords(geom):
    """Every position in a GeoJSON geometry."""
    t, c = geom["type"], geom["coordinates"]
    if t == "Point":
        return [c]
    if t in ("LineString", "MultiPoint"):
        return c
    if t in ("Polygon", "MultiLineString"):
        return [p for ring in c for p in ring]
    if t == "MultiPolygon":
        return [p for poly in c for ring in poly for p in ring]
    return []


def filter_pbf(pbf, out):
    """The objects the Overpass selectors could match, and the nodes their geometry needs."""
    subprocess.run(["osmium", "tags-filter", "--overwrite", "-o", out, pbf] + FILTERS, check=True)


def extract(filt, cells, tmp):
    """{kind: [item, ...]} from a filtered extract, clipped to `cells`; and the features read."""
    p = subprocess.Popen(["osmium", "export", "-f", "geojsonseq", "-x", "print_record_separator=false",
                          "-a", "type,id", "-i", "sparse_file_array," + os.path.join(tmp, "nodes.idx"),
                          "--geometry-types", "point,linestring,polygon", filt],
                         stdout=subprocess.PIPE, text=True, bufsize=1 << 20)
    items = {k: [] for k in F.KINDS}
    seen = set()
    n = 0
    for line in p.stdout:
        line = line.strip()
        if not line:
            continue
        f = json.loads(line)
        t = f.get("properties") or {}
        ot, oid = t.get("@type", "")[:1], t.get("@id")
        g = f.get("geometry")
        if not g:
            continue
        n += 1
        ks = kinds_of(t)
        if ks and (ot, oid, "p") not in seen:
            seen.add((ot, oid, "p"))
            pts = coords(g)
            if pts:
                lo0, lo1 = min(q[0] for q in pts), max(q[0] for q in pts)
                la0, la1 = min(q[1] for q in pts), max(q[1] for q in pts)
                for k in ks:
                    if F.KINDS[k][1] == "center":
                        it = [F.r5((la0 + la1) / 2), F.r5((lo0 + lo1) / 2)]
                    else:
                        it = [F.r5(la0), F.r5(lo0), F.r5(la1), F.r5(lo1)]
                    items[k].extend(F.clip(k, [it], cells))
        if is_hwy(t, ot) and g["type"] == "LineString" and (ot, oid, "h") not in seen:
            seen.add((ot, oid, "h"))
            line_ = [[F.r5(q[1]), F.r5(q[0])] for q in g["coordinates"]]
            if len(line_) >= 2:
                items["hwy"].extend(F.clip("hwy", [line_], cells))
    if p.wait() != 0:
        raise SystemExit("osmium export failed")
    return items, n


def run(pbf, chargers, out_path, keep_tmp=False, tmp_dir=None):
    need = F.needed_cells(chargers)
    tmp = tempfile.mkdtemp(prefix="amen-", dir=tmp_dir)
    try:
        filt = os.path.join(tmp, "filtered.osm.pbf")
        print("osmium tags-filter ...", flush=True)
        filter_pbf(pbf, filt)
        print("osmium export ...", flush=True)
        items, n = extract(filt, need, tmp)
        cache = {"v": F.VERSION, "cell": F.CELL, "source": os.path.basename(pbf)}
        for k in F.KINDS:
            cache[k] = F.dedupe(k, items[k])
        cache["cells"] = sorted(F.ckey(c) for c in need)
        F.save(cache, out_path)
        print("%d features read; %s; %d cells -> %s (%d bytes)" % (
            n, ", ".join("%s %d" % (k, len(cache[k])) for k in F.KINDS), len(need), out_path, os.path.getsize(out_path)))
        return cache
    finally:
        if not keep_tmp:
            shutil.rmtree(tmp, ignore_errors=True)


def missing(chargers, cache):
    """The cells chargers need that the cache does not cover: {state code: cells}. A cell two
    chargers in different states need is listed under both (either state's extract fills it)."""
    have = F.cells_of(cache)
    by_state = {}
    for s in chargers:
        cs = F.needed_cells([s]) - have
        if cs:
            by_state.setdefault((s.get("st") or "").upper(), set()).update(cs)
    return by_state


def _get(url, timeout=60):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": F.UA}), timeout=timeout)


def _md5(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 22), b""):
            h.update(b)
    return h.hexdigest()


class OutOfTime(Exception):
    """--budget is spent."""


def copy_until(r, f, deadline, chunk=1 << 22):
    while True:
        if deadline and time.time() > deadline:
            raise OutOfTime()
        b = r.read(chunk)
        if not b:
            return
        f.write(b)


def download(slug, dest, tries=3, deadline=None):
    """One Geofabrik state extract, checked against its published .md5. A file already there
    with the right checksum is used as it is (a local re-run downloads nothing)."""
    url = GEOFABRIK % slug
    path = os.path.join(dest, slug + "-latest.osm.pbf")
    for attempt in range(1, tries + 1):
        try:
            want = _get(url + ".md5").read().decode().split()[0].lower()
            if os.path.exists(path) and _md5(path) == want:
                print("  %s: already downloaded (%d MB)" % (slug, os.path.getsize(path) >> 20), flush=True)
                return path
            t0 = time.time()
            with _get(url, timeout=120) as r, open(path + ".part", "wb") as f:
                copy_until(r, f, deadline)
            if _md5(path + ".part") != want:
                raise OSError("checksum mismatch")
            os.replace(path + ".part", path)
            print("  %s: %d MB in %ds" % (slug, os.path.getsize(path) >> 20, time.time() - t0), flush=True)
            return path
        except OutOfTime:
            os.remove(path + ".part")
            raise
        except OSError as e:     # URLError and HTTPError are OSErrors
            print("  %s: download attempt %d failed (%s)" % (slug, attempt, e), flush=True)
            try:
                os.remove(path + ".part")
            except OSError:
                pass
            if attempt < tries:
                time.sleep(20 * attempt)
    return None


def fill_missing(chargers, cache_path, dl_dir=None, tmp_dir=None, keep_downloads=False, only=None, budget=None):
    """Fill the cells new chargers need from their states' Geofabrik extracts and merge them into
    the cache at cache_path. Returns True when every missing cell was filled."""
    cache = F.load(cache_path)
    if "partial" in cache or not all(k in cache for k in F.KINDS) or not cache.get("cells"):
        raise SystemExit("%s is not a complete cache; --fill-missing only adds cells to one" % cache_path)
    by_state = missing(chargers, cache)
    if only:
        by_state = {st: cs for st, cs in by_state.items() if st in only}
    todo = set().union(*by_state.values()) if by_state else set()
    if not todo:
        print("amenities: every charger's cells are covered; nothing to fill")
        return True
    unknown = sorted(st for st in by_state if st not in STATES)
    if unknown:
        print("::warning::amenities: no Geofabrik extract for state %s (%d cells left out)" % (
            ", ".join(repr(u) for u in unknown), len(set().union(*(by_state[u] for u in unknown)))), flush=True)
    # Most cells first: with a budget the run stops part way, and a state left over gains cells
    # until it leads. Monday 2026-12-14 needed 19 states, ~7 GB at ~1 MB/s, and hit the job's
    # three-hour limit with nothing saved.
    states = sorted((st for st in by_state if st in STATES), key=lambda st: (-len(by_state[st]), st))
    deadline = time.time() + budget if budget else None
    print("amenities: %d missing cells in %d states (%s); filling from Geofabrik extracts" % (
        len(todo), len(states), " ".join(states)), flush=True)
    if not shutil.which("osmium"):
        raise SystemExit("osmium-tool is not installed (brew install osmium-tool / apt-get install osmium-tool)")
    tmp = tempfile.mkdtemp(prefix="amen-fill-", dir=tmp_dir)
    dl = dl_dir or tmp
    os.makedirs(dl, exist_ok=True)
    try:
        filtered, done = [], set()
        for st in states:
            slug = STATES[st]
            try:
                if deadline and time.time() > deadline:
                    raise OutOfTime()
                pbf = download(slug, dl, deadline=deadline)
            except OutOfTime:
                print("::warning::amenities: the %d s budget is spent; %s left for the next run" % (
                    budget, " ".join(states[states.index(st):])), flush=True)
                break
            if not pbf:
                print("::warning::amenities: could not download the %s extract; its %d cells stay unfilled" % (
                    slug, len(by_state[st])), flush=True)
                continue
            out = os.path.join(tmp, slug + ".filtered.osm.pbf")
            try:
                filter_pbf(pbf, out)
            except subprocess.CalledProcessError as e:
                print("::warning::amenities: osmium could not read the %s extract (%s)" % (slug, e), flush=True)
                continue
            finally:
                if not keep_downloads:
                    os.remove(pbf)
            filtered.append(out)
            done.add(st)
        cells = set().union(*(by_state[st] for st in done)) if done else set()
        if not cells:
            print("::warning::amenities: no extract could be read; the cache is unchanged", flush=True)
            return False
        merged = filtered[0]
        if len(filtered) > 1:
            merged = os.path.join(tmp, "merged.osm.pbf")
            subprocess.run(["osmium", "merge", "--overwrite", "-o", merged] + filtered, check=True)
        items, n = extract(merged, cells, tmp)
        before = {k: len(cache[k]) for k in F.KINDS}
        cells_before = set(cache["cells"])
        for k in F.KINDS:
            cache[k] = F.dedupe(k, cache[k] + F.dedupe(k, items[k]))
        cache["cells"] = sorted(cells_before | {F.ckey(c) for c in cells})
        # Only ever grows: a merge that would lose anything is a bug, not a refresh.
        assert all(len(cache[k]) >= before[k] for k in F.KINDS) and cells_before <= set(cache["cells"])
        cache["source"] = (cache.get("source") or "").split(" + ")[0] + " + Geofabrik state extracts %s" % time.strftime("%Y-%m-%d")
        F.save(cache, cache_path)
        print("amenities: %d features read; %d cells added (%s); added %s -> %s (%d bytes)" % (
            n, len(cells), " ".join(sorted(done)), ", ".join("%s %d" % (k, len(cache[k]) - before[k]) for k in F.KINDS),
            cache_path, os.path.getsize(cache_path)), flush=True)
        left = todo - cells
        if left:
            print("::warning::amenities: %d cells still missing" % len(left), flush=True)
        return not left
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("pbf", nargs="?", help="an extract to build the whole cache from")
    ap.add_argument("--out", default=F.CACHE, help="the cache to write (with --fill-missing: to add to)")
    ap.add_argument("--chargers", default=os.path.join(F.HERE, "chargers.json"))
    ap.add_argument("--tmp", help="where the filtered extract goes (default: the system temp dir)")
    ap.add_argument("--fill-missing", action="store_true",
                    help="add only the cells chargers need and the cache lacks, from their states' Geofabrik extracts")
    ap.add_argument("--downloads", help="--fill-missing: where the state extracts go (default: --tmp)")
    ap.add_argument("--keep-downloads", action="store_true", help="--fill-missing: keep the state extracts")
    ap.add_argument("--states", help="--fill-missing: only these state codes, comma-separated (testing)")
    ap.add_argument("--budget", type=int, metavar="S",
                    help="--fill-missing: stop downloading after S seconds and keep what is done")
    ap.add_argument("--dry-run", action="store_true",
                    help="--fill-missing: only say what is missing; exit 1 if anything is (downloads nothing)")
    a = ap.parse_args()
    chargers = json.load(open(a.chargers))
    if a.fill_missing and a.dry_run:
        by_state = missing(chargers, F.load(a.out))
        cs = set().union(*by_state.values()) if by_state else set()
        print("amenities: %d cells missing%s" % (len(cs), (" in " + " ".join(
            "%s %d" % (st or "?", len(by_state[st])) for st in sorted(by_state))) if cs else ""))
        sys.exit(1 if cs else 0)
    if a.fill_missing:
        only = set(a.states.upper().split(",")) if a.states else None
        sys.exit(0 if fill_missing(chargers, a.out, a.downloads, a.tmp, a.keep_downloads, only, a.budget) else 1)
    if not a.pbf:
        ap.error("give an extract, or --fill-missing")
    if not shutil.which("osmium"):
        raise SystemExit("osmium-tool is not installed (brew install osmium-tool / apt install osmium-tool)")
    run(a.pbf, chargers, a.out, tmp_dir=a.tmp)


if __name__ == "__main__":
    main()
