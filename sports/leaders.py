"""BFS stat leaders and award races for every sport (data/leaders.json).

Leaders: ESPN's league leaders (top 10 in each category) for the NBA, WNBA, NHL, MLB, NFL, college football and college
basketball, and each soccer league's scoring and assist leaders.
Award races:
  - NBA MVP ladder: z(Game Score per game) + w x z(team win %), for players on pace for the NBA's 65-game minimum.
    w comes from research/mvp_bt.py (chosen on 2014-2020, tested on 2021-2026 against the real winners).
  - Every other sport's races come from sports/awards.py (NFL MVP and Defensive Player of the Year, NHL Hart, Art Ross and
    Rocket Richard, WNBA MVP, college basketball Player of the Year, each soccer league's Golden Boot, and the season's
    winners once the votes are in).
    python -m sports.leaders
"""
import os, json, datetime, math
from . import sources as S

OUT = os.environ.get("BFS_OUT", "data")
V3 = {"nba": "basketball/nba", "wnba": "basketball/wnba", "nhl": "hockey/nhl", "mlb": "baseball/mlb", "nfl": "football/nfl",
      "ncaaf": "football/college-football", "ncaam": "basketball/mens-college-basketball"}
SOC = {"epl": "eng.1", "laliga": "esp.1", "bund": "ger.1", "seriea": "ita.1", "ligue1": "fra.1", "mls": "usa.1", "ucl": "uefa.champions"}
HERE = os.path.dirname(os.path.abspath(__file__))


def num(x):
    try: v = float(x); return v if math.isfinite(v) else None
    except Exception: return None


def team_of(x, a, sport=None):
    t = x.get("team") or a.get("team") or {}
    ab = t.get("abbreviation")
    if sport == "nfl": return {"tm": ab, "tid": {"WSH": "WAS", "LAR": "LA"}.get(ab, ab)}   # BFS's NFL team pages are keyed by nflverse abbreviation
    return {"tm": ab, "tid": str(t.get("id") or "") or None}


RATE3 = {"AVG", "OBP", "SLG", "OPS"}; RATE2 = {"ERA", "WHIP"}


def show(v, dv, ab):
    """ESPN's display value, unless it is a whole stat line (MLB gives "179-567, 42 HR, ..."): then the number itself"""
    if dv and len(str(dv)) <= 9: return dv
    if v is None: return dv
    if ab in RATE3: return f"{v:.3f}".lstrip("0") if v < 1 else f"{v:.3f}"
    if ab in RATE2: return f"{v:.2f}"
    return str(int(v)) if float(v).is_integer() else f"{v:.1f}"


def v3_leaders(sport):
    js = S.get_json(f"https://site.api.espn.com/apis/site/v3/sports/{V3[sport]}/leaders", timeout=120)
    L = js.get("leaders")
    cats = L.get("categories") if isinstance(L, dict) else L if isinstance(L, list) else []
    season = (js.get("requestedSeason") or js.get("currentSeason") or {}).get("displayName")
    out = []
    for c in (cats or [])[:18]:
        if sport == "mlb" and c.get("abbreviation") == "OBA": continue   # ESPN's list has no innings minimum (a 1-inning pitcher "leads")
        rows = []
        for x in (c.get("leaders") or [])[:10]:
            a = x.get("athlete") or {}
            if not a.get("id"): continue
            rows.append({"id": str(a["id"]), "n": a.get("displayName"), **team_of(x, a, sport), "pos": (a.get("position") or {}).get("abbreviation"),
                         "v": num(x.get("value")), "dv": show(num(x.get("value")), x.get("displayValue"), c.get("abbreviation"))})
        if rows: out.append({"k": c.get("name"), "n": c.get("displayName") or c.get("name"), "ab": c.get("abbreviation"), "rows": rows})
    return {"season": season, "cats": out}


def soccer_leaders(lg):
    js = S.get_json(f"https://site.api.espn.com/apis/site/v2/sports/soccer/{SOC[lg]}/statistics", timeout=90)
    out = []
    for c in (js.get("stats") or [])[:6]:
        rows = []
        for x in (c.get("leaders") or [])[:10]:
            a = x.get("athlete") or {}
            if not a.get("id"): continue
            st = {s.get("name"): num(s.get("value")) for s in (a.get("statistics") or []) if s.get("name")}
            rows.append({"id": str(a["id"]), "n": a.get("displayName"), **team_of(x, a), "v": num(x.get("value")),
                         "dv": str(int(num(x.get("value")) or 0)) if num(x.get("value")) is not None else x.get("displayValue"),
                         "gp": st.get("appearances"), "g": st.get("totalGoals"), "a": st.get("goalAssists")})
        if rows: out.append({"k": c.get("name"), "n": c.get("displayName") or c.get("name"), "ab": c.get("abbreviation"), "rows": rows})
    return {"season": ((js.get("season") or {}).get("displayName")), "cats": out}


def nba_mvp():
    """the MVP ladder from BFS's NBA data (season averages from data/nba_fantasy.json, records from data/nba.json)"""
    try:
        F = json.load(open(os.path.join(OUT, "nba_fantasy.json"))); D = json.load(open(os.path.join(OUT, "nba.json")))
        R = json.load(open(os.path.join(HERE, "..", "research", "results_mvp.json")))
    except Exception as e:
        S.STATS["fail"].append(f"mvp: {e}"); return None
    if F.get("mode") != "in": return None
    w = R["w"]; T = D["teams"]
    rows = []
    for p in F["players"]:
        s = p.get("season") or {}; t = T.get(str(p.get("tid")))
        if not t or not p.get("gp") or not s.get("PTS"): continue
        tg = max(1, (t.get("w") or 0) + (t.get("l") or 0))
        # Game Score without the offensive/defensive rebound split and fouls (not in the season averages): rebounds at 0.4
        gm = (s.get("PTS", 0) + .4 * s.get("FGM", 0) - .7 * s.get("FGA", 0) - .4 * (s.get("FTA", 0) - s.get("FTM", 0)) + .4 * s.get("REB", 0)
              + s.get("STL", 0) + .7 * s.get("AST", 0) + .7 * s.get("BLK", 0) - s.get("TO", 0))
        missed = tg - p["gp"]; can = 82 - missed >= 65
        rows.append({"id": str(p["id"]), "n": p["n"], "tm": p.get("tm"), "tid": str(p.get("tid")), "gp": p["gp"], "gmsc": gm, "win": (t.get("w") or 0) / tg,
                     "pts": s.get("PTS"), "reb": s.get("REB"), "ast": s.get("AST"), "ok": can, "missed": missed})
    E = [r for r in rows if r["gp"] >= max(5, 0.6 * max(x["gp"] for x in rows))]
    if len(E) < 20: return None
    import statistics as st
    mg, sg_ = st.mean(r["gmsc"] for r in E), st.pstdev(r["gmsc"] for r in E) or 1
    mw, sw = st.mean(r["win"] for r in E), st.pstdev(r["win"] for r in E) or 1
    for r in E: r["idx"] = round((r["gmsc"] - mg) / sg_ + w * (r["win"] - mw) / sw, 3); r["gmsc"] = round(r["gmsc"], 1); r["win"] = round(r["win"], 3)
    top = sorted([r for r in E if r["ok"]], key=lambda r: -r["idx"])[:10]
    out_ = sorted([r for r in E if not r["ok"]], key=lambda r: -r["idx"])[:3]
    for r in top:
        t = T[r["tid"]]; r["line"] = f"{r['pts']:.1f} pts, {r['reb']:.1f} reb, {r['ast']:.1f} ast · team {t.get('w', 0)}-{t.get('l', 0)}"; r["dv"] = f"{r['idx']:+.2f}"
    from .awards import acc
    return {"k": "mvp", "n": "MVP ladder", "season": D.get("slabel"), "rows": top, "score": "BFS score", "final": False,
            "acc": acc(R.get("test"), "MVP", True),
            "note": ("Can no longer reach the NBA's 65-game minimum: " + ", ".join(f"{r['n']} ({r['missed']} games missed)" for r in out_) + ".") if out_ else None,
            "how": f"Game Score (John Hollinger's one-number box score: points, shooting, rebounds, assists, steals, blocks, turnovers) per game as a z-score "
                   f"against this season's regulars, plus {w} × z(team win %). Only players who can still reach the 65-game minimum are ranked. "
                   f"The weight was chosen on 2014-2020."}


def build():
    res = {"at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), "sports": {}}
    try: old = json.load(open(os.path.join(OUT, "leaders.json"))).get("sports", {})
    except Exception: old = {}
    if S.OFFLINE: res["sports"] = old
    else:
        for sp in V3:
            try: res["sports"][sp] = v3_leaders(sp)
            except Exception as e:
                S.STATS["fail"].append(f"leaders {sp}: {e}")
                if sp in old: res["sports"][sp] = old[sp]
        for lg in SOC:
            try: res["sports"][lg] = soccer_leaders(lg)
            except Exception as e:
                S.STATS["fail"].append(f"leaders {lg}: {e}")
                if lg in old: res["sports"][lg] = old[lg]
    m = nba_mvp()
    if m: res["sports"].setdefault("nba", {"cats": []})["awards"] = [m]
    elif "awards" in (old.get("nba") or {}): res["sports"].setdefault("nba", {"cats": []})["awards"] = old["nba"]["awards"]
    from . import awards
    awards.add(res)
    S.dump(res, os.path.join(OUT, "leaders.json"))
    print("leaders:", {k: (len(v.get("cats", [])), len(v.get("awards", []))) for k, v in res["sports"].items()}, "failures:", S.STATS["fail"][:6])
    from . import advanced
    try: advanced.build()
    except Exception as e: print("advanced stats failed:", e)


if __name__ == "__main__":
    build()
