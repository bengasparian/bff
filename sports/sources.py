"""Where BFS gets its sports data (all free and public; BFS is a non-commercial fan site):

  - ESPN's public site API (site.api.espn.com): daily scoreboards (results, schedules, logos), standings, rankings,
    and the public fantasy API (lm-api-reads.fantasy.espn.com) for player stats and ESPN's projections
  - the sportsdataverse open data releases (github.com/sportsdataverse/sportsdataverse-data): every game and team box
    score since 2012 for the NBA, NHL, MLB, men's college basketball and college football, rebuilt every day from ESPN,
    the NHL and MLB; used for the long history the ratings and stories need
  - nflverse (github.com/nflverse/nfldata): every NFL game with Vegas lines

Every download retries, and a copy of the last good file is kept in .cache/, so one failed request never breaks a run.
"""
import os, io, json, time, gzip, datetime, urllib.request, urllib.parse
import pandas as pd

UA = {"User-Agent": "Mozilla/5.0 (compatible; BFS-fan-site/1.0)", "Accept": "application/json,*/*", "Accept-Encoding": "gzip"}
CACHE = os.environ.get("BFS_CACHE", ".cache/sdv")
OFFLINE = os.environ.get("BFS_OFFLINE") == "1"      # testing: read only what is already in the cache
SDV = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download/"
SITE = "https://site.api.espn.com/apis/site/v2/sports/"
PATH = {"nba": "basketball/nba", "wnba": "basketball/wnba", "nhl": "hockey/nhl", "mlb": "baseball/mlb", "ncaam": "basketball/mens-college-basketball",
        "ncaaf": "football/college-football", "nfl": "football/nfl"}
EXTRA = {"ncaam": "&groups=50&limit=500", "ncaaf": "&groups=80&limit=300"}   # all of Division I / all FBS games
STATS = {"ok": [], "fail": []}


def get(url, headers=None, timeout=60, tries=3):
    last = None
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={**UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                b = r.read()
                if r.headers.get("Content-Encoding") == "gzip": b = gzip.decompress(b)
                return b
        except urllib.error.HTTPError as e:
            last = e
            if e.code in (400, 404): break        # it is not there; asking again will not help
            time.sleep(1.5 + 3 * k)
        except Exception as e:
            last = e; time.sleep(1.5 + 3 * k)
    raise last


def get_json(url, headers=None, timeout=60, tries=3):
    return json.loads(get(url, headers, timeout, tries))


def sdv(release, name, refresh=True):
    """a sportsdataverse parquet file as a DataFrame (None if it does not exist). Finished seasons are downloaded once;
    refresh=True downloads it again (the current season's file changes every day), falling back to the cached copy."""
    os.makedirs(CACHE, exist_ok=True)
    f = os.path.join(CACHE, f"{release}__{name}.parquet")
    if os.path.exists(f) and (not refresh or OFFLINE):
        return pd.read_parquet(f)
    if OFFLINE: return None
    try:
        b = get(f"{SDV}{release}/{name}.parquet", timeout=180)
        tmp = f + ".part"; open(tmp, "wb").write(b); os.replace(tmp, f); STATS["ok"].append(name)
    except Exception as e:
        STATS["fail"].append(f"{name}: {e}")
        if not os.path.exists(f): return None
    try: return pd.read_parquet(f)
    except Exception as e:
        STATS["fail"].append(f"{name} unreadable: {e}"); return None


def nfl_games():
    """nflverse games.csv (the NFL job downloads it; else fetched here)"""
    for p in ("games.csv", os.path.join(CACHE, "nfl_games.csv"), os.environ.get("BFS_NFL_GAMES", "")):
        if p and os.path.exists(p) and (p != os.path.join(CACHE, "nfl_games.csv") or OFFLINE): return pd.read_csv(p)
    try:
        b = get("https://github.com/nflverse/nfldata/raw/master/data/games.csv", timeout=120)
        os.makedirs(CACHE, exist_ok=True); open(os.path.join(CACHE, "nfl_games.csv"), "wb").write(b)
    except Exception as e:
        STATS["fail"].append(f"nfl games: {e}")
    p = os.path.join(CACHE, "nfl_games.csv")
    return pd.read_csv(p) if os.path.exists(p) else None


# ------------------------------------------------------------------------------------------------- ESPN scoreboards
def _num(x):
    try: return float(x)
    except Exception: return None


def parse_event(e):
    """one ESPN scoreboard event -> a flat dict (None if it is not a two-team game)"""
    try:
        c = e["competitions"][0]; st = e.get("status") or c.get("status") or {}; ty = st.get("type") or {}
        cs = {x.get("homeAway"): x for x in c.get("competitors", [])}
        h, a = cs.get("home"), cs.get("away")
        if not h or not a: return None
        def side(x):
            t = x.get("team") or {}
            rec = next((r.get("summary") for r in (x.get("records") or []) if r.get("type") in ("total", "ytd") or r.get("name") in ("overall", "YTD")), None)
            rank = (x.get("curatedRank") or {}).get("current")
            return {"id": str(t.get("id") or x.get("id")), "ab": t.get("abbreviation"), "n": t.get("displayName"), "s": t.get("shortDisplayName"),
                    "c": t.get("color"), "c2": t.get("alternateColor"), "logo": t.get("logo"), "score": _num(x.get("score")),
                    "winner": x.get("winner"), "rec": rec, "rank": rank if rank and rank < 99 else None, "conf": t.get("conferenceId")}
        odds = (c.get("odds") or [{}])[0] if c.get("odds") else {}
        return {"id": str(e.get("id")), "date": e.get("date"), "season": (e.get("season") or {}).get("year"), "stype": (e.get("season") or {}).get("type"),
                "state": ty.get("state"), "done": bool(ty.get("completed")), "detail": ty.get("shortDetail") or ty.get("detail"),
                "name_status": ty.get("name"), "neutral": bool(c.get("neutralSite")), "conf_game": bool(c.get("conferenceCompetition")),
                "note": "; ".join(n.get("headline", "") for n in (c.get("notes") or []) if n.get("headline")),
                "venue": ((c.get("venue") or {}).get("fullName")), "tv": ", ".join(sorted({n for b in (c.get("broadcasts") or []) for n in (b.get("names") or [])})),
                "odds": {"line": odds.get("details"), "ou": odds.get("overUnder")} if odds else None,
                "home": side(h), "away": side(a)}
    except Exception:
        return None


def espn_day(sport, day):
    """ESPN's scoreboard for one date (YYYYMMDD, US Eastern dates) -> list of games"""
    url = f"{SITE}{PATH[sport]}/scoreboard?dates={day}{EXTRA.get(sport, '&limit=300')}"
    d = get_json(url, timeout=45)
    return [x for x in (parse_event(e) for e in d.get("events", [])) if x]


def espn_days(sport, days):
    if OFFLINE: return [], False
    out, bad = [], []
    for day in days:
        try: out += espn_day(sport, day)
        except Exception as e: bad.append(f"{day}: {e}")
        time.sleep(0.15)
    if bad: STATS["fail"].append(f"espn {sport} " + "; ".join(bad[:3]))
    return out, len(bad) < len(days)


def standings(sport):
    """ESPN standings -> {team id: {group, rec, w, l, otl, t, streak, l10, pct, gb}} (empty if not available)"""
    if OFFLINE: return {}
    q = "?level=3" if sport in ("nhl", "nba", "nfl", "mlb") else ""
    try: d = get_json(f"https://site.api.espn.com/apis/v2/sports/{PATH[sport]}/standings{q}", timeout=60)
    except Exception as e:
        STATS["fail"].append(f"standings {sport}: {e}"); return {}
    out = {}
    def walk(n, parents):
        if n.get("standings", {}).get("entries"):
            for ent in n["standings"]["entries"]:
                tid = str(ent["team"]["id"]); seen = {}
                for s in ent.get("stats", []):
                    k = s.get("name") or s.get("type")
                    if k and k not in seen: seen[k] = s
                rec = next((s.get("displayValue") for s in ent.get("stats", []) if s.get("name") == "overall" or s.get("type") == "total"), None)
                l10 = next((s.get("displayValue") for s in ent.get("stats", []) if s.get("name") in ("Last Ten Games", "lasttengames") or s.get("type") == "lastten"), None)
                v = lambda k: (seen.get(k) or {}).get("value")
                out[tid] = {"group": n.get("name"), "gab": n.get("abbreviation"), "parent": parents[-1] if parents else None,
                            "rec": (rec or "").split(",")[0] or None, "w": v("wins"), "l": v("losses"), "otl": v("otLosses"), "t": v("ties"),
                            "streak": (seen.get("streak") or {}).get("displayValue"), "l10": (l10 or "").split(",")[0] or None,
                            "gb": (seen.get("gamesBehind") or {}).get("displayValue"), "seed": v("playoffSeed")}
        for ch in n.get("children", []) or []:
            walk(ch, parents + [n.get("name")])
    walk(d, [])
    return out


def rankings(sport):
    """college polls (AP and coaches) -> {poll name: {team id: rank}}"""
    if OFFLINE: return {}
    try: d = get_json(f"{SITE}{PATH[sport]}/rankings", timeout=60)
    except Exception as e:
        STATS["fail"].append(f"rankings {sport}: {e}"); return {}
    out = {}
    for r in d.get("rankings", []):
        nm = r.get("shortName") or r.get("name")
        out[nm] = {str(x["team"]["id"]): x.get("current") for x in r.get("ranks", []) if x.get("team")}
    return out


FANTASY = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/"


def fantasy_players(game, season, limit=600, extra_ids=()):
    """ESPN's public fantasy player list: season stats, last 7/15/30 days, ESPN's projection, ownership, injuries"""
    ids = [f"00{season}", f"10{season}", f"01{season}", f"02{season}", f"03{season}", f"00{season-1}", f"00{season-2}", *extra_ids]
    flt = {"players": {"limit": limit, "sortPercOwned": {"sortPriority": 1, "sortAsc": False},
                       "filterStatsForTopScoringPeriodIds": {"value": 2, "additionalValue": ids}}}
    url = f"{FANTASY}{game}/seasons/{season}/segments/0/leaguedefaults/1?view=kona_player_info"
    d = get_json(url, headers={"X-Fantasy-Filter": json.dumps(flt)}, timeout=120)
    return d.get("players", [])


def fantasy_settings(game, season, n):
    d = get_json(f"{FANTASY}{game}/seasons/{season}/segments/0/leaguedefaults/{n}?view=mSettings", timeout=60)
    s = d["settings"]["scoringSettings"]
    return {"type": s.get("scoringType"), "items": [[i["statId"], i["points"], bool(i.get("isReverseItem"))] for i in s["scoringItems"]]}


def _clean(x):
    """JSON-safe: NaN and infinities become null, numpy numbers become plain numbers"""
    import math as _m
    if isinstance(x, dict): return {str(k): _clean(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)): return [_clean(v) for v in x]
    if hasattr(x, "item") and not isinstance(x, (str, bytes)):
        try: x = x.item()
        except Exception: pass
    if isinstance(x, float) and (_m.isnan(x) or _m.isinf(x)): return None
    return x


def dump(obj, path):
    """write a data file atomically, with no NaN (browsers cannot read NaN in JSON)"""
    d = os.path.dirname(path)
    if d: os.makedirs(d, exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w") as f: json.dump(_clean(obj), f, separators=(",", ":"), allow_nan=False)
    os.replace(tmp, path)
