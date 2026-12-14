"""BFS soccer Power backtest: win, draw and loss chances for the big five European leagues, tested on seasons never used
to choose anything.

Data: openfootball's football.json (public domain; every Premier League, La Liga, Bundesliga, Serie A and Ligue 1 match
with its score). Walk-forward: every match is predicted from the matches before its date only.
Methods:
  - Base rates: the training seasons' share of home wins, draws and away wins (every match gets the same chances)
  - Elo: a soccer Elo (draws count as half a win; K, home edge, season reversion and the margin weight tuned on training)
  - BFS rating: sports/ratings.py on goal margins (blowout cap, recency, carry-over, ridge), settings tuned on training
  - BFS final: the BFS rating and the Elo gap combined by an ordered logistic model (weights kept positive):
        z = a*rating gap + b*Elo gap/25, P(home win) = 1/(1+e^(c-z)), P(away win) = 1/(1+e^(c+z)), P(draw) = the rest
Scores on the TEST seasons: 3-way log loss, ranked probability score (RPS, the usual soccer score), Brier, and how often
the most likely result happened.
    OPENFOOTBALL=/path/to/football.json python research/soccer_bt.py     (writes research/results_soccer.json)
"""
import os, sys, json, math, time
import numpy as np, pandas as pd
from scipy.optimize import minimize
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports.ratings import fit
from bt_power import walk, m_bfs

OF = os.environ.get("OPENFOOTBALL", "football.json")
T0 = pd.Timestamp("2000-01-01", tz="UTC")
LEAGUES = {"eng.1": "en.1", "esp.1": "es.1", "ger.1": "de.1", "ita.1": "it.1", "fra.1": "fr.1"}
TRAIN = list(range(2013, 2020)); TEST = list(range(2021, 2026))      # season = the year it ends (2024-25 = 2025)


def load(lg):
    rows = []
    for d in sorted(os.listdir(OF)):
        if len(d) != 7 or d[4] != "-": continue
        f = os.path.join(OF, d, LEAGUES[lg] + ".json")
        if not os.path.exists(f): continue
        s = 2000 + int(d[5:])
        for m in json.load(open(f))["matches"]:
            sc = m.get("score") or {}
            ft = sc.get("ft") if isinstance(sc, dict) else None
            if not ft: continue
            rows.append((s, m["date"], m["team1"], m["team2"], int(ft[0]), int(ft[1])))
    g = pd.DataFrame(rows, columns=["season", "date", "home", "away", "hg", "ag"])
    g["t"] = (pd.to_datetime(g.date + "T15:00:00Z", utc=True) - T0).dt.total_seconds() / 86400.0
    g["margin"] = (g.hg - g.ag).astype(float); g["neutral"] = False; g["post"] = False
    return g.sort_values("t", kind="mergesort").reset_index(drop=True)


def elo(g, K, hfa, rev, mw):
    """soccer Elo: result 1 / 0.5 / 0; mw = how much a bigger goal margin multiplies the update (0 = none)"""
    R = {}; last = {}; X = np.zeros(len(g))
    for i, (s, h, a, m) in enumerate(zip(g.season, g.home, g.away, g.margin)):
        for t in (h, a):
            if t not in R: R[t] = 1450.0                  # promoted teams start below average
            if last.get(t, s) != s: R[t] = 1500 + (R[t] - 1500) * (1 - rev)
            last[t] = s
        d = R[h] - R[a] + hfa; X[i] = d
        e = 1 / (1 + 10 ** (-d / 400)); res = 1.0 if m > 0 else 0.0 if m < 0 else 0.5
        mult = 1.0 + mw * math.log(max(abs(m), 1))
        R[h] += K * mult * (res - e); R[a] -= K * mult * (res - e)
    return X


def outcome(y_m):
    return np.where(y_m > 0, 0, np.where(y_m < 0, 2, 1))       # 0 home win, 1 draw, 2 away win


def probs(z, c):
    ph = 1 / (1 + np.exp(c - z)); pa = 1 / (1 + np.exp(c + z)); pd_ = np.clip(1 - ph - pa, 1e-6, 1)
    P = np.c_[ph, pd_, pa]; return P / P.sum(axis=1, keepdims=True)


def ll(P, o):
    return float(-np.mean(np.log(P[np.arange(len(o)), o] + 1e-12)))


def scores(P, o):
    Y = np.eye(3)[o]; cp = np.cumsum(P, axis=1)[:, :2]; cy = np.cumsum(Y, axis=1)[:, :2]
    return {"logloss": ll(P, o), "rps": float(np.mean(np.sum((cp - cy) ** 2, axis=1) / 2)), "brier": float(np.mean(np.sum((P - Y) ** 2, axis=1))),
            "picked": float(np.mean(P.argmax(axis=1) == o)), "games": int(len(o)), "draws_pred": float(P[:, 1].mean()), "draws_real": float(np.mean(o == 1))}


def fit_ord(F, o):
    """ordered logit with non-negative weights: returns (weights, c)"""
    k = F.shape[1]
    def f(th):
        w = np.abs(th[:k]); return ll(probs(F @ w, abs(th[k])), o)
    r = minimize(f, np.r_[np.full(k, 0.3), 0.3], method="Nelder-Mead", options={"maxiter": 4000, "xatol": 1e-5, "fatol": 1e-7})
    return np.abs(r.x[:k]), abs(r.x[k])


if __name__ == "__main__":
    t0 = time.time()
    G = {lg: load(lg) for lg in LEAGUES}
    for lg, g in G.items(): print(lg, len(g), "matches", sorted(set(g.season))[:1], "-", sorted(set(g.season))[-1], flush=True)
    seasons = sorted(set(TRAIN + TEST + [2020]))
    def stack(fn):
        Xs, Os, S = [], [], []
        for lg, g in G.items():
            X = fn(lg, g); Xs.append(X); Os.append(outcome(g.margin.to_numpy())); S.append(g.season.to_numpy())
        return np.concatenate(Xs), np.concatenate(Os), np.concatenate(S)
    # ---- base rates
    _, O, S = stack(lambda lg, g: np.zeros(len(g)))
    tr = np.isin(S, TRAIN); te = np.isin(S, TEST)
    br = np.bincount(O[tr], minlength=3) / tr.sum()
    res = {"train": [TRAIN[0], TRAIN[-1]], "test": [TEST[0], TEST[-1]], "leagues": list(LEAGUES), "methods": {}}
    res["methods"]["Base rates"] = scores(np.tile(br, (te.sum(), 1)), O[te])
    print("base rates", br.round(3), res["methods"]["Base rates"], flush=True)
    # ---- Elo
    best = None
    for K in (8, 10, 12, 15, 20):
        for hfa in (50, 60, 70, 80):
            for rev in (0.05, 0.1, 0.2, 0.3):
                for mw in (0.5, 1.0, 1.5, 2.0):
                    X, O, S = stack(lambda lg, g: elo(g, K, hfa, rev, mw))
                    w, c = fit_ord(np.c_[X[tr] / 25.0], O[tr]); l_ = ll(probs((X[tr] / 25.0) * w[0], c), O[tr])
                    if best is None or l_ < best[0]: best = (l_, K, hfa, rev, mw)
    _, K, hfa, rev, mw = best
    XE, O, S = stack(lambda lg, g: elo(g, K, hfa, rev, mw))
    w, c = fit_ord(np.c_[XE[tr] / 25.0], O[tr])
    res["methods"]["Elo"] = {**scores(probs((XE[te] / 25.0) * w[0], c), O[te]), "params": {"K": K, "home": hfa, "revert": rev, "mw": mw}}
    print("Elo", res["methods"]["Elo"], f"[{time.time()-t0:.0f}s]", flush=True)
    # ---- BFS rating: coordinate search on the training seasons
    # (a first run with narrower grids ended at their edges: cap 5, half 600, carry .75, so the grids now reach further)
    p = dict(cap=5.0, win_w=0.0, half=600.0, carry=0.75, lam=4.0)
    grid = {"cap": [2.5, 3.5, 5.0, 8.0, 50.0], "win_w": [0.0, 0.1, 0.2], "half": [300, 600, 1000, 2000, 5000], "carry": [.6, .75, .85, .95], "lam": [2, 4, 8, 16]}
    def runX(pp, seas):
        out = []
        for lg, g in G.items():
            X, _ = walk(g, seas, m_bfs(g, pp)); out.append(X)
        return np.concatenate(out)
    def loss(pp):
        X = runX(pp, TRAIN); m = tr & ~np.isnan(X)
        w_, c_ = fit_ord(np.c_[X[m]], O[m]); return ll(probs(X[m] * w_[0], c_), O[m])
    bestl = loss(p)
    for _ in range(2):
        for k, vals in grid.items():
            for v in vals:
                q = dict(p); q[k] = v; l_ = loss(q)
                if l_ < bestl - 1e-5: bestl, p = l_, q
            print(f"  tuning {k} -> {p[k]} (train log loss {bestl:.4f}) [{time.time()-t0:.0f}s]", flush=True)
    X = runX(p, seasons)
    m_tr = tr & ~np.isnan(X); m_te = te & ~np.isnan(X)
    w1, c1 = fit_ord(np.c_[X[m_tr]], O[m_tr])
    res["methods"]["BFS rating"] = {**scores(probs(X[m_te] * w1[0], c1), O[m_te]), "params": {k: round(float(v), 4) for k, v in p.items()}, "scale": round(float(w1[0]), 4)}
    print("BFS rating", res["methods"]["BFS rating"], flush=True)
    # ---- BFS final: rating + Elo
    F = np.c_[X, XE / 25.0]; ok = ~np.isnan(F).any(axis=1)
    wF, cF = fit_ord(F[tr & ok], O[tr & ok])
    res["methods"]["BFS Power (rating + Elo)"] = {**scores(probs(F[te & ok] @ wF, cF), O[te & ok]), "coef": [round(float(x), 5) for x in wF] + [round(float(cF), 5)]}
    print("BFS final", res["methods"]["BFS Power (rating + Elo)"], flush=True)
    res["bfs"] = {**{k: round(float(v), 4) for k, v in p.items()}, "scale": round(float(w1[0]), 4)}
    res["elo"] = {"K": K, "home": hfa, "revert": rev, "mw": mw}
    res["coef"] = res["methods"]["BFS Power (rating + Elo)"]["coef"]
    json.dump(res, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_soccer.json"), "w"), indent=1)
    print("done", f"{time.time()-t0:.0f}s")
