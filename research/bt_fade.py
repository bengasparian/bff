"""Does last season stop mattering by ~30% of a season? Walk-forward test of BFS's ratings (sports/ratings.py) with last
season's games faded out as this season fills in: carry x max(0, 1 - progress / F), progress = share of this season's games
already played. F = 0.3 (gone by 30% of the season) and F = 0.5 against today's fixed carry. Scored on the test seasons by
log loss (lower is better), overall and on games after 30% of each season.
    BFS_HIST=/home/claude/work/hist python research/bt_fade.py nba nfl nhl mlb   (writes research/results_fade.json)"""
import os, sys, json
import numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import bt_power as BP
from sports.ratings import fit, PARAMS
out = {}
for sport in sys.argv[1:] or ["nba", "nfl", "nhl", "mlb"]:
    g = BP.load(sport); tr, te = BP.SPLIT[sport]; teams = sorted(set(g.home) | set(g.away)); p0 = dict(PARAMS[sport])
    tot = g.groupby("season").size().to_dict()
    def run(F):
        def rate(s, d):
            p = dict(p0)
            if F:
                prog = (g[(g.season == s) & (g.t < d)].shape[0]) / max(1, tot.get(s, 1)); p["carry"] = p0["carry"] * max(0.0, 1 - prog / F)
            return fit(g, teams, d, p, season=s)
        X, _ = BP.walk(g, list(tr) + list(te), rate); return X
    g = g.sort_values("t").reset_index(drop=True); y = (g.margin > 0).astype(float).to_numpy()
    prog = g.groupby("season").cumcount().to_numpy() / g.season.map(tot).to_numpy(); tem = g.season.isin(te).to_numpy(); trm = g.season.isin(tr).to_numpy()
    res = {}
    for F in (None, .3, .5):
        X = run(F); ok = ~np.isnan(X)
        sc = BP.logit_fit(X[ok & trm], y[ok & trm])
        p = np.clip(1 / (1 + np.exp(-sc * X)), 1e-6, 1 - 1e-6)
        ll = lambda m: float(-np.mean(y[m] * np.log(p[m]) + (1 - y[m]) * np.log(1 - p[m])))
        res[str(F)] = {"test_logloss": ll(ok & tem), "test_after30": ll(ok & tem & (prog >= .3)), "test_before30": ll(ok & tem & (prog < .3))}
        print(sport, F, res[str(F)], flush=True)
    out[sport] = res
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_fade.json"), "w"), indent=1)
