"""NHL: shots on goal predict future results better than goals do over short spans (goals carry a lot of shooting and
goaltending luck). Does a shot-based rating add accuracy to BFS Power? Train 2015-2020, test 2022-2026.
  Xs = a ridge rating of each game's shots-on-goal margin (home minus away), same recency weighting as BFS
Writes the NHL coefficients into sports/params.json ("shots") if it helps on the test seasons.
    python research/nhl_shots.py"""
import os, sys, json
import numpy as np, pandas as pd
from scipy.optimize import minimize
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from bt_power import load, walk, m_bfs, elo_run, situ, scores
from sports.ratings import fit
from sports.teams import NHL_ABBR

H = os.environ.get("BFS_HIST", "/home/claude/work/hist"); HERE = os.path.dirname(os.path.abspath(__file__))
P = json.load(open(os.path.join(HERE, "..", "sports", "params.json")))
p = P["nhl"]; bp = p["bfs"]; ep = p["elo"]
g = load("nhl")
g = g[g.season >= 2014].reset_index(drop=True)
# shots margin per game from the team box scores (matched by date and the two teams)
rows = []
for y in range(2014, 2027):
    f = f"{H}/nhl_team_boxscores_team_box_{y}.parquet"
    if not os.path.exists(f): continue
    d = pd.read_parquet(f); d = d[d.game_id.astype(str).str[4:6].isin(["02", "03"])]
    hb = d[d.home_away == "home"][["game_id", "team_abbrev", "shots_on_goal", "game_date"]]
    ab = d[d.home_away == "away"][["game_id", "team_abbrev", "shots_on_goal"]]
    m = hb.merge(ab, on="game_id", suffixes=("_h", "_a"))
    rows.append(pd.DataFrame({"date": pd.to_datetime(m.game_date).dt.strftime("%Y-%m-%d"), "h": m.team_abbrev_h.map(NHL_ABBR), "a": m.team_abbrev_a.map(NHL_ABBR),
                              "sd": m.shots_on_goal_h.astype(float) - m.shots_on_goal_a.astype(float)}))
SB = pd.concat(rows); key = {(r.date, r.h, r.a): r.sd for r in SB.itertuples()}
# bt_power's NHL loader uses the NHL's abbreviations; map to ESPN ids like the box scores
hh = g.home.map(lambda x: NHL_ABBR.get(x, x)); aa = g.away.map(lambda x: NHL_ABBR.get(x, x))
dates = (pd.Timestamp("2000-01-01", tz="UTC") + pd.to_timedelta(g.t, unit="D")).dt.tz_convert("America/New_York").dt.strftime("%Y-%m-%d")
dates_m1 = (pd.Timestamp("2000-01-01", tz="UTC") + pd.to_timedelta(g.t, unit="D")).dt.tz_convert("UTC").dt.strftime("%Y-%m-%d")
g["sd"] = [key.get((d1, h, a), key.get((d2, h, a), np.nan)) for d1, d2, h, a in zip(dates, dates_m1, hh, aa)]
print("games", len(g), "with shots", int(g.sd.notna().sum()), flush=True)
tr, te = list(range(2015, 2021)), list(range(2022, 2027))
y = (g.margin > 0).astype(float).to_numpy(); ok = (g.margin != 0).to_numpy()
istr = g.season.isin(tr).to_numpy() & ok; iste = g.season.isin(te).to_numpy() & ok
X, _ = walk(g, tr + te, m_bfs(g, bp))
Xe = elo_run(g, ep["K"], ep["home"], ep["revert"], ep["mov"]); Xe = Xe[0] if isinstance(Xe, tuple) else Xe
R = situ(g, "nhl")
gs = g[g.sd.notna()].copy(); gs["margin"] = gs.sd; gs = gs.reset_index(drop=True)
teams = sorted(set(g.home) | set(g.away))
def fitlog(F, yy, nonneg):
    k = F.shape[1]
    def f(th):
        z = F @ th[:k] + th[k]; q = 1 / (1 + np.exp(-z))
        return -np.mean(yy * np.log(q + 1e-12) + (1 - yy) * np.log(1 - q + 1e-12))
    return minimize(f, np.r_[np.full(k, .05), 0], method="L-BFGS-B", bounds=[(0, None) if i in nonneg else (None, None) for i in range(k)] + [(None, None)]).x
def run(name, F, nonneg, split_tr=istr, split_te=iste):
    m = ~np.isnan(F).any(axis=1); th = fitlog(F[split_tr & m], y[split_tr & m], nonneg)
    q = 1 / (1 + np.exp(-(F[split_te & m] @ th[:-1] + th[-1]))); r = scores(q, y[split_te & m])
    print(f"{name:40s} logloss {r['logloss']:.4f} picked {r['picked']:.4f} games {r['games']} coef {np.round(th, 4)}", flush=True); return th, r
base = run("BFS (rating + Elo + rest)", np.c_[X, Xe / 25, R], {0, 1})
best = None
for half in (45, 90, 150, 400):
    for carry in (.3, .6):
        for lam in (2, 8, 32):
            sp = dict(cap=1e6, win_w=0.0, half=half, carry=carry, lam=lam)
            Xs, _ = walk(g, tr + te, lambda s, d: fit(gs, teams, d, sp, season=s))
            F = np.c_[X, Xe / 25, R, Xs]; m = ~np.isnan(F).any(axis=1)
            th = fitlog(F[istr & m], y[istr & m], {0, 1, 4})
            z = F[istr & m] @ th[:-1] + th[-1]; q = 1 / (1 + np.exp(-z)); l = scores(q, y[istr & m])["logloss"]
            if best is None or l < best[0]: best = (l, sp, Xs)
_, sp, Xs = best; print("shot rating settings", sp, flush=True)
th, r = run("BFS + shot rating", np.c_[X, Xe / 25, R, Xs], {0, 1, 4})
run("shot rating alone", np.c_[Xs], {0})
if r["logloss"] < base[1]["logloss"]:
    P["nhl"]["shots"] = {"rating": sp, "coef": [round(float(x), 5) for x in th], "test": {"BFS (rating + Elo + rest)": base[1], "BFS + shot rating": r}, "train": [2015, 2020], "seasons": [2022, 2026]}
    json.dump(P, open(os.path.join(HERE, "..", "sports", "params.json"), "w"), indent=1); print("saved: shots help")
else: print("shots did not help on the test seasons; not used")
