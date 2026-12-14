"""NFL MVP ladder backtest. Index = z(total EPA: passing + rushing + receiving, regular season) + w x z(team win %),
among players with 10+ games. w is chosen on 2012-2018 and tested on 2019-2025 against the AP MVP.
    python research/nfl_mvp_bt.py   (needs nflverse stats_player_week_<y>.parquet in NFLV, nfl_games.csv in GAMES)"""
import os, json, sys
import numpy as np, pandas as pd
NFLV = os.environ.get("NFLV", "/home/claude/work/pipe"); GAMES = os.environ.get("GAMES", "/home/claude/work/cache/sdv/nfl_games.csv")
MVP = {2012: "Adrian Peterson", 2013: "Peyton Manning", 2014: "Aaron Rodgers", 2015: "Cam Newton", 2016: "Matt Ryan", 2017: "Tom Brady",
       2018: "Patrick Mahomes", 2019: "Lamar Jackson", 2020: "Aaron Rodgers", 2021: "Aaron Rodgers", 2022: "Patrick Mahomes", 2023: "Lamar Jackson",
       2024: "Josh Allen", 2025: "Matthew Stafford"}   # AP MVP by season (2025: Matthew Stafford, announced Feb. 5, 2026)
TRAIN, TEST = range(2012, 2019), range(2019, 2026)
G = pd.read_csv(GAMES); G = G[G.game_type == "REG"]


def season(y):
    d = pd.read_parquet(os.path.join(NFLV, f"stats_player_week_{y}.parquet")); d = d[d.season_type == "REG"]
    d["epa"] = d[["passing_epa", "rushing_epa", "receiving_epa"]].fillna(0).sum(axis=1)
    p = d.groupby("player_id").agg(n=("player_display_name", "last"), team=("team", "last"), pos=("position", "last"), gp=("week", "nunique"), epa=("epa", "sum")).reset_index()
    g = G[G.season == y]; w = {}
    for r in g.itertuples():
        if pd.isna(r.home_score): continue
        for t, s, o in ((r.home_team, r.home_score, r.away_score), (r.away_team, r.away_score, r.home_score)):
            a = w.setdefault(t, [0, 0]); a[0] += 1 if s > o else .5 if s == o else 0; a[1] += 1
    p["win"] = p.team.map(lambda t: w[t][0] / w[t][1] if t in w and w[t][1] else np.nan)
    return p[(p.gp >= 10) & p.win.notna()].copy()


S = {y: season(y) for y in list(TRAIN) + list(TEST)}


def rank(p, w):
    z = (p.epa - p.epa.mean()) / p.epa.std() + w * (p.win - p.win.mean()) / p.win.std()
    return p.assign(idx=z).sort_values("idx", ascending=False).reset_index(drop=True)


def where(p, y):
    r = p.index[p.n == MVP[y]]; return int(r[0]) + 1 if len(r) else 99


best = None
for w in np.arange(0, 2.01, .05):
    rk = [where(rank(S[y], w), y) for y in TRAIN]; sc = (sum(r == 1 for r in rk), -sum(min(r, 10) for r in rk))
    if best is None or sc > best[0]: best = (sc, round(float(w), 2), rk)
w = best[1]
det = {}
for y in TEST:
    r = rank(S[y], w); det[y] = {"mvp": MVP[y], "rank": where(r, y), "top3": r.n[:3].tolist()}
out = {"w": w, "train": {"seasons": [2012, 2018], "no1": best[0][0], "ranks": best[2]},
       "test": {"seasons": [2019, 2025], "no1": sum(v["rank"] == 1 for v in det.values()), "top3": sum(v["rank"] <= 3 for v in det.values()), "n": len(det), "detail": det},
       "method": "z(total EPA, regular season) + w * z(team win %), players with 10+ games"}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_nfl_mvp.json"), "w"), indent=1)
print(json.dumps(out, indent=1)[:1800])
