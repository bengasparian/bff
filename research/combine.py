"""Final BFS power model per sport, from the tuned pieces in results_power.json:
X  = BFS ridge rating gap (tuned params), Xe = tuned Elo gap, situ = rest features.
P(home) = sigmoid(a*X + b*Xe/25 + c.situ + d), fit on the TRAINING seasons with a, b >= 0 (both ratings must count
the right way round, so the single BFS Power number is well defined), then scored on the TEST seasons, alongside the
other methods. Writes sports/params.json (adds the Pythagorean exponents and the fantasy settings already there).
    python research/combine.py [sport ...]"""
import os, sys, json
import numpy as np
from scipy.optimize import minimize
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from bt_power import load, SPLIT, walk, m_bfs, elo_run, elo_ratings_at, situ, scores, rank_acc

HERE = os.path.dirname(os.path.abspath(__file__))
R = json.load(open(os.path.join(HERE, "results_power.json")))
PF = os.path.join(HERE, "..", "sports", "params.json")
P = json.load(open(PF))
PYTH = {"nba": 14.23, "nhl": 2.19, "mlb": 1.78, "ncaaf": 2.22, "ncaam": 8.11, "nfl": 2.82, "wnba": 11.39}   # research/pyth.py

def fit_nn(F, y, w=None):
    k = F.shape[1]
    def f(th):
        z = F @ th[:k] + th[k]; p = 1 / (1 + np.exp(-z))
        ll = -np.mean(y * np.log(p + 1e-12) + (1 - y) * np.log(1 - p + 1e-12))
        return ll + 1e-6 * np.sum(th[:k] ** 2)
    bounds = [(1e-3, None), (0.0, None)] + [(None, None)] * (k - 2) + [(None, None)]
    th = minimize(f, np.r_[0.1, 0.05, np.zeros(k - 2), 0.0], method="L-BFGS-B", bounds=bounds).x
    return th

for sport in sys.argv[1:] or [s for s in ["nba", "nhl", "mlb", "ncaaf", "ncaam", "nfl"] if s in R]:
    r = R[sport]; bp = r["methods"]["BFS"]["params"]; ep = r["methods"]["Elo"]["params"]
    g = load(sport); tr, te = SPLIT[sport]
    tr = [s for s in tr if s in set(g.season)]; te = [s for s in te if s in set(g.season)]
    y = (g.margin > 0).astype(float).to_numpy(); ok = (g.margin != 0).to_numpy()
    istr = g.season.isin(tr).to_numpy() & ok; iste = g.season.isin(te).to_numpy() & ok
    X, CK = walk(g, tr + te, m_bfs(g, bp))
    Xe = elo_run(g, ep["K"], ep["home"], ep["revert"], ep["mov"])
    F = np.c_[X, Xe / 25.0, situ(g, sport)]; okf = ~np.isnan(F).any(axis=1)
    th = fit_nn(F[istr & okf], y[istr & okf])
    k = F.shape[1]; a, b = th[0], th[1]
    m4 = iste & okf
    p = 1 / (1 + np.exp(-(F[m4] @ th[:k] + th[k])))
    fbs = set(g.home[g.get("fbs_h", np.zeros(len(g), bool)).astype(bool)]) if sport == "ncaaf" else None
    CKe = [(s, d, elo_ratings_at(g, ep["K"], ep["home"], ep["revert"], ep["mov"], s, d)) for (s, d, _) in CK if s in te]
    CKc = [(s, d, {t: a * Rr[t] + b * (E.get(t, 1500) - 1500) / 25.0 for t in Rr}) for (s, d, Rr), (_, _, E) in zip([c for c in CK if c[0] in te], CKe)]
    res = {**scores(p, y[m4]), "rank_acc": rank_acc(g, CKc, fbs)}
    r["methods"]["BFS Power (final)"] = {**res, "coef": [round(float(x), 5) for x in th]}
    print(sport, "final:", {k_: (round(v, 4) if isinstance(v, float) else v) for k_, v in res.items()}, "coef", np.round(th, 4), flush=True)
    for name, v in r["methods"].items():
        print(f"   {name:28s} logloss {v.get('logloss', float('nan')):.4f}  picked {v.get('picked', float('nan')):.4f}  rank_acc {v.get('rank_acc') if v.get('rank_acc') is None else round(v['rank_acc'], 4)}")
    test = {name: {k_: (round(v[k_], 4) if isinstance(v.get(k_), float) else v.get(k_)) for k_ in ("logloss", "brier", "picked", "games", "rank_acc") if k_ in v}
            for name, v in r["methods"].items() if name not in ("BFS", "BFS (ratings + Elo + rest)")}
    P[sport] = {"bfs": {k_: bp[k_] for k_ in ("cap", "win_w", "half", "carry", "lam", "scale")}, "elo": {"K": ep["K"], "home": ep["home"], "revert": ep["revert"], "mov": ep["mov"]},
                "coef": [round(float(x), 5) for x in th], "pyth": PYTH[sport], "test": {"seasons": r["test"], "train": r["train"], "methods": test}}
    json.dump(R, open(os.path.join(HERE, "results_power.json"), "w"), indent=1)
    json.dump(P, open(PF, "w"), indent=1)
