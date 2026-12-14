"""NFL: does adding the betting market make BFS more accurate? Train 2010-2018, test 2019-2025 (never used to fit).
  X  = BFS rating gap, Xe = Elo gap, rest = rest-day difference (the current BFS NFL model)
  S  = the game's own closing spread (nflverse spread_line, + = home favored), when there is one
  Xm = the "market rating" gap: a ridge regression of earlier games' closing spreads on the two teams (same recency
       weighting as BFS), i.e. what the market has said about each team lately; available for any future game
Writes the chosen NFL coefficients into sports/params.json ("market").
    python research/nfl_market.py"""
import os, sys, json
import numpy as np
from scipy.optimize import minimize
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from bt_power import load, SPLIT, walk, m_bfs, elo_run, situ, scores
from sports.ratings import fit

HERE = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(os.path.join(HERE, "..", "sports", "params.json")))
p = P["nfl"]; bp = p["bfs"]; ep = p["elo"]
g = load("nfl"); tr, te = list(SPLIT["nfl"][0]), list(SPLIT["nfl"][1])
y = (g.margin > 0).astype(float).to_numpy(); ok = (g.margin != 0).to_numpy()
istr = g.season.isin(tr).to_numpy() & ok; iste = g.season.isin(te).to_numpy() & ok
X, _ = walk(g, tr + te, m_bfs(g, bp))
Xe = elo_run(g, ep["K"], ep["home"], ep["revert"], ep["mov"])
Xe = Xe[0] if isinstance(Xe, tuple) else Xe
R = situ(g, "nfl")
S = g.spread.to_numpy(float)
# market rating from earlier games' spreads (no cap, no win bonus)
gm = g.copy(); gm["margin"] = gm["spread"]; gm = gm[gm.margin.notna()].reset_index(drop=True)
teams = sorted(set(g.home) | set(g.away))
best = None
for half in (45, 90, 150, 400):
    for carry in (.3, .6, .9):
        for lam in (.5, 2, 8):
            mp = dict(cap=1e6, win_w=0.0, half=half, carry=carry, lam=lam)
            Xm, _ = walk(g, tr + te, lambda s, d: fit(gm, teams, d, mp, season=s))
            # how well the market rating predicts the closing spread of the next game (train seasons)
            m = istr & ~np.isnan(S) & ~np.isnan(Xm)
            err = float(np.mean((Xm[m] - S[m]) ** 2))
            if best is None or err < best[0]: best = (err, mp, Xm)
err, mp, Xm = best
print("market rating settings", mp, "RMSE vs next closing spread on train:", round(err ** .5, 2), flush=True)

def fitlog(F, yy, nonneg):
    k = F.shape[1]
    def f(th):
        z = F @ th[:k] + th[k]; q = 1 / (1 + np.exp(-z))
        return -np.mean(yy * np.log(q + 1e-12) + (1 - yy) * np.log(1 - q + 1e-12))
    b = [(0, None) if i in nonneg else (None, None) for i in range(k)] + [(None, None)]
    return minimize(f, np.r_[np.full(k, .05), 0], method="L-BFGS-B", bounds=b).x

def run(name, cols, nonneg, rows):
    F = np.c_[tuple(cols)]; m = ~np.isnan(F).any(axis=1)
    th = fitlog(F[istr & m & rows], y[istr & m & rows], nonneg)
    mt = iste & m & rows; q = 1 / (1 + np.exp(-(F[mt] @ th[:-1] + th[-1])))
    r = scores(q, y[mt]); print(f"{name:42s} logloss {r['logloss']:.4f} picked {r['picked']:.4f} games {r['games']}  coef {np.round(th, 4)}", flush=True)
    return th, r

has = ~np.isnan(S); allr = np.ones(len(g), bool)
out = {}
out["BFS (current)"] = run("BFS (rating + Elo + rest)", [X, Xe / 25, R[:, 0]], {0, 1}, has)
out["Vegas"] = run("Vegas closing spread alone", [S], {0}, has)
out["BFS + spread"] = run("BFS + closing spread", [X, Xe / 25, R[:, 0], S], {0, 1, 3}, has)
out["BFS + market rating"] = run("BFS + market rating (no game spread)", [X, Xe / 25, R[:, 0], Xm], {0, 1, 3}, has)
out["Market rating alone"] = run("market rating alone", [Xm], {0}, has)
th_s, r_s = out["BFS + spread"]; th_m, r_m = out["BFS + market rating"]
P["nfl"]["market"] = {"rating": mp, "with_spread": [round(float(x), 5) for x in th_s], "with_rating": [round(float(x), 5) for x in th_m],
                      "test": {k: v[1] for k, v in out.items()}, "train": [tr[0], tr[-1]], "seasons": [te[0], te[-1]]}
json.dump(P, open(os.path.join(HERE, "..", "sports", "params.json"), "w"), indent=1)
print("saved")
