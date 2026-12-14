"""Pythagorean exponent per sport: expected win% = PF^x / (PF^x + PA^x), with x chosen to fit whole regular seasons
(training years 2014-2020 only).  python research/pyth.py  -> prints x per sport (stored in sports/params.json)"""
import os, sys, json
import numpy as np
from scipy.optimize import minimize_scalar
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports.games import from_sdv, from_nflverse

out = {}
for sport in sys.argv[1:] or ["nba", "nhl", "mlb", "ncaaf", "ncaam", "nfl"]:
    g = from_nflverse(2026) if sport == "nfl" else from_sdv(sport, 2021 if sport not in ("ncaaf", "mlb", "wnba") else 2020 if sport != "wnba" else 2021)
    g = g[g.done & ~g.post & g.season.between(2014, 2021)]
    rows = []
    for s in sorted(set(g.season)):
        gs = g[g.season == s]; T = {}
        for h, a, hs, as_ in zip(gs.home, gs.away, gs.hs, gs.as_):
            for t, f, ag in ((h, hs, as_), (a, as_, hs)):
                d = T.setdefault(t, [0, 0.0, 0.0, 0.0]); d[0] += 1; d[1] += (f > ag) + .5 * (f == ag); d[2] += f; d[3] += ag
        minn = {"nfl": 14, "ncaaf": 9, "ncaam": 20, "wnba": 20}.get(sport, 50)
        rows += [(v[1] / v[0], v[2], v[3]) for v in T.values() if v[0] >= minn]
    W, PF, PA = np.array(rows).T
    f = lambda x: np.mean((PF ** x / (PF ** x + PA ** x) - W) ** 2)
    x = minimize_scalar(f, bounds=(0.5, 30), method="bounded").x
    out[sport] = round(float(x), 2)
    print(f"{sport}: exponent {x:.2f}  (RMSE {np.sqrt(f(x))*100:.2f} win-% points over {len(W)} team seasons)", flush=True)
print(json.dumps(out))
