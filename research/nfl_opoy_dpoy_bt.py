"""NFL Offensive and Defensive Player of the Year ladders (nflverse weekly player stats, regular season, 10+ games).
OPOY: z(yards from scrimmage) + a x z(passing yards) + b x z(touchdowns: passing + rushing + receiving) + w x z(team win %)
DPOY: z(sacks) + a x z(QB hits) + b x z(interceptions) + c x z(passes defended) + d x z(tackles for loss) + w x z(team win %)
The weights are chosen on 2012-2018 and tested on 2019-2025 against the AP awards.
    python research/nfl_opoy_dpoy_bt.py   (NFLV = folder with stats_player_week_<y>.parquet; GAMES = nflverse games.csv)"""
import os, json, itertools
import numpy as np, pandas as pd
NFLV = os.environ.get("NFLV", "/home/claude/work/pipe"); GAMES = os.environ.get("GAMES", "/home/claude/work/cache/sdv/nfl_games.csv")
OPOY = {2012: "Adrian Peterson", 2013: "Peyton Manning", 2014: "DeMarco Murray", 2015: "Cam Newton", 2016: "Matt Ryan", 2017: "Todd Gurley",
        2018: "Patrick Mahomes", 2019: "Michael Thomas", 2020: "Derrick Henry", 2021: "Cooper Kupp", 2022: "Justin Jefferson", 2023: "Christian McCaffrey",
        2024: "Saquon Barkley", 2025: "Jaxon Smith-Njigba"}
DPOY = {2012: "J.J. Watt", 2013: "Luke Kuechly", 2014: "J.J. Watt", 2015: "J.J. Watt", 2016: "Khalil Mack", 2017: "Aaron Donald", 2018: "Aaron Donald",
        2019: "Stephon Gilmore", 2020: "Aaron Donald", 2021: "T.J. Watt", 2022: "Nick Bosa", 2023: "Myles Garrett", 2024: "Patrick Surtain II", 2025: "Myles Garrett"}
TRAIN, TEST = range(2012, 2019), range(2019, 2026)
G = pd.read_csv(GAMES); G = G[G.game_type == "REG"]
OFF = ["scrim", "pass", "td"]; DEF = ["sk", "qbh", "int", "pd", "tfl"]


def season(y):
    d = pd.read_parquet(os.path.join(NFLV, f"stats_player_week_{y}.parquet")); d = d[d.season_type == "REG"].fillna({c: 0 for c in d.columns if d[c].dtype.kind in "fi"})
    d["scrim"] = d.rushing_yards + d.receiving_yards; d["pass"] = d.passing_yards; d["td"] = d.passing_tds + d.rushing_tds + d.receiving_tds
    d["sk"] = d.def_sacks; d["qbh"] = d.def_qb_hits; d["int"] = d.def_interceptions; d["pd"] = d.def_pass_defended; d["tfl"] = d.def_tackles_for_loss
    p = d.groupby("player_id").agg(n=("player_display_name", "last"), team=("team", "last"), pos=("position", "last"), gp=("week", "nunique"),
                                   **{c: (c, "sum") for c in OFF + DEF}).reset_index()
    w = {}
    for r in G[G.season == y].itertuples():
        if pd.isna(r.home_score): continue
        for t, s, o in ((r.home_team, r.home_score, r.away_score), (r.away_team, r.away_score, r.home_score)):
            a = w.setdefault(t, [0, 0]); a[0] += 1 if s > o else .5 if s == o else 0; a[1] += 1
    p["win"] = p.team.map(lambda t: w[t][0] / w[t][1] if t in w and w[t][1] else np.nan)
    p = p[(p.gp >= 10) & p.win.notna()]
    return p[(p.scrim + p["pass"] > 0)].copy(), p[(p[DEF].sum(axis=1) > 0) & ~p.pos.isin(["QB", "RB", "WR", "TE", "K", "P"])].copy()


S = {y: season(y) for y in list(TRAIN) + list(TEST)}
z = lambda x: (x - x.mean()) / (x.std() or 1)


def ladder(p, cols, wts, w):
    idx = sum(k * z(p[c]) for c, k in zip(cols, wts)) + w * z(p.win)
    return p.assign(idx=idx).sort_values("idx", ascending=False).reset_index(drop=True)


def where(L, n):
    r = L.index[L.n == n]; return int(r[0]) + 1 if len(r) else 99


def fit(which, cols, grid, W):
    best = None
    for wts in grid:
        for w in np.arange(0, 1.01, .1):
            rk = [where(ladder(S[y][which], cols, wts, w), W[y]) for y in TRAIN]; sc = (sum(r == 1 for r in rk), -sum(min(r, 15) for r in rk))
            if best is None or sc > best[0]: best = (sc, wts, round(float(w), 2), rk)
    wts, w = best[1], best[2]
    det = {y: {"winner": W[y], "rank": where(ladder(S[y][which], cols, wts, w), W[y]), "top3": ladder(S[y][which], cols, wts, w).n[:3].tolist()} for y in TEST}
    return {"wts": dict(zip(cols, [round(float(x), 2) for x in wts])), "w": w, "train": {"seasons": [2012, 2018], "no1": best[0][0], "ranks": best[3]},
            "test": {"seasons": [2019, 2025], "no1": sum(v["rank"] == 1 for v in det.values()), "top3": sum(v["rank"] <= 3 for v in det.values()), "n": len(det), "detail": det}}


st = np.arange(0, 1.51, .25)
out = {"opoy": fit(0, OFF, [(1.0, a, b) for a in st for b in st], OPOY),
       "dpoy": fit(1, DEF, [(1.0, a, b, c, d) for a in (0, .25, .5) for b in (0, .5, 1) for c in (0, .25, .5) for d in (0, .25, .5)], DPOY)}
out["method"] = {"opoy": "z(yards from scrimmage) + a z(passing yards) + b z(touchdowns) + w z(team win %), players with 10+ games",
                 "dpoy": "z(sacks) + a z(QB hits) + b z(interceptions) + c z(passes defended) + d z(tackles for loss) + w z(team win %), defenders with 10+ games"}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_nfl_opoy_dpoy.json"), "w"), indent=1)
for k in ("opoy", "dpoy"):
    print(k, out[k]["wts"], out[k]["w"], out[k]["train"], {a: b for a, b in out[k]["test"].items() if a != "detail"})
    for y, v in out[k]["test"]["detail"].items(): print(" ", y, v)
