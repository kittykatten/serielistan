#!/usr/bin/env python3
"""Fetches the Göteborg Film Festival program into gff/<year>.json for the festival planner.

Run by the GitHub Action in .github/workflows/gff.yml (and by hand: python3 tools/gff_fetch.py).
Only the newest festival in gff/festivals.json is fetched; older years are left as they are.
Next year: add a line for the new festival to gff/festivals.json. Nothing else needs to change.

The file is only written when something in the program has changed, so the Action only commits
real news. What changed is kept in the file itself:
  first    when a film or screening was first seen
  was      the old day, time and cinema of a screening that has moved, and changed (when)
  gone     a screening that is no longer in the program (cancelled or moved to another number)
"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GFF = "https://program.goteborgfilmfestival.se"
TMDB = "https://api.themoviedb.org/3"
STHLM = ZoneInfo("Europe/Stockholm")
NOW = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

PREM = {"WorldPremiere": "World premiere", "InternationalPremiere": "International premiere",
        "EuropeanPremiere": "European premiere", "NordicPremiere": "Nordic premiere",
        "SwedishPremiere": "Swedish premiere"}
SUBS = {"Engelsk": "English", "Svensk": "Swedish", "Saknas": "No subtitles", "": ""}
VENUE = {"Stora Teatern": "Stora teatern"}
NOTE = {"Röda Mattan": "Red carpet"}
NOT_SECTIONS = {"Fysiskt", "Digitalt"}


def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "serielistan-festival-planner"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:  # network hiccups: wait and try again
            if i == tries - 1:
                raise
            time.sleep(2 * (i + 1))


def cap(s):
    return " ".join(w.capitalize() for w in (s or "").split())


def text(h):
    h = re.sub(r"<br\s*/?>", "\n", h or "")
    h = re.sub(r"<[^>]+>", "", h)
    import html
    return html.unescape(h)


def split_desc(desc):
    """GFF texts start with a bold line (<b>…</b> or **…**). Returns (tagline, synopsis)."""
    desc = desc or ""
    m = re.match(r"\s*(?:<b>(.*?)</b>|\*\*(.*?)\*\*|(.*?)(?=<br))", desc, re.S)
    tag = text(m.group(1) or m.group(2) or m.group(3) or "").strip() if m else ""
    rest = desc[m.end():] if m else desc
    syn = re.sub(r"[ \t]+", " ", text(rest.replace("**", ""))).strip()
    syn = re.sub(r"\*\s*-\s*([^*\n]+?)\s*\*", r"- \1", syn)  # *- Name* → - Name
    syn = re.sub(r"\n*(#+ [^\n]*)\n*", r"\n\n\1\n", syn)  # headings start a paragraph
    syn = re.sub(r"(?:\n\s*-\s*)+$", "", syn.strip())  # a lone dash at the end
    syn = re.sub(r"[ \t]*\n[ \t]*", "\n", syn)
    syn = re.sub(r"\n\s*\n+", "\n\n", syn).strip()
    return tag, syn


def local(ts):
    t = datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(STHLM)
    return t.strftime("%Y-%m-%d"), t.strftime("%H:%M")


def norm(s):
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower())


def tmdb_key():
    cfg = open(os.path.join(ROOT, "config.js"), encoding="utf-8").read()
    m = re.search(r'tmdbApiKey:\s*"([^"]+)"', cfg)
    return m.group(1) if m else None


def tmdb_match(key, titles, year, directors):
    """A TMDB movie with the same director and the same title (or about the same year). None if unsure."""
    def api(path, **q):
        q["api_key"] = key
        return get(f"{TMDB}{path}?{urllib.parse.urlencode(q)}")
    cands = {}
    for t in titles:
        if not t:
            continue
        for q in ({"query": t}, {"query": t, "year": year} if year else None):
            if q:
                for r in api("/search/movie", include_adult="false", **q).get("results", []):
                    cands[r["id"]] = r
    wanted = {norm(t) for t in titles if t}
    def ry(r):
        return int((r.get("release_date") or "0")[:4] or 0)
    same_title = [r for r in cands.values() if {norm(r.get("title")), norm(r.get("original_title"))} & wanted]
    near_year = [r for r in cands.values() if r not in same_title and year and ry(r) and abs(ry(r) - year) <= 1]
    # Credits only for the likely ones (same title first), so 250 new films do not take forever
    best = None
    for group, rank in ((same_title, 2), (near_year, 1)):
        for r in sorted(group, key=lambda r: abs(ry(r) - (year or ry(r))))[:6]:
            crew = api(f"/movie/{r['id']}/credits").get("crew", [])
            tdirs = [c["name"] for c in crew if c.get("job") == "Director"]
            if any(norm(a) and norm(b) and (norm(a) == norm(b) or norm(a) in norm(b) or norm(b) in norm(a))
                   for a in directors for b in tdirs):
                score = (rank, -abs(ry(r) - (year or 0)))
                if not best or score > best[0]:
                    best = (score, r["id"])
        if best:
            break
    return best[1] if best else None


def film_entry(d, slug):
    crew = lambda t: ", ".join((c.get("firstname", "") + " " + c.get("surname", "")).strip()
                               for c in d.get("crew") or [] if c.get("crewType") == t)
    tags = d.get("tags") or []
    tags = [t if isinstance(t, str) else t.get("name", "") for t in tags]
    genres = [g if isinstance(g, str) else g.get("name", "") for g in d.get("genres") or []]
    try:
        langs = json.loads(d.get("language") or "[]")
    except ValueError:
        langs = [d.get("language")]
    tag, syn = split_desc(d.get("description") or d.get("descriptionEng"))
    sections = [s["name"] for s in d.get("sections") or [] if s.get("name") not in NOT_SECTIONS]
    return {
        "key": slug, "id": d.get("key"),
        "t": d.get("titleEng") or d.get("titleSv"), "sv": d.get("titleSv") or "",
        "orig": d.get("titleOrg") if d.get("titleOrg") not in (d.get("titleEng"), d.get("titleSv")) else "",
        "y": d.get("releaseYear") or "", "d": crew("director"),
        "c": ", ".join(cap(c) for c in d.get("originCountry") or []),
        "len": d.get("length") or 0, "kind": d.get("category") or "",
        "sec": sections,
        "strand": next((t.split(":", 1)[1].strip() for t in tags if t.startswith("Spår:")), ""),
        "prem": PREM.get(d.get("premiere"), d.get("premiere") or ""),
        "lang": ", ".join(cap(l) for l in langs if l),
        "subs": SUBS.get(d.get("subtitles") or "", d.get("subtitles") or ""),
        "online": any(s.get("name") == "Digitalt" for s in d.get("sections") or []) or bool(d.get("isDigital")),
        "themes": [t for t in tags if t and not t.startswith("Spår:")], "genres": [g for g in genres if g],
        "tag": tag, "syn": syn, "writer": crew("screenplay"), "cast": d.get("castText") or crew("cast"),
        "url": f"{GFF}/program/{slug}",
        "img": ((d.get("imageUrl") or {}).get("thumbnail") or ""),
    }


def is_online(o):
    v = (o.get("location") or "").lower()
    return "online" in v or "digital" in v or "digital" in (o.get("occasionType") or "").lower()


def main():
    fests = json.load(open(os.path.join(ROOT, "gff", "festivals.json"), encoding="utf-8"))
    fest = fests[-1]
    path = os.path.join(ROOT, "gff", f"{fest['year']}.json")
    old = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {"films": []}
    old_films = {f["key"]: f for f in old.get("films", [])}
    lo = (datetime.fromisoformat(fest["start"]) - timedelta(days=3)).strftime("%Y-%m-%d")
    hi = (datetime.fromisoformat(fest["end"]) + timedelta(days=2)).strftime("%Y-%m-%d")

    # Every film in the program (the list comes in pages)
    slugs, page = [], 0
    while True:
        r = get(f"{GFF}/api/film/grid?page={page}")
        got = [x["uniqueTitle"] for x in r.get("result") or [] if x.get("uniqueTitle")]
        slugs += [s for s in got if s not in slugs]
        if not got or len(slugs) >= (r.get("numberOfHits") or 0):
            break
        page += 1
    if not slugs:
        sys.exit("No films from GFF: nothing written")

    films, shared = [], {}
    for slug in slugs:
        d = (get(f"{GFF}/api/film/{urllib.parse.quote(slug)}") or {}).get("result")
        if not d:
            continue
        f = film_entry(d, slug)
        occ = {}
        for o in d.get("occasions") or []:
            if o.get("occasionId") is None or not o.get("timeStart"):
                continue
            day, tm = local(o["timeStart"])
            end = local(o["timeEnd"])[1] if o.get("timeEnd") else ""
            occ.setdefault(str(o["occasionId"]), {
                "id": str(o["occasionId"]), "day": day, "time": tm, "end": end,
                "v": "Online" if is_online(o) else VENUE.get(o.get("location"), o.get("location") or ""),
                "note": NOTE.get(o.get("specialTag"), o.get("specialTag") or ""),
            })
            shared.setdefault(str(o["occasionId"]), set()).add(f["t"])
        f["s"] = sorted(occ.values(), key=lambda s: (s["day"], s["time"]))
        films.append(f)

    # Last year's films must not end up in this year's file: every screening has to be in the festival
    dated = [s for f in films for s in f["s"]]
    if dated and sum(lo <= s["day"] <= hi for s in dated) < len(dated) / 2:
        sys.exit(f"The screenings are not in {fest['name']}: nothing written")
    for f in films:
        f["s"] = [s for s in f["s"] if lo <= s["day"] <= hi]
        for s in f["s"]:  # a short shown before a feature
            others = sorted(shared[s["id"]] - {f["t"]})
            if others:
                s["with"] = others

    # Keep what is already known: TMDB matches, when things were first seen, what has moved
    key = tmdb_key()
    for f in films:
        o = old_films.get(f["key"], {})
        f["first"] = o.get("first", NOW)
        if o.get("tmdb"):
            f["tmdb"] = o["tmdb"]
        elif key and o.get("tmdbTried", "")[:10] != NOW[:10]:
            try:
                f["tmdb"] = tmdb_match(key, [f["t"], f["orig"], f["sv"]], int(f["y"] or 0), [x.strip() for x in f["d"].split(",") if x.strip()])
            except Exception as e:
                print("TMDB:", f["t"], e)
                f["tmdb"] = None
            if not f["tmdb"]:
                f["tmdbTried"] = NOW
        else:
            f["tmdb"] = None
            if o.get("tmdbTried"):
                f["tmdbTried"] = o["tmdbTried"]
        if not f.get("tmdb"):
            f.pop("tmdb", None)
        olds = {s["id"]: s for s in o.get("s", [])}
        for s in f["s"]:
            p = olds.get(s["id"])
            s["first"] = p["first"] if p else NOW
            if p and (p["day"], p["time"], p["v"]) != (s["day"], s["time"], s["v"]):
                s["was"] = {"day": p["day"], "time": p["time"], "v": p["v"]}
                s["changed"] = NOW
            elif p and p.get("was"):
                s["was"], s["changed"] = p["was"], p["changed"]
        for sid, p in olds.items():  # screenings that have disappeared
            if sid not in {s["id"] for s in f["s"]}:
                f["s"].append({**p, "gone": p.get("gone") or NOW})
        f["s"].sort(key=lambda s: (s["day"], s["time"]))
    for k, o in old_films.items():  # films that have disappeared from the program
        if k not in {f["key"] for f in films}:
            films.append({**o, "gone": o.get("gone") or NOW})
    films.sort(key=lambda f: norm(f["t"]))

    out = {"festival": fest, "films": films}
    same = json.dumps({"festival": old.get("festival"), "films": old.get("films")}, sort_keys=True, ensure_ascii=False) == \
        json.dumps(out, sort_keys=True, ensure_ascii=False)
    if same:
        print(f"{fest['name']}: no changes ({len(films)} films)")
        return
    out["updated"] = NOW
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    news = sum(1 for f in films if f["first"] == NOW)
    print(f"{fest['name']}: {len(films)} films, {news} new, {sum(len(f['s']) for f in films)} screenings")


if __name__ == "__main__":
    main()
