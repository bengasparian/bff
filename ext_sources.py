"""Other sites' numbers for BFF's blended projection and value (BFF is a free, non-commercial fan site):

  - ESPN's weekly projections (fantasy.espn.com's public API; PPR, every remaining week of the season in one request)
  - Sleeper's weekly projections (api.sleeper.app; full PPR) and its 24-hour trending adds
  - the FantasyPros expert consensus: this week's positional ranks and rest-of-season positional ranks (from
    DynastyProcess's public data on GitHub, github.com/dynastyprocess/data, which collects them)

Writes ext.json: {season, weeks, at, es: {week: {gsis_id: points}}, sl: {...}, fpw: {week: {gsis_id: rank}},
fpr: {gsis_id: rank}, fpr_date, trend: [[gsis_id, adds]], sid: {gsis_id: sleeper_id}, ok: {source: date}}.

Every source is optional. When one cannot be read this run, its last good copy (same season, a week still to come) is
kept; when there is none, BFF blends the others (its own model always counts). Run after fetch_data.py:
    python ext_sources.py
(testing: BFF_EXT_OFFLINE=1 reads nothing from the internet and only re-checks the saved ext.json)
"""
import os, csv, json, time, datetime, urllib.request, urllib.parse
import pandas as pd

UA = {"User-Agent": "Mozilla/5.0 (compatible; BFF-fan-site/1.0)", "Accept": "application/json,text/csv,*/*"}
DP = "https://raw.githubusercontent.com/dynastyprocess/data/master/files/"
NOW = datetime.datetime.now(datetime.timezone.utc)
OFF = os.environ.get("BFF_EXT_OFFLINE") == "1"
POS = ("QB", "RB", "WR", "TE")


def get(url, headers=None, timeout=90, tries=3):
    last = None
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={**UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=timeout) as r: return r.read()
        except Exception as e:
            last = e; time.sleep(2 + 4 * k)
    raise last


def norm(s):
    s = str(s or "").lower().replace(".", "").replace("'", "").replace("-", " ")
    for suf in (" jr", " sr", " iii", " ii", " iv", " v"):
        if s.endswith(suf): s = s[: -len(suf)]
    return " ".join(s.split())


# ---- the season and the weeks still to come (the next two with an unplayed game)
SEASON = json.load(open("season.json"))["season"]
G = [g for g in csv.DictReader(open("games.csv", newline="")) if g.get("game_type") == "REG" and int(g["season"]) == SEASON]
unplayed = lambda g: g.get("home_score", "") in ("", "NA")
WEEKS = sorted({int(g["week"]) for g in G if unplayed(g)})[:2]
KICK = {}   # (team, week) -> kickoff (UTC)
from zoneinfo import ZoneInfo
for g in G:
    try: k = datetime.datetime.strptime(f"{g['gameday']} {g['gametime']}", "%Y-%m-%d %H:%M").replace(tzinfo=ZoneInfo("America/New_York")).astimezone(datetime.timezone.utc)
    except Exception: continue
    for t in (g["home_team"], g["away_team"]): KICK[(t, int(g["week"]))] = k
print("season", SEASON, "| weeks to come", WEEKS, flush=True)

try: OLD = json.load(open("ext.json"))
except Exception: OLD = {}
if OLD.get("season") != SEASON: OLD = {}
OUT = {"season": SEASON, "weeks": WEEKS, "at": NOW.isoformat(timespec="minutes"), "es": {}, "sl": {}, "fpw": {}, "fpr": {}, "fpr_date": None,
       "trend": [], "sid": {}, "ok": {}}

# ---- who is who: nflverse's player table (gsis and ESPN ids, names) and DynastyProcess's id table (Sleeper, FantasyPros)
PL = pd.read_csv("players.csv", low_memory=False)
PL = PL[PL.position.isin(POS)]
ESPN2G = {str(int(e)): g for e, g in zip(pd.to_numeric(PL.espn_id, errors="coerce"), PL.gsis_id) if e == e and isinstance(g, str)}
TEAMFIX = {"JAC": "JAX", "LAR": "LA", "WSH": "WAS", "OAK": "LV", "SD": "LAC", "STL": "LA"}
NAME2G = {}
for g, n, t, p, ls in zip(PL.gsis_id, PL.display_name, PL.latest_team, PL.position, PL.last_season):
    if isinstance(g, str) and ls == ls and ls >= SEASON - 1:
        NAME2G.setdefault((norm(n), p), []).append((g, TEAMFIX.get(t, t)))


def by_name(name, pos, team=None):
    c = NAME2G.get((norm(name), pos)) or []
    if len(c) == 1: return c[0][0]
    c = [g for g, t in c if team and t == TEAMFIX.get(team, team)]
    return c[0] if len(c) == 1 else None


SL2G, FP2G = {}, {}
if not OFF:
    for f in ("db_playerids.csv", "fp_latest_weekly.csv", "db_fpecr_latest.csv"):
        try:
            b = get(DP + f)
            if len(b) < 10000: raise ValueError(f"only {len(b)} bytes")
            open(f, "wb").write(b); print("downloaded", f, flush=True)
        except Exception as e: print(f"{f}: not downloaded ({str(e)[:120]}); using the last copy if there is one", flush=True)
if os.path.exists("db_playerids.csv"):
    ids = pd.read_csv("db_playerids.csv", low_memory=False)
    k = lambda v: str(int(v)) if isinstance(v, float) and v == v else (str(v).strip() if isinstance(v, str) else None)
    for s_, f_, g_, e_ in zip(ids.sleeper_id, ids.fantasypros_id, ids.gsis_id, ids.espn_id):
        if not isinstance(g_, str): continue
        if k(s_): SL2G[k(s_)] = g_
        if k(f_): FP2G[k(f_)] = g_
        if k(e_) and k(e_) not in ESPN2G: ESPN2G[k(e_)] = g_

# ---- ESPN: every remaining week's projection in one request (league-default PPR scoring = appliedTotal)
if not OFF and WEEKS:
    try:
        flt = {"players": {"limit": 1500, "sortPercOwned": {"sortPriority": 1, "sortAsc": False}, "filterSlotIds": {"value": [0, 2, 4, 6]}}}
        url = (f"https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl/seasons/{SEASON}/segments/0/leaguedefaults/3"
               f"?scoringPeriodId={WEEKS[0]}&view=kona_player_info")
        J = json.loads(get(url, {"X-Fantasy-Filter": json.dumps(flt), "Referer": "https://fantasy.espn.com/"}))
        es = {str(w): {} for w in WEEKS}; miss = 0
        for x in J.get("players") or []:
            pl = x.get("player") or {}; g = ESPN2G.get(str(pl.get("id")))
            if not g: miss += 1; continue
            for s in pl.get("stats") or []:
                w = s.get("scoringPeriodId")
                if s.get("statSourceId") == 1 and s.get("statSplitTypeId") == 1 and s.get("seasonId") == SEASON and w in WEEKS and (s.get("appliedTotal") or 0) > 0:
                    es[str(w)][g] = round(float(s["appliedTotal"]), 2)
        if sum(len(v) for v in es.values()) < 100: raise ValueError(f"only {sum(len(v) for v in es.values())} projections")
        OUT["es"] = es; OUT["ok"]["es"] = NOW.date().isoformat()
        print("ESPN projections:", {w: len(v) for w, v in es.items()}, "| unmatched players", miss, flush=True)
    except Exception as e: print("ESPN projections not read:", str(e)[:200], flush=True)

# ---- Sleeper: its player table (Sleeper id -> gsis id), each week's projections, trending adds
if not OFF and WEEKS:
    try:
        SP = json.loads(get("https://api.sleeper.app/v1/players/nfl", timeout=180))
        n0 = len(SL2G)
        for sid, v in SP.items():
            g = str(v.get("gsis_id") or "").strip()
            if g.startswith("00-") and sid not in SL2G: SL2G[sid] = g
        print("Sleeper player table:", len(SP), "players,", len(SL2G) - n0, "new ids", flush=True)
    except Exception as e: SP = {}; print("Sleeper player table not read:", str(e)[:200], flush=True)
    sl = {}
    for w in WEEKS:
        try:
            q = "&".join(f"position%5B%5D={p}" for p in POS)
            J = json.loads(get(f"https://api.sleeper.app/projections/nfl/{SEASON}/{w}?season_type=regular&{q}"))
            d = {}
            for x in J:
                pts = (x.get("stats") or {}).get("pts_ppr"); sid = str(x.get("player_id"))
                if not pts or pts <= 0: continue
                g = SL2G.get(sid)
                if not g:
                    pl = x.get("player") or {}; g = by_name(f"{pl.get('first_name', '')} {pl.get('last_name', '')}", pl.get("position"), pl.get("team"))
                    if g: SL2G[sid] = g
                if g: d[g] = round(float(pts), 2)
            if len(d) < 100: raise ValueError(f"only {len(d)} projections")
            sl[str(w)] = d
        except Exception as e: print(f"Sleeper week {w} projections not read:", str(e)[:200], flush=True)
    if sl: OUT["sl"] = sl; OUT["ok"]["sl"] = NOW.date().isoformat(); print("Sleeper projections:", {w: len(v) for w, v in sl.items()}, flush=True)
    try:
        J = json.loads(get("https://api.sleeper.app/v1/players/nfl/trending/add?lookback_hours=24&limit=50"))
        OUT["trend"] = [[SL2G[str(x["player_id"])], int(x["count"])] for x in J if str(x.get("player_id")) in SL2G]
        OUT["ok"]["trend"] = NOW.isoformat(timespec="minutes"); print("Sleeper trending adds:", len(OUT["trend"]), flush=True)
    except Exception as e: print("Sleeper trending adds not read:", str(e)[:200], flush=True)
OUT["sid"] = {g: s for s, g in SL2G.items()}

# ---- FantasyPros (via DynastyProcess): this week's positional ranks (each player's week from his game's kickoff) and the
# rest-of-season positional ranks
if os.path.exists("fp_latest_weekly.csv") and WEEKS:
    try:
        F = pd.read_csv("fp_latest_weekly.csv", low_memory=False)
        F = F[F.page.isin(["qb", "ppr-rb", "ppr-wr", "ppr-te"])]
        fpw = {}; miss = 0
        for x in F.itertuples():
            g = FP2G.get(str(int(x.fantasypros_id))) if x.fantasypros_id == x.fantasypros_id else None
            g = g or by_name(x.player_name, x.pos, x.team)
            if not g: miss += 1; continue
            t = TEAMFIX.get(x.team, x.team); ts = x.player_game_kickoff_ts
            if ts != ts: continue
            ko = datetime.datetime.fromtimestamp(float(ts), datetime.timezone.utc)
            wk = [w for w in WEEKS if (t, w) in KICK and abs((KICK[(t, w)] - ko).total_seconds()) < 36 * 3600]
            if wk and x.ecr == x.ecr: fpw.setdefault(str(wk[0]), {})[g] = float(x.ecr)
        if sum(len(v) for v in fpw.values()) >= 100:
            OUT["fpw"] = fpw; OUT["ok"]["fpw"] = str(F.scrape_date.max()); print("FantasyPros weekly ranks:", {w: len(v) for w, v in fpw.items()}, "| unmatched", miss, flush=True)
        else: print("FantasyPros weekly ranks: none for the weeks to come (scraped", F.scrape_date.max(), ")", flush=True)
    except Exception as e: print("FantasyPros weekly ranks not read:", str(e)[:200], flush=True)
if os.path.exists("db_fpecr_latest.csv"):
    try:
        E = pd.read_csv("db_fpecr_latest.csv", low_memory=False)
        E = E[(E.ecr_type == "rp") & E.page_type.isin(["redraft-qb", "redraft-rb", "redraft-wr", "redraft-te"])]
        fpr = {}
        for x in E.itertuples():
            g = FP2G.get(str(int(x.id))) if x.id == x.id else None
            g = g or by_name(x.player, x.pos, x.team)
            if g and x.ecr == x.ecr: fpr[g] = float(x.ecr)
        dt = str(E.scrape_date.max())
        if len(fpr) >= 100 and (NOW.date() - datetime.date.fromisoformat(dt[:10])).days <= 21:
            OUT["fpr"] = fpr; OUT["fpr_date"] = dt; OUT["ok"]["fpr"] = dt; print("FantasyPros rest-of-season ranks:", len(fpr), "| scraped", dt, flush=True)
        else: print("FantasyPros rest-of-season ranks not used (", len(fpr), "players, scraped", dt, ")", flush=True)
    except Exception as e: print("FantasyPros rest-of-season ranks not read:", str(e)[:200], flush=True)

# ---- keep the last good copy of a source that could not be read (only for weeks still to come)
for k in ("es", "sl", "fpw"):
    if not OUT[k] and OLD.get(k):
        keep = {w: v for w, v in OLD[k].items() if int(w) in WEEKS}
        if keep: OUT[k] = keep; OUT["ok"][k] = (OLD.get("ok") or {}).get(k); print(f"{k}: kept the last good copy", list(keep), flush=True)
if not OUT["fpr"] and OLD.get("fpr") and OLD.get("fpr_date") and (NOW.date() - datetime.date.fromisoformat(OLD["fpr_date"][:10])).days <= 21:
    OUT["fpr"], OUT["fpr_date"] = OLD["fpr"], OLD["fpr_date"]; OUT["ok"]["fpr"] = OLD["fpr_date"]
if not OUT["trend"] and OLD.get("trend") and (OLD.get("ok") or {}).get("trend", "")[:10] == NOW.date().isoformat():
    OUT["trend"] = OLD["trend"]; OUT["ok"]["trend"] = OLD["ok"]["trend"]
# the BFF level each player had when the current rest-of-season consensus was taken (the value blend moves the consensus
# by half of BFF's change since then; ff_produce.py fills it in)
OUT["lvl0"] = OLD.get("lvl0") if OLD.get("fpr_date") == OUT["fpr_date"] else {}
json.dump(OUT, open("ext.json", "w"), separators=(",", ":"), sort_keys=True)
print("ext.json:", {k: (len(v) if isinstance(v, (dict, list)) else v) for k, v in OUT.items() if k not in ("at",)}, flush=True)
