"""BFS fantasy rankings for the NBA, NHL and MLB (the NFL has its own, older engine in the main site).

Data: ESPN's public fantasy API (season stats, last-15-day stats, ESPN's projection, ownership, injuries) and ESPN's
own default scoring (points leagues) and categories, read fresh every run so they always match ESPN.

Projection (per game, every stat), tested in research/fantasy_bt.py on seasons it was not fit on:
    rate = (1 - r) * (n*S + k*Pr) / (n + k) + r * L
    S = this season per game (n games), L = last 15 days, Pr = ESPN's projection (last season's rate if ESPN has none)
Points leagues rank by projected points per game and rest-of-season points; category leagues rank by the standard
z-score method: each category's value against the rostered player pool, percentages weighted by attempts (so a 60%
shooter on 2 shots a game counts less than one on 15), turnovers, ERA and WHIP counted against.
MLB before its season: a Marcel-style projection (Tom Tango's simple, well-tested system): the last three seasons
weighted 5/4/3, regressed toward the league average, playing time from the last two seasons; blended 50/50 with
ESPN's projection once ESPN publishes one.
    python -m sports.fantasy [nba nhl mlb]
"""
import os, sys, json, math, datetime
import numpy as np
from . import sources as S

OUT = os.environ.get("BFS_OUT", "data")
HERE = os.path.dirname(os.path.abspath(__file__))
TUNE = json.load(open(os.path.join(HERE, "params.json")))["fantasy"]
GAME = {"nba": "fba", "nhl": "fhl", "mlb": "flb"}

NBA_STATS = {0: "PTS", 1: "BLK", 2: "STL", 3: "AST", 6: "REB", 11: "TO", 13: "FGM", 14: "FGA", 15: "FTM", 16: "FTA", 17: "3PM", 18: "3PA", 40: "MIN"}
NBA_POS = {1: "PG", 2: "SG", 3: "SF", 4: "PF", 5: "C"}
NBA_SLOT = {0: "PG", 1: "SG", 2: "SF", 3: "PF", 4: "C"}
NBA_CATS = [  # 9-cat (ESPN's default leaves out TO: the page offers both)
    {"k": "PTS", "s": 0}, {"k": "REB", "s": 6}, {"k": "AST", "s": 3}, {"k": "STL", "s": 2}, {"k": "BLK", "s": 1}, {"k": "3PM", "s": 17},
    {"k": "FG%", "made": 13, "att": 14}, {"k": "FT%", "made": 15, "att": 16}, {"k": "TO", "s": 11, "rev": True}]

NHL_SK = {13: "G", 14: "A", 15: "+/-", 16: "PTS", 17: "PIM", 18: "PPG", 29: "SOG", 31: "HIT", 32: "BLK", 38: "PPP", 39: "SHP", 27: "ATOI"}
NHL_G = {1: "W", 2: "L", 3: "SA", 4: "GA", 6: "SV", 7: "SO", 9: "OTL", 10: "GAA", 11: "SV%"}
NHL_POS = {1: "C", 2: "LW", 3: "RW", 4: "D", 5: "G"}
NHL_SLOT = {0: "C", 1: "LW", 2: "RW", 4: "D", 5: "G"}
NHL_CATS_SK = [{"k": "G", "s": 13}, {"k": "A", "s": 14}, {"k": "+/-", "s": 15}, {"k": "PIM", "s": 17}, {"k": "PPP", "s": 38}, {"k": "SOG", "s": 29}, {"k": "ATOI", "s": 27, "avg": True}]
NHL_CATS_G = [{"k": "W", "s": 1}, {"k": "GAA", "made": 4, "att": "toi", "rev": True}, {"k": "SV%", "made": 6, "att": 3}]

MLB_BAT = {0: "AB", 1: "H", 5: "HR", 8: "TB", 10: "BB", 20: "R", 21: "RBI", 23: "SB", 27: "K", 16: "PA"}
MLB_PIT = {34: "OUTS", 37: "H", 39: "BB", 45: "ER", 48: "K", 53: "W", 54: "L", 57: "SV", 60: "HD", 33: "GS", 32: "G"}
MLB_POS = {1: "SP", 2: "C", 3: "1B", 4: "2B", 5: "3B", 6: "SS", 7: "LF", 8: "CF", 9: "RF", 10: "DH", 11: "RP"}
MLB_SLOT = {0: "C", 1: "1B", 2: "2B", 3: "3B", 4: "SS", 5: "OF", 11: "DH", 14: "SP", 15: "RP"}
MLB_CATS_BAT = [{"k": "R", "s": 20}, {"k": "HR", "s": 5}, {"k": "RBI", "s": 21}, {"k": "SB", "s": 23}, {"k": "AVG", "made": 1, "att": 0}]
MLB_CATS_PIT = [{"k": "W", "s": 53}, {"k": "SV", "s": 57}, {"k": "K", "s": 48}, {"k": "ERA", "made": 45, "att": 34, "rev": True, "per": 27},
                {"k": "WHIP", "made": "hbb", "att": 34, "rev": True, "per": 3}]
POOL = {"nba": 130, "nhl_sk": 150, "nhl_g": 24, "mlb_bat": 130, "mlb_pit": 95}   # 10-team ESPN default leagues


def r2(x, n=2):
    return None if x is None or (isinstance(x, float) and (math.isnan(x) or math.isinf(x))) else round(float(x), n)


def split(p, key):
    for s in p.get("player", {}).get("stats", []) or []:
        if s.get("id") == key: return {int(k): float(v) for k, v in (s.get("stats") or {}).items()}
    return {}


def zvalues(rows, cats, pool_n, rate_key="rate"):
    """the standard z-score value: per category, (player - pool mean) / pool sd over the best pool_n players by value;
    ratio categories use attempts-weighted impact. Two passes so the pool is the players who would really be rostered."""
    if not rows: return
    pool = rows[:pool_n]
    for _ in range(2):
        for c in cats:
            vals = []
            if "s" in c:
                vals = np.array([r[rate_key].get(c["s"], 0.0) for r in pool])
                mu, sd = vals.mean(), vals.std() or 1.0
                for r in rows:
                    z = (r[rate_key].get(c["s"], 0.0) - mu) / sd
                    r.setdefault("z", {})[c["k"]] = -z if c.get("rev") else z
            else:
                per = c.get("per", 1.0)
                def num(r): return r[rate_key].get(c["made"], 0.0) if not isinstance(c["made"], str) else r[rate_key].get(c["made"], 0.0)
                def den(r): return r[rate_key].get(c["att"], 0.0)
                tm = sum(num(r) for r in pool); ta = sum(den(r) for r in pool)
                lg = tm / ta if ta else 0.0
                imp = lambda r: (num(r) - lg * den(r)) * per          # extra made over a league-average player on the same attempts
                vals = np.array([imp(r) for r in pool]); sd = vals.std() or 1.0; mu = vals.mean()
                for r in rows:
                    z = (imp(r) - mu) / sd
                    r.setdefault("z", {})[c["k"]] = -z if c.get("rev") else z
        for r in rows: r["cv"] = float(sum(r["z"].values()))
        rows.sort(key=lambda r: -r["cv"]); pool = rows[:pool_n]


def blend(S_, n, L, Pr, k, r):
    """per-game projection for one stat (S_ season rate over n games, L last 15 days, Pr prior)"""
    base = (n * S_ + k * Pr) / (n + k)
    return (1 - r) * base + r * (L if L is not None else S_)


def points_of(rate, items):
    return float(sum(rate.get(sid, 0.0) * pts for sid, pts, _ in items))


def team_games(sport):
    """games each team has left this regular season (from data/{sport}.json)"""
    try:
        D = json.load(open(os.path.join(OUT, f"{sport}.json")))
        n = {"nba": 82, "nhl": 82, "mlb": 162}[sport]
        return {t: {"gp": v.get("gp", 0), "left": int(max(n - (v.get("w", 0) + v.get("l", 0) + v.get("t", 0) + (v.get("otl") or 0)), 0)), "ab": v.get("ab")} for t, v in D["teams"].items()}, D.get("state")
    except Exception:
        return {}, None


def build_inseason(sport, season, players, settings, tg):
    game = GAME[sport]; k, rr = TUNE[sport]["k"], TUNE[sport]["r"]
    pts_items = settings["points"]["items"]
    if sport == "nba":
        groups = {"all": (NBA_STATS, NBA_CATS, POOL["nba"], lambda p: True)}
        posmap, slotmap, gp_id = NBA_POS, NBA_SLOT, 42
    else:
        groups = {"sk": (NHL_SK, NHL_CATS_SK, POOL["nhl_sk"], lambda p: p["player"].get("defaultPositionId") != 5),
                  "g": (NHL_G, NHL_CATS_G, POOL["nhl_g"], lambda p: p["player"].get("defaultPositionId") == 5)}
        posmap, slotmap, gp_id = NHL_POS, NHL_SLOT, 34
    out = []
    for gname, (stats, cats, pool_n, keep) in groups.items():
        rows = []
        for p in players:
            if not keep(p): continue
            pl = p["player"]
            cur = split(p, f"00{season}"); l15 = split(p, f"02{season}"); proj = split(p, f"10{season}"); last = split(p, f"00{season-1}")
            gp = cur.get(gp_id) or cur.get(30) or 0.0
            gl = l15.get(gp_id) or l15.get(30) or 0.0
            gpj = proj.get(gp_id) or proj.get(30) or 0.0
            gpl = last.get(gp_id) or last.get(30) or 0.0
            if gp < 1 and gpj < 1: continue
            ids = set(stats) | {sid for sid, _, _ in pts_items} | {13, 14, 15, 16, 3, 4, 6}
            if sport == "nhl" and gname == "g": ids |= {3, 4, 6}
            rate = {}; srate = {}
            AVG = {19, 20, 21} if sport == "nba" else {27, 10, 11}      # stats ESPN keeps as averages, not totals
            for sid in ids:
                avg = sid in AVG
                S_ = (cur.get(sid, 0.0) if avg else cur.get(sid, 0.0) / gp) if gp else 0.0
                L = (l15.get(sid) if avg else l15.get(sid, 0.0) / gl) if gl >= 2 else None
                if gpj >= 1: Pr = proj.get(sid, 0.0) if avg else proj.get(sid, 0.0) / gpj
                elif gpl >= 10: Pr = last.get(sid, 0.0) if avg else last.get(sid, 0.0) / gpl
                else: Pr = None
                if Pr is None: Pr = S_ * 0.85        # no history: a newcomer's start is usually above his true level
                rate[sid] = blend(S_, gp, L, Pr, k, rr)
                srate[sid] = S_
            if sport == "nhl" and gname == "g":
                rate["toi"] = 1.0                    # per game played (GAA = goals against per 60 minutes, ~per game for starters)
            tm = tg.get(str(pl.get("proTeamId")), {})
            avail = (gp + 8.5) / (tm.get("gp", gp) + 10) if tm.get("gp") else 0.85
            fp = points_of(rate, pts_items)
            rows.append({"id": str(pl["id"]), "n": pl.get("fullName"), "tid": str(pl.get("proTeamId")), "tm": tm.get("ab"),
                         "pos": posmap.get(pl.get("defaultPositionId"), "?"), "el": sorted({slotmap[s] for s in pl.get("eligibleSlots", []) if s in slotmap}, key=list(slotmap.values()).index),
                         "inj": None if pl.get("injuryStatus") in (None, "ACTIVE", "NORMAL") else pl.get("injuryStatus"),
                         "own": r2((pl.get("ownership") or {}).get("percentOwned"), 1), "adp": r2((pl.get("ownership") or {}).get("averageDraftPosition"), 1),
                         "gp": int(gp), "grp": gname, "rate": rate, "fp": fp, "fp_s": points_of(srate, pts_items) if gp else None,
                         "fp_l15": points_of({sid: (l15.get(sid, 0.0) / gl if sid not in AVG else l15.get(sid, 0.0)) for sid in ids}, pts_items) if gl >= 2 else None,
                         "fp_e": points_of({sid: proj.get(sid, 0.0) / gpj for sid in ids}, pts_items) if gpj >= 1 else None,
                         "ros": fp * tm.get("left", 0) * min(avail, 1.0) if tm else None, "left": tm.get("left"),
                         "season": {stats[s]: r2(cur.get(s, 0.0) / gp if s not in AVG else cur.get(s), 3 if s in (10, 11, 19, 20, 21) else 2) for s in stats} if gp else {}})
        rows.sort(key=lambda r: -r["fp"])
        zvalues(rows, cats, pool_n)
        out += rows
    return out


TG0 = {}     # team id -> abbreviation for the MLB rows (set in build)


def build_mlb_pre(season, players, settings, proj_players, tg=None):
    """MLB: Marcel-style rates from the last three seasons (5/4/3), regressed toward the league average. Before the
    season: Marcel playing time, blended 50/50 with ESPN's projection if any. During the season (tg given): the current
    season is the first of the three, and playing time is the player's pace over his team's games left."""
    pts_items = settings["points"]["items"]
    rows_b, rows_p = [], []
    # league averages per PA / per out from the last season's regulars
    def tot(p, y): return split(p, f"00{y}")
    lg_b = {}; lg_p = {}; npa = 0; nout = 0
    for p in players:
        s1 = tot(p, season)
        if s1.get(16, 0) >= 200:
            npa += s1[16]
            for sid in MLB_BAT: lg_b[sid] = lg_b.get(sid, 0.0) + s1.get(sid, 0.0)
        if s1.get(34, 0) >= 120:
            nout += s1[34]
            for sid in MLB_PIT: lg_p[sid] = lg_p.get(sid, 0.0) + s1.get(sid, 0.0)
    lg_b = {k: v / npa for k, v in lg_b.items()} if npa else {}
    lg_p = {k: v / nout for k, v in lg_p.items()} if nout else {}
    projd = {str(p["player"]["id"]): split(p, f"10{season+1}") for p in proj_players or []}
    for p in players:
        pl = p["player"]; ys = [tot(p, season), tot(p, season - 1), tot(p, season - 2)]
        pos = MLB_POS.get(pl.get("defaultPositionId"), "?"); pitcher = pos in ("SP", "RP")
        if not pitcher:
            pa = [y.get(16, 0.0) for y in ys]
            if sum(pa) < 100: continue
            wpa = sum(wi * x for wi, x in zip((5, 4, 3), pa))
            rate = {sid: (sum(wi * y.get(sid, 0.0) for wi, y in zip((5, 4, 3), ys)) + 1200 * lg_b.get(sid, 0.0)) / (wpa + 1200) for sid in MLB_BAT}
            ppa = 0.5 * pa[0] + 0.1 * pa[1] + 200
            if tg is not None:
                tm = tg.get(str(pl.get("proTeamId")), {})
                ppa = pa[0] / max(tm.get("gp", 1), 1) * tm.get("left", 0) if tm else 0.0
            tot_ = {sid: rate[sid] * ppa for sid in MLB_BAT}; tot_[16] = ppa
        else:
            outs = [y.get(34, 0.0) for y in ys]
            if sum(outs) < 60: continue
            wo = sum(wi * x for wi, x in zip((5, 4, 3), outs))
            rate = {sid: (sum(wi * y.get(sid, 0.0) for wi, y in zip((5, 4, 3), ys)) + 402 * lg_p.get(sid, 0.0)) / (wo + 402) for sid in MLB_PIT}
            starter = ys[0].get(33, 0) >= 0.5 * max(ys[0].get(32, 1), 1)
            pout = 0.5 * outs[0] + 0.1 * outs[1] + (180 if starter else 75)
            if tg is not None:
                tm = tg.get(str(pl.get("proTeamId")), {})
                pout = outs[0] / max(tm.get("gp", 1), 1) * tm.get("left", 0) if tm else 0.0
            tot_ = {sid: rate[sid] * pout for sid in MLB_PIT}; tot_[34] = pout
            if not starter: tot_[53] = tot_.get(53, 0.0)
        ep = projd.get(str(pl["id"]))
        if ep:
            for sid in list(tot_): tot_[sid] = 0.5 * tot_[sid] + 0.5 * ep.get(sid, tot_[sid])
        if pitcher: tot_["hbb"] = tot_.get(37, 0.0) + tot_.get(39, 0.0)
        row = {"id": str(pl["id"]), "n": pl.get("fullName"), "tid": str(pl.get("proTeamId")), "tm": (tg or TG0).get(str(pl.get("proTeamId")), {}).get("ab"), "pos": pos, "grp": "pit" if pitcher else "bat",
               "el": sorted({MLB_SLOT[s] for s in pl.get("eligibleSlots", []) if s in MLB_SLOT}, key=list(MLB_SLOT.values()).index),
               "inj": None if pl.get("injuryStatus") in (None, "ACTIVE", "NORMAL") else pl.get("injuryStatus"),
               "own": r2((pl.get("ownership") or {}).get("percentOwned"), 1), "adp": r2((pl.get("ownership") or {}).get("averageDraftPosition"), 1),
               "rate": tot_, "fp": points_of(tot_, pts_items), "espn": bool(ep),
               "season": ({"AVG": r2(ys[0].get(1, 0) / ys[0][0], 3) if ys[0].get(0) else None, "HR": ys[0].get(5), "R": ys[0].get(20), "RBI": ys[0].get(21), "SB": ys[0].get(23)} if not pitcher else
                          {"IP": r2(ys[0].get(34, 0) / 3, 1), "ERA": r2(27 * ys[0].get(45, 0) / ys[0][34], 2) if ys[0].get(34) else None,
                           "WHIP": r2(3 * (ys[0].get(37, 0) + ys[0].get(39, 0)) / ys[0][34], 2) if ys[0].get(34) else None, "K": ys[0].get(48), "W": ys[0].get(53), "SV": ys[0].get(57)})}
        (rows_p if pitcher else rows_b).append(row)
    for rows, cats, n in ((rows_b, MLB_CATS_BAT, POOL["mlb_bat"]), (rows_p, MLB_CATS_PIT, POOL["mlb_pit"])):
        rows.sort(key=lambda r: -r["fp"]); zvalues(rows, cats, n)
    return rows_b + rows_p


def build(sport):
    game = GAME[sport]; today = datetime.date.today()
    tg, state = team_games(sport)
    if sport == "mlb":
        season = today.year if today.month >= 3 else today.year - 1
        pre = state != "in"
    else:
        season = today.year + 1 if today.month >= 8 else today.year
        pre = False
    settings = {}
    for key, n in (("points", 2), ("cats", 3)):
        try: settings[key] = S.fantasy_settings(game, season, n)
        except Exception as e:
            S.STATS["fail"].append(f"fantasy settings {sport}: {e}")
            old = os.path.join(OUT, f"{sport}_fantasy.json")
            settings[key] = json.load(open(old))["scoring"][key] if os.path.exists(old) else {"items": []}
    players = S.fantasy_players(game, season, limit=1000 if sport == "mlb" else 800)
    if sport == "mlb": TG0.update(tg)
    if sport == "mlb" and pre:
        nxt = []
        try: nxt = S.fantasy_players(game, season + 1, limit=600)
        except Exception: pass
        has_proj = any(split(p, f"10{season+1}") for p in nxt)
        rows = build_mlb_pre(season, players, settings, nxt if has_proj else None)
        mode = "pre"; label = f"{season+1} draft rankings"
    elif sport == "mlb":
        rows = build_mlb_pre(season, players, settings, None, tg)
        mode = "in"; label = "Rest of season"
    else:
        rows = build_inseason(sport, season, players, settings, tg); mode = "in"; label = "Rest of season"
    for grp in sorted({r["grp"] for r in rows}):
        g = [r for r in rows if r["grp"] == grp]
        for i, r in enumerate(sorted(g, key=lambda r: -r["fp"])): r["rk_p"] = i + 1
        for i, r in enumerate(sorted(g, key=lambda r: -r["cv"])): r["rk_c"] = i + 1
    for i, r in enumerate(sorted(rows, key=lambda r: -r["fp"])): r["rk_pa"] = i + 1
    def clean(r):
        o = {k: v for k, v in r.items() if k not in ("rate", "z")}
        for k in ("fp", "fp_s", "fp_l15", "fp_e", "ros", "cv"):
            if k in o: o[k] = r2(o[k], 1 if k == "ros" else 2)
        o["z"] = {k: r2(v, 2) for k, v in r.get("z", {}).items()}
        return o
    out = {"sport": sport, "season": season, "mode": mode, "label": label, "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"),
           "scoring": settings, "model": {**TUNE.get(sport, {})}, "players": [clean(r) for r in sorted(rows, key=lambda r: r["rk_pa"])]}
    os.makedirs(OUT, exist_ok=True)
    S.dump(out, os.path.join(OUT, f"{sport}_fantasy.json"))
    print(f"{sport} fantasy: {len(rows)} players, {mode}", flush=True)
    return out


if __name__ == "__main__":
    bad = []
    for s in (sys.argv[1:] or ["nba", "nhl", "mlb"]):
        try: build(s)
        except Exception:
            import traceback; traceback.print_exc(); bad.append(s)
    if bad: print("FAILED:", bad); sys.exit(1)
