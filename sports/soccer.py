"""BFS soccer: Power, win/draw/loss chances and season projections for the Premier League, La Liga, the Bundesliga,
Serie A, Ligue 1 and MLS.

Sources (each one checks the other where they overlap):
  - openfootball's football.json (public domain): every big-five league match back to 2010-11, the full fixture list
    of the season being played, and results (it runs a few weeks behind on the current season).
  - ESPN's scoreboards: this season's results within minutes, the fixtures coming up, team names, ids and logos, and
    MLS (openfootball has no MLS). ESPN's league tables give the official points (including any deductions).
Matches in both sources are compared score by score; the page shows how many agree. ESPN's score is used if they
differ (it is corrected faster), and the disagreement is listed in the file.

Model (research/soccer_bt.py: tuned on 2013-2019, tested on 2021-2025, 8,972 matches never used to tune it):
  - BFS rating: the goal-margin regression of sports/ratings.py (recent matches count more; last season carries over)
  - Elo: draws count as half a win; a bigger margin moves it more; promoted teams start below average
  - Win/draw/loss: z = a x (rating gap + home edge) + b x (Elo gap + Elo home edge) / 25,
      P(home win) = 1 / (1 + e^(c - z)), P(away win) = 1 / (1 + e^(c + z)), P(draw) = the rest
  - Power (goals better than an average team in the league on a neutral field) = (a x rating + b x Elo / 25) / scale,
    with scale the goal-margin weight of the rating alone, so that z = scale x (Power gap + home edge in goals)
  - Season projection: the rest of the season played 10,000 times with those chances.
    python -m sports.soccer [league ...]        (writes data/<league>.json; the scoreboard cache lives in .cache/soccer)
"""
import os, sys, json, math, time, datetime, re, unicodedata, difflib
import numpy as np, pandas as pd
from . import sources as S
from .ratings import fit
from .model import off_def
from .games import tdays, now_t, T0, ET

OUT = os.environ.get("BFS_OUT", "data")
SITE = "https://site.api.espn.com/apis/site/v2/sports/soccer/"
STAND = "https://site.api.espn.com/apis/v2/sports/soccer/"
OFRAW = os.environ.get("BFS_OPENFOOTBALL", "https://raw.githubusercontent.com/openfootball/football.json/master/")
CACHE_FILE = os.environ.get("BFS_SOCCER_CACHE", os.path.join(".cache", "soccer", "espn.json"))
BUDGET = int(os.environ.get("BFS_SOCCER_BUDGET", "1000"))      # ESPN days fetched per run at most (the first run backfills)
# top = Champions League places (league phase), rel = relegated directly, po = the relegation play-off place
LEAGUES = {
    "epl":    dict(code="eng.1", of="en.1", n="Premier League", s="EPL", top=4, rel=3, po=0, eu=True),
    "laliga": dict(code="esp.1", of="es.1", n="La Liga", s="LaLiga", top=4, rel=3, po=0, eu=True),
    "bund":   dict(code="ger.1", of="de.1", n="Bundesliga", s="Bundesliga", top=4, rel=2, po=1, eu=True),
    "seriea": dict(code="ita.1", of="it.1", n="Serie A", s="Serie A", top=4, rel=3, po=0, eu=True),
    "ligue1": dict(code="fra.1", of="fr.1", n="Ligue 1", s="Ligue 1", top=3, rel=2, po=1, eu=True),
    "mls":    dict(code="usa.1", of=None, n="MLS", s="MLS", top=0, rel=0, po=0, eu=False, playoff=9),
}
OF_FIRST = 2011                     # first season (by the year it ends) read from openfootball
MLS_FIRST = 2023                    # MLS history from ESPN (Elo and last season's carry-over)
SIMS = 10000
PRM = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "params.json")))["soccer"]


def r1(x, n=2):
    return None if x is None or (isinstance(x, float) and not math.isfinite(x)) else round(float(x), n)


def season_of(lg, d):
    """European seasons are named for the year they end (2026-27 = 2027); MLS for its calendar year"""
    if not LEAGUES[lg]["eu"]: return d.year
    return d.year + 1 if d.month >= 7 else d.year


def slabel(lg, s):
    return f"{s - 1}-{str(s)[2:]}" if LEAGUES[lg]["eu"] else str(s)


# ------------------------------------------------------------------ openfootball
def of_file(lg, s, refresh):
    """one league-season from openfootball (cached; the last two seasons are fetched again every run)"""
    name = f"{s - 1}-{str(s)[2:]}"; code = LEAGUES[lg]["of"]
    d = os.path.join(S.CACHE, "openfootball", name); os.makedirs(d, exist_ok=True)
    f = os.path.join(d, code + ".json")
    if os.path.exists(f) and (not refresh or S.OFFLINE):
        try: return json.load(open(f))
        except Exception: pass
    if S.OFFLINE:
        loc = os.environ.get("OPENFOOTBALL")
        if loc and os.path.exists(os.path.join(loc, name, code + ".json")): return json.load(open(os.path.join(loc, name, code + ".json")))
        return None
    try:
        b = S.get(OFRAW + f"{name}/{code}.json", timeout=60)
        js = json.loads(b); tmp = f + ".part"; open(tmp, "wb").write(b); os.replace(tmp, f); return js
    except Exception as e:
        if not (hasattr(e, "code") and e.code == 404): S.STATS["fail"].append(f"openfootball {name}/{code}: {e}")
        if os.path.exists(f):
            try: return json.load(open(f))
            except Exception: return None
        return None


def of_matches(js, s):
    """openfootball matches -> rows (season, date, home name, away name, home goals or None, away goals or None).
    Scores come as {"ft": [h, a], ...} or, in newer files, as a plain [h, a]."""
    out = []
    for m in (js or {}).get("matches", []):
        sc = m.get("score"); ft = None
        if isinstance(sc, dict): ft = sc.get("ft")
        elif isinstance(sc, list) and len(sc) == 2: ft = sc
        try: hg, ag = (int(ft[0]), int(ft[1])) if ft else (None, None)
        except Exception: hg, ag = None, None
        if m.get("team1") and m.get("team2") and m.get("date"):
            out.append((s, m["date"], m["team1"], m["team2"], hg, ag))
    return out


# ------------------------------------------------------------------ ESPN
def ev_row(e, teams):
    """an ESPN scoreboard event -> a compact row; team details go into `teams`"""
    try:
        c = e["competitions"][0]; st = e.get("status") or c.get("status") or {}; ty = st.get("type") or {}
        cs = {x.get("homeAway"): x for x in c.get("competitors", [])}
        h, a = cs.get("home"), cs.get("away")
        if not h or not a: return None
        ids = []
        for x in (h, a):
            t = x.get("team") or {}; i = str(t.get("id") or x.get("id")); ids.append(i)
            teams[i] = [t.get("displayName"), t.get("shortDisplayName"), t.get("abbreviation"), t.get("logo"), t.get("color"), t.get("alternateColor")]
        sc = [S._num(h.get("score")), S._num(a.get("score"))]
        se = e.get("season") or {}
        tv = ", ".join(sorted({n for b in (c.get("broadcasts") or []) for n in (b.get("names") or [])}))
        return [str(e.get("id")), e.get("date"), ids[0], ids[1], sc[0], sc[1], ty.get("state"), int(bool(ty.get("completed"))),
                ty.get("shortDetail") or ty.get("detail"), se.get("slug") or "", int(bool(c.get("neutralSite"))), tv,
                (c.get("venue") or {}).get("fullName") or "", ty.get("name") or ""]
    except Exception:
        return None


def calendar(js):
    out = []
    for L in js.get("leagues", [])[:1]:
        for x in L.get("calendar", []) or []:
            v = x if isinstance(x, str) else (x.get("startDate") if isinstance(x, dict) else None)
            if v: out.append(v[:10].replace("-", ""))
    return sorted(set(out))


class Espn:
    """ESPN scoreboards by day, kept in .cache/soccer/espn.json (saved between runs) so finished days are fetched once"""
    def __init__(self):
        try: self.C = json.load(open(CACHE_FILE))
        except Exception: self.C = {}
        self.left = BUDGET; self.n = 0; self.bad = []

    def lg(self, lg):
        return self.C.setdefault(lg, {"days": {}, "teams": {}, "cal": {}})

    def fetch(self, lg, day=None):
        url = f"{SITE}{LEAGUES[lg]['code']}/scoreboard" + (f"?dates={day}" if day else "")
        self.left -= 1; self.n += 1
        js = S.get_json(url, timeout=45); time.sleep(0.12)
        return js

    def season_cal(self, lg, s, today):
        """the match days of season s (ESPN's own calendar); the current one is re-read once a day"""
        C = self.lg(lg); k = str(s); cur = C["cal"].get(k)
        fresh = cur and (not cur.get("live") or time.time() - cur.get("at", 0) < 86400)
        if fresh or S.OFFLINE or self.left <= 0: return (cur or {}).get("d", [])
        try:
            anchor = None if s == season_of(lg, today) else (f"{s}0701" if not LEAGUES[lg]["eu"] else f"{s - 1}1101")
            js = self.fetch(lg, anchor)
            d = calendar(js)
            if d: C["cal"][k] = {"d": d, "at": time.time(), "live": s == season_of(lg, today)}
            return d
        except Exception as e:
            self.bad.append(f"{lg} calendar {s}: {e}"); return (cur or {}).get("d", [])

    def days(self, lg, days, today, far=False):
        """events of these days. A day is fetched again if it is recent (3 days back to 7 ahead) or had a game not
        finished; finished days are never fetched again. Days more than a week ahead are read only when far=True (MLS,
        whose unbalanced schedule the season projection needs), once a day."""
        C = self.lg(lg); td = today.strftime("%Y%m%d")
        near_lo = (today - datetime.timedelta(days=3)).strftime("%Y%m%d"); near_hi = (today + datetime.timedelta(days=7)).strftime("%Y%m%d")
        def need(d):
            x = C["days"].get(d)
            if near_lo <= d <= near_hi: return 0
            if d > near_hi and not far: return None
            if x is None: return 2 if d < td else 3
            if d < td: return 1 if any(not r[7] and r[6] != "post" for r in x["ev"]) else None
            return 4 if time.time() - x.get("at", 0) > 86400 else None
        order = sorted([d for d in days if need(d) is not None], key=lambda d: (need(d), -int(d) if d < td else int(d)))
        for d in order:
            if S.OFFLINE or self.left <= 0: break
            try:
                js = self.fetch(lg, d)
                ev = [r for r in (ev_row(e, C["teams"]) for e in js.get("events", [])) if r]
                C["days"][d] = {"ev": ev, "at": time.time()}
            except Exception as e:
                self.bad.append(f"{lg} {d}: {e}")
        out = []
        for d in days:
            out += (C["days"].get(d) or {}).get("ev", [])
        return out

    def save(self):
        if S.OFFLINE: return
        S.dump(self.C, CACHE_FILE)


def standings(lg):
    """ESPN's league table: {team id: {pos, pts, gp, w, d, l, gf, ga, gd, ded, group}}"""
    if S.OFFLINE: return {}
    try: js = S.get_json(f"{STAND}{LEAGUES[lg]['code']}/standings", timeout=45)
    except Exception as e:
        S.STATS["fail"].append(f"standings {lg}: {e}"); return {}
    out = {}
    def walk(n, grp):
        st = (n.get("standings") or {}).get("entries") or []
        for en in st:
            t = str((en.get("team") or {}).get("id")); v = {}
            for x in en.get("stats", []):
                k = x.get("name") or x.get("type")
                if k and k not in v: v[k] = x.get("value")
            out[t] = {"pos": v.get("rank"), "pts": v.get("points"), "gp": v.get("gamesPlayed"), "w": v.get("wins"), "d": v.get("ties"),
                      "l": v.get("losses"), "gf": v.get("pointsFor"), "ga": v.get("pointsAgainst"), "gd": v.get("pointDifferential"),
                      "ded": v.get("deductions"), "group": n.get("name") if grp else None}
        for ch in n.get("children", []) or []: walk(ch, True)
    walk(js, False)
    return out


# ------------------------------------------------------------------ matching openfootball names to ESPN teams
STOP = {"fc", "afc", "cf", "sc", "ac", "as", "ssc", "ss", "us", "ud", "cd", "rc", "rcd", "sd", "ca", "club", "de", "la", "of",
        "1", "fsv", "vfl", "vfb", "tsg", "sv", "bv", "ogc", "osc", "stade", "and", "the", "calcio", "balompie", "futbol",
        "1899", "1846", "1848", "1860", "1900", "1901", "1904", "1907", "1909", "04", "05", "96", "98", "hsc", "ssv", "rb"}


def toks(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    s = s.replace("&", " ").replace("munchen", "munich").replace("koln", "cologne").replace("internazionale", "inter")
    return {w for w in re.split(r"[^a-z0-9]+", s) if w and w not in STOP}


def name_sim(meta, ofname):
    a = toks(ofname); best = 0.0
    for nm in [x for x in meta[:3] if x]:
        b = toks(nm)
        if not a or not b: continue
        j = len(a & b) / len(a | b)
        r = difflib.SequenceMatcher(None, " ".join(sorted(a)), " ".join(sorted(b))).ratio()
        best = max(best, j, 0.8 * r)
    return best


def match_names(E, O, teams):
    """openfootball name -> ESPN id from the fixtures both list (a team plays once per date, so the pairings line up)
    plus name likeness. E: ESPN rows; O: openfootball rows of the same season(s)."""
    from scipy.optimize import linear_sum_assignment
    eids = sorted({r[2] for r in E} | {r[3] for r in E}); names = sorted({r[2] for r in O} | {r[3] for r in O})
    if not eids or not names: return {}, {}
    ei = {t: i for i, t in enumerate(eids)}; ni = {t: i for i, t in enumerate(names)}
    V = np.zeros((len(eids), len(names)))
    byday = {}
    for r in O: byday.setdefault(r[1].replace("-", ""), []).append(r)
    for r in E:
        d0 = (r[1] or "")[:10]
        try: dd = datetime.date.fromisoformat(d0)
        except Exception: continue
        cand = []
        for k in (-1, 0, 1): cand += byday.get((dd + datetime.timedelta(days=k)).strftime("%Y%m%d"), [])
        if not cand: continue
        w = 1.0 / len(cand)
        for o in cand:
            V[ei[r[2]], ni[o[2]]] += w; V[ei[r[3]], ni[o[3]]] += w
    # fixtures per team, to turn votes into a share
    nE = np.array([sum(1 for r in E if t in (r[2], r[3])) for t in eids], float)
    share = V / np.maximum(nE[:, None], 1)
    Sim = np.array([[name_sim(teams.get(t, [t]), n) for n in names] for t in eids])
    score = 2.0 * share + Sim
    rI, cI = linear_sum_assignment(-score)
    mp, conf = {}, {}
    for i, j in zip(rI, cI):
        if score[i, j] < 0.45: continue          # too weak: leave it unmatched rather than guess
        mp[names[j]] = eids[i]; conf[eids[i]] = round(float(score[i, j]), 2)
    return mp, conf


# ------------------------------------------------------------------ model
def elo_run(g, K, hfa, rev, mw):
    """the research Elo (research/soccer_bt.py): pre-match gaps, final ratings, history, last season per team"""
    R = {}; last = {}; X = np.zeros(len(g)); H = {}
    for i, (s, h, a, m, neu, t) in enumerate(zip(g.season, g.home, g.away, g.margin, g.neutral, g.t)):
        for tm in (h, a):
            if tm not in R: R[tm] = 1450.0
            if last.get(tm, s) != s: R[tm] = 1500 + (R[tm] - 1500) * (1 - rev)
            last[tm] = s
        d = R[h] - R[a] + (0 if neu else hfa); X[i] = d
        e = 1 / (1 + 10 ** (-d / 400)); res = 1.0 if m > 0 else 0.0 if m < 0 else 0.5
        mult = 1.0 + mw * math.log(max(abs(m), 1))
        R[h] += K * mult * (res - e); R[a] -= K * mult * (res - e)
        H.setdefault(h, []).append((t, R[h])); H.setdefault(a, []).append((t, R[a]))
    return X, R, H, last


def elo_for(R, last, H, t, season, rev):
    """Elo just before time t: the latest rating, reverted if the team has not played yet this season; 1450 if new"""
    if t is None:
        return {k: (r if last.get(k) == season else 1500 + (r - 1500) * (1 - rev)) for k, r in R.items()}
    out = {}
    for k, hist in H.items():
        prev = [(tt, r) for (tt, r) in hist if tt < t]
        if not prev: continue
        out[k] = prev[-1][1]
    return out


def probs(z, c):
    z = np.asarray(z, float)
    ph = 1 / (1 + np.exp(c - z)); pa = 1 / (1 + np.exp(c + z)); pd_ = np.clip(1 - ph - pa, 1e-6, 1)
    P = np.c_[ph, pd_, pa]; return P / P.sum(axis=1, keepdims=True)


def outcome(m):
    return 0 if m > 0 else 2 if m < 0 else 1


def scores3(P, o):
    o = np.asarray(o, int); n = len(o)
    if not n: return {"n": 0}
    Y = np.eye(3)[o]; cp = np.cumsum(P, axis=1)[:, :2]; cy = np.cumsum(Y, axis=1)[:, :2]
    right = int(np.sum(P.argmax(axis=1) == o))
    return {"n": int(n), "right": right, "pct": round(100 * right / n, 1), "ll": round(float(-np.mean(np.log(P[np.arange(n), o] + 1e-12))), 4),
            "rps": round(float(np.mean(np.sum((cp - cy) ** 2, axis=1) / 2)), 4), "brier": round(float(np.mean(np.sum((P - Y) ** 2, axis=1))), 4)}


# ------------------------------------------------------------------ one league
def build(lg, ES, today):
    L = LEAGUES[lg]; t0 = time.time(); src = {"espn": 0, "openfootball": 0}
    cur = season_of(lg, today)
    # ---- ESPN: this season's days (and MLS's earlier seasons, and any big-five season already in the cache)
    seasons_espn = list(range(MLS_FIRST, cur + 1)) if not L["eu"] else [cur]
    E = []
    for s in seasons_espn:
        days = ES.season_cal(lg, s, today)
        E += [r + [s] for r in ES.days(lg, days, today, far=not L["eu"])]
    if L["eu"]:      # earlier big-five seasons already fetched stay in use (openfootball can run behind)
        C = ES.lg(lg)
        for d, x in C["days"].items():
            dd = datetime.date(int(d[:4]), int(d[4:6]), int(d[6:]))
            s = season_of(lg, dd)
            if s < cur: E += [r + [s] for r in x["ev"]]
    teams = ES.lg(lg)["teams"]
    # de-duplicate by ESPN id (a game can sit on two dates when it moved)
    seen = {}
    for r in E: seen[r[0]] = r
    star = {i for i, m in teams.items() if "all-star" in str(m[0] or "").lower() or "all star" in str(m[0] or "").lower()}
    E = sorted((r for r in seen.values() if "all-star" not in (r[9] or "").lower() and r[2] not in star and r[3] not in star), key=lambda r: r[1] or "")
    # MLS: leave out other competitions' rows if any slipped in; post-season = not the regular season
    def is_post(r):
        if L["eu"]: return False
        sl = (r[9] or "").lower()
        return bool(sl) and "regular" not in sl
    # ---- openfootball: history and this season (big five)
    O = []
    if L["of"]:
        for s in range(OF_FIRST, cur + 1):
            js = of_file(lg, s, refresh=s >= cur - 1)
            if js: O += of_matches(js, s); src["openfootball"] += 1
    # ---- names -> ESPN ids, from this season's fixtures (and last season's if this one has not started)
    mp, conf = {}, {}
    if L["eu"] and O and E:
        for s in (cur, cur - 1):
            Es = [r for r in E if r[-1] == s]; Os = [r for r in O if r[0] == s]
            if len(Es) >= 10 and Os:
                m2, c2 = match_names(Es, Os, teams)
                for k, v in m2.items():
                    if k not in mp and v not in mp.values(): mp[k] = v; conf[v] = c2.get(v)
    # ---- one table of matches
    rows = []; cross = {"both": 0, "agree": 0, "diff": []}
    espn_key = {}
    for r in E:
        if r[2] == r[3]: continue
        s = r[-1]; done = bool(r[7]) and r[4] is not None and r[5] is not None
        espn_key[(s, r[2], r[3])] = r
        rows.append({"id": r[0], "date": r[1], "season": s, "home": r[2], "away": r[3], "hs": r[4] if done else None, "as_": r[5] if done else None,
                     "done": done, "neutral": bool(r[10]), "post": is_post(r), "src": "espn", "state": r[6], "detail": r[8], "tv": r[11], "venue": r[12]})
    of_ids = lambda n: mp.get(n, "of:" + n)
    for (s, d, hn, an, hg, ag) in O:
        h, a = of_ids(hn), of_ids(an)
        r = espn_key.get((s, h, a))
        if r is not None:
            if hg is not None and r[7] and r[4] is not None:
                cross["both"] += 1
                if int(r[4]) == hg and int(r[5]) == ag: cross["agree"] += 1
                elif len(cross["diff"]) < 20: cross["diff"].append(f"{d} {hn} v {an}: openfootball {hg}-{ag}, ESPN {int(r[4])}-{int(r[5])}")
            continue
        if s == cur and (h.startswith("of:") or a.startswith("of:")): continue     # unmatched this season: ESPN only
        if s >= cur and hg is None:
            continue
        rows.append({"id": f"of{s}-{h}-{a}", "date": d + "T15:00Z", "season": s, "home": h, "away": a, "hs": hg, "as_": ag,
                     "done": hg is not None, "neutral": False, "post": False, "src": "openfootball"})
    g = pd.DataFrame(rows)
    if not len(g): raise RuntimeError("no matches")
    g["t"] = (pd.to_datetime(g.date, utc=True, errors="coerce", format="ISO8601") - T0).dt.total_seconds() / 86400.0
    nbad = int(g.t.isna().sum())
    if nbad: S.STATS["fail"].append(f"{lg}: {nbad} matches with unreadable dates")
    g = g[g.t.notna()].sort_values("t", kind="mergesort").reset_index(drop=True)
    g["hs"] = pd.to_numeric(g.hs, errors="coerce"); g["as_"] = pd.to_numeric(g.as_, errors="coerce")
    g["margin"] = g.hs - g.as_
    gd = g[g.done & g.margin.notna()].reset_index(drop=True)
    src["espn"] = int((g.src == "espn").sum()); src["of_rows"] = int((g.src == "openfootball").sum())
    tnow = now_t()
    cs = gd[gd.season == cur]
    up_all = g[(~g.done) & (g.season == cur)]
    in_season = len(cs) > 0 and (float(cs.t.max()) > tnow - 21 or len(up_all[(up_all.t > tnow - 0.2) & (up_all.t < tnow + 21)]) > 0)
    season = cur if (in_season or len(cs)) else cur - 1
    cs = gd[gd.season == season]
    # the league's teams: who plays in it this season (ESPN ids)
    lgames = g[(g.season == season) & (~g.post)]
    ranked = sorted(set(lgames.home) | set(lgames.away))
    ranked = [t for t in ranked if not str(t).startswith("of:")]
    stn = standings(lg)
    if len(stn) >= 10: ranked = [t for t in ranked if t in stn]        # the league's own table decides who is in it
    # ---- ratings
    bp = PRM["bfs"]; ep = PRM["elo"]; a_, b_, c_ = PRM["coef"]; sc = bp["scale"]
    p = {k: bp[k] for k in ("cap", "win_w", "half", "carry", "lam")}
    teams_all = sorted(set(gd.home) | set(gd.away))
    asof = tnow + 0.01 if in_season else float(gd.t.max()) + 0.01
    Rr, hfaR = fit(gd, teams_all, asof, p, season=season)
    XE, ER, EH, Elast = elo_run(gd, ep["K"], ep["home"], ep["revert"], ep["mw"])
    E_now = elo_for(ER, Elast, EH, None, season, ep["revert"])
    def power_from(R, Ed):
        mR = np.mean([R.get(t, 0.0) for t in ranked]); mE = np.mean([Ed.get(t, 1450.0) for t in ranked])
        return {t: (a_ * (R.get(t, 0.0) - mR) + b_ * (Ed.get(t, 1450.0) - mE) / 25.0) / sc for t in ranked}
    P = power_from(Rr, E_now)
    hfa_g = (a_ * hfaR + b_ * ep["home"] / 25.0) / sc
    def p3(h, a, neu=False, Pw=None, hf=None):
        Pw = Pw or P; hf = hfa_g if hf is None else hf
        z = sc * (Pw.get(h, 0.0) - Pw.get(a, 0.0) + (0 if neu else hf))
        return probs([z], c_)[0]
    # ---- walk-forward picks this season (each match from earlier matches only)
    games = []; Pw_all = []; Ow = []
    gi = {i: k for k, i in enumerate(gd.index)}
    for day in sorted(cs.t.floordiv(1).unique()):
        R_d, h_d = fit(gd, teams_all, float(day), p, season=season)
        rows_d = cs[cs.t.floordiv(1) == day]
        for i, r in rows_d.iterrows():
            xe = XE[gi[i]]
            z = a_ * (R_d.get(r.home, 0.0) - R_d.get(r.away, 0.0) + (0 if r.neutral else h_d)) + b_ * xe / 25.0
            pr = probs([z], c_)[0]; o = outcome(r.margin)
            Pw_all.append(pr); Ow.append(o)
            games.append([str(r.id), r1(r.t, 3), r.home, r.away, int(r.hs), int(r.as_), r1(pr[0], 3), r1(pr[1], 3), r1(pr[2], 3), int(bool(r.post)), int(bool(r.neutral))])
    PW = np.array(Pw_all) if Pw_all else np.zeros((0, 3)); OW = np.array(Ow, int)
    tg = np.array([x[1] for x in games]) if games else np.zeros(0)
    acc = {"all": scores3(PW, OW), "d7": scores3(PW[tg > tnow - 7], OW[tg > tnow - 7]) if len(tg) else {"n": 0},
           "d30": scores3(PW[tg > tnow - 30], OW[tg > tnow - 30]) if len(tg) else {"n": 0}}
    # ---- table: results this season (league games), ESPN's official points where it has them
    rec = {t: {"w": 0, "d": 0, "l": 0, "gf": 0, "ga": 0, "res": []} for t in ranked}
    for r in cs[~cs.post].itertuples():
        for tm, gf, ga in ((r.home, r.hs, r.as_), (r.away, r.as_, r.hs)):
            if tm not in rec: continue
            x = rec[tm]; x["gf"] += int(gf); x["ga"] += int(ga)
            k = "w" if gf > ga else "l" if gf < ga else "d"; x[k] += 1; x["res"].append(k.upper())
    off, de = off_def(gd, teams_all, asof, season, p["half"], p["carry"])
    stand_check = {"teams": 0, "agree": 0, "diff": []}
    # ---- weekly Power through the season (the chart on each team's page) and a week ago (rank change)
    start = float(cs.t.min()) if len(cs) else asof
    cks = list(np.arange(start + 7, asof, 7.0)) + [asof]
    hist = {t: [] for t in ranked}; P7 = None
    for ck in cks:
        R_c, _ = fit(gd, teams_all, ck, p, season=season); E_c = elo_for(ER, Elast, EH, ck, season, ep["revert"])
        for t in ranked:
            if t not in E_c: E_c[t] = 1450.0
        Pc = power_from(R_c, E_c)
        day = (T0 + pd.Timedelta(days=float(ck))).strftime("%Y-%m-%d")
        for t in ranked: hist[t].append([day, r1(Pc[t], 2)])
    if len(cks) >= 2:
        R7, _ = fit(gd, teams_all, asof - 7, p, season=season); E7 = elo_for(ER, Elast, EH, asof - 7, season, ep["revert"])
        P7 = power_from(R7, {t: E7.get(t, 1450.0) for t in ranked})
    order = sorted(ranked, key=lambda t: -P[t]); rk = {t: i + 1 for i, t in enumerate(order)}
    rk7 = {t: i + 1 for i, t in enumerate(sorted(ranked, key=lambda t: -P7[t]))} if P7 else None
    # ---- the rest of the season and 10,000 simulations
    played = {(r.home, r.away) for r in cs[~cs.post].itertuples()}
    if L["eu"]:
        rest = [(h, a) for h in ranked for a in ranked if h != a and (h, a) not in played]       # double round robin
        when = {(r.home, r.away): float(r.t) for r in up_all.itertuples()}
        rest = [(when.get(x), x[0], x[1]) for x in rest]
    else:
        rest = [(float(r.t), r.home, r.away) for r in up_all[~up_all.post].itertuples() if r.home in rec and r.away in rec]
    sim = simulate(lg, ranked, rec, stn, rest, p3, P, hfa_g, cs)
    # ---- teams
    TT = {}
    for t in ranked:
        m = teams.get(t, [None] * 6); x = rec[t]; st = stn.get(t, {})
        pts_c = 3 * x["w"] + x["d"]; pts = st.get("pts") if st.get("pts") is not None else pts_c
        if st.get("pts") is not None:
            stand_check["teams"] += 1
            if int(st["pts"]) == pts_c and int(st.get("gp") or 0) == x["w"] + x["d"] + x["l"]: stand_check["agree"] += 1
            elif len(stand_check["diff"]) < 10: stand_check["diff"].append(f"{m[0]}: ESPN {int(st['pts'])} pts in {int(st.get('gp') or 0)}, results {pts_c} in {x['w'] + x['d'] + x['l']}")
        form = "".join(x["res"][-5:]); strk = ""
        if x["res"]:
            k = 1
            while k < len(x["res"]) and x["res"][-k - 1] == x["res"][-1]: k += 1
            strk = f"{x['res'][-1]}{k}"
        TT[t] = {k: v for k, v in {
            "n": m[0], "s": m[1], "ab": m[2], "logo": m[3], "c": m[4], "c2": m[5], "conf": st.get("group"),
            "P": r1(P[t], 2), "rk": rk[t], "rk7": rk7[t] if rk7 else None, "R": r1(Rr.get(t, 0.0), 3), "E": r1(E_now.get(t, 1450.0), 0),
            "off": r1(off.get(t), 2), "def": r1(de.get(t), 2), "w": x["w"], "d": x["d"], "l": x["l"], "gp": x["w"] + x["d"] + x["l"],
            "rec": f"{x['w']}-{x['d']}-{x['l']}", "pts": int(pts), "ded": int(pts_c - pts) if pts_c != pts else None, "gf": x["gf"], "ga": x["ga"], "gd": x["gf"] - x["ga"],
            "pos": int(st["pos"]) if st.get("pos") else None, "form": form, "strk": strk, "l10": form,
            "mov": r1((x["gf"] - x["ga"]) / max(1, x["w"] + x["d"] + x["l"]), 2),
            "hist": hist[t], **sim.get(t, {})}.items() if v is not None}
    # positions from results when ESPN's table is not there
    if not any("pos" in TT[t] for t in ranked):
        for i, t in enumerate(sorted(ranked, key=lambda t: (-TT[t]["pts"], -TT[t]["gd"], -TT[t]["gf"], TT[t]["n"] or ""))): TT[t]["pos"] = i + 1
    nxt = []
    for r in g[(~g.done) & (g.t > tnow - 0.15) & (g.t < tnow + 8)].itertuples():
        if r.home not in P or r.away not in P: continue
        pr = p3(r.home, r.away, bool(r.neutral))
        nxt.append({"id": r.id, "t": r1(r.t, 3), "h": r.home, "a": r.away, "pH": r1(pr[0], 3), "pD": r1(pr[1], 3), "pA": r1(pr[2], 3),
                    "neu": int(bool(r.neutral)), "date": r.date, "state": getattr(r, "state", None) or "pre", "detail": getattr(r, "detail", None),
                    "tv": getattr(r, "tv", None) or None, "venue": getattr(r, "venue", None) or None, "post": int(bool(r.post))})
    rest_out = [[r1(t, 3) if t is not None else None, h, a] for (t, h, a) in sorted(rest, key=lambda x: (x[0] is None, x[0] or 0))]
    out = {"sport": lg, "label": L["n"], "short": L["s"], "unit": "goals", "soccer": 1, "season": season, "slabel": slabel(lg, season),
           "state": "in" if in_season else "off", "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "asof": r1(asof, 3),
           "model": {"s": sc, "c": c_, "hfa": r1(hfa_g, 3), "w": {"a": a_, "b": b_}, "rp": p, "elo": ep, "test": PRM.get("test"), "mls": not L["eu"]},
           "rules": {"top": L["top"], "rel": L["rel"], "po": L["po"], "playoff": L.get("playoff", 0)},
           "teams": TT, "order": order, "games": games, "next": nxt, "rest": rest_out, "acc": acc, "sim": {"n": SIMS if sim else 0},
           "src": {"espn_matches": src["espn"], "openfootball_seasons": src["openfootball"], "openfootball_matches": src["of_rows"],
                   "scores_checked": cross["both"], "scores_agree": cross["agree"], "score_diffs": cross["diff"],
                   "names_matched": len(mp), "table_checked": stand_check["teams"], "table_agree": stand_check["agree"], "table_diffs": stand_check["diff"]}}
    S.dump(out, os.path.join(OUT, f"{lg}.json"))
    a = acc["all"]
    print(f"{lg}: {slabel(lg, season)} ({'in season' if in_season else 'off season'}), {len(cs)} matches this season, {len(ranked)} teams, "
          f"{len(nxt)} coming up, picks {a}, sources: ESPN {src['espn']} matches, openfootball {src['openfootball']} files/{src['of_rows']} matches, "
          f"names matched {len(mp)}, scores checked {cross['both']} (agree {cross['agree']}), table {stand_check['agree']}/{stand_check['teams']} [{time.time() - t0:.1f}s]", flush=True)
    for dline in cross["diff"][:5] + stand_check["diff"][:5]: print("   ", dline)
    return out


def simulate(lg, ranked, rec, stn, rest, p3, P, hfa_g, cs):
    """play the rest of the season SIMS times: expected points, title / top places / relegation (MLS: Supporters'
    Shield and the playoffs). Ties on points are split by goal difference: today's plus what Power expects from the
    remaining matches, with a random spread (an approximation of the real tie-breakers)."""
    L = LEAGUES[lg]
    if not ranked or not rest: return {}
    n = len(ranked); ix = {t: i for i, t in enumerate(ranked)}
    pts0 = np.array([float(stn.get(t, {}).get("pts")) if stn.get(t, {}).get("pts") is not None else 3 * rec[t]["w"] + rec[t]["d"] for t in ranked])
    gd0 = np.array([rec[t]["gf"] - rec[t]["ga"] for t in ranked], float)
    H = np.array([ix[h] for _, h, a in rest]); A = np.array([ix[a] for _, h, a in rest])
    Pr = np.array([p3(h, a) for _, h, a in rest])
    rng = np.random.default_rng(20261214)
    u = rng.random((SIMS, len(rest)))
    hw = u < Pr[:, 0]; dr = (u >= Pr[:, 0]) & (u < Pr[:, 0] + Pr[:, 1])
    pts = np.tile(pts0, (SIMS, 1))
    for k in range(len(rest)):
        pts[:, H[k]] += np.where(hw[:, k], 3, np.where(dr[:, k], 1, 0))
        pts[:, A[k]] += np.where(hw[:, k], 0, np.where(dr[:, k], 1, 3))
    mu = np.zeros(n); cnt = np.zeros(n)
    for (_, h, a) in rest:
        e = P[h] - P[a] + hfa_g; mu[ix[h]] += e; mu[ix[a]] -= e; cnt[ix[h]] += 1; cnt[ix[a]] += 1
    gdf = gd0 + mu + rng.normal(0, 1, (SIMS, n)) * np.sqrt(np.maximum(cnt, 0)) * 1.6
    key = pts * 1000 + gdf                                   # points first, then goal difference
    out = {t: {"xpts": r1(float(pts[:, ix[t]].mean()), 1)} for t in ranked}
    if L["eu"]:
        rank = (-key).argsort(axis=1).argsort(axis=1) + 1  # 1 = top
        for t in ranked:
            r = rank[:, ix[t]]
            out[t].update({"p1": r1(float(np.mean(r == 1)), 4), "ptop": r1(float(np.mean(r <= L["top"])), 4),
                           "prel": r1(float(np.mean(r > n - L["rel"])), 4)})
            if L["po"]: out[t]["ppo"] = r1(float(np.mean(r == n - L["rel"])), 4)
    else:
        rank = (-key).argsort(axis=1).argsort(axis=1) + 1
        grp = {t: stn.get(t, {}).get("group") for t in ranked}
        for t in ranked: out[t]["p1"] = r1(float(np.mean(rank[:, ix[t]] == 1)), 4)     # Supporters' Shield
        for gname in {v for v in grp.values() if v}:
            members = [t for t in ranked if grp[t] == gname]; mi = [ix[t] for t in members]
            sub = key[:, mi]; rr = (-sub).argsort(axis=1).argsort(axis=1) + 1
            for j, t in enumerate(members): out[t]["ppo"] = r1(float(np.mean(rr[:, j] <= L.get("playoff", 9))), 4)
    return out


def main(which=None):
    today = datetime.datetime.now(ET).date()
    ES = Espn(); built = []
    for lg in (which or list(LEAGUES)):
        try: built.append(build(lg, ES, today))
        except Exception as e:
            import traceback; traceback.print_exc(); S.STATS["fail"].append(f"{lg}: {e}")
    ES.save()
    print(f"soccer: {ES.n} ESPN requests ({len(ES.bad)} failed){'; ' + '; '.join(ES.bad[:4]) if ES.bad else ''}; other failures: {S.STATS['fail'][:6]}")
    return built


if __name__ == "__main__":
    main([a for a in sys.argv[1:] if a in LEAGUES] or None)
