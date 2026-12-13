"""How BFS projects a player's fantasy points per game for the rest of a season, tested on real seasons.
At five points in each season (15%..75% of the way through), for every player with 3+ games so far and 10+ to come:
  S  = points per game so far this season (n games)
  L  = points per game over the last 15 days (ESPN's "last 15" split)
  Pr = last season's points per game (on the site: ESPN's projection when it has one)
  BFS = (1 - r) * (n*S + k*Pr) / (n + k) + r * L        (k: how many games last season is worth; r: weight on recent form)
k and r are fit on 2024-2025 and scored on 2026 (never used to fit). Target: points per game over the rest of the season.
    python research/fantasy_bt.py     (box scores from sportsdataverse in BFS_HIST)"""
import os, sys, json
import numpy as np, pandas as pd
from scipy.optimize import minimize

H = os.environ.get("BFS_HIST", "/home/claude/work/hist")

def nba(y):
    d = pd.read_parquet(f"{H}/espn_nba_player_boxscores_player_box_{y}.parquet")
    d = d[(d.season_type == 2) & (d.minutes.fillna(0) > 0)]
    fp = (d.points + d.rebounds + 2 * d.assists + 4 * d.steals + 4 * d.blocks - 2 * d.turnovers + 2 * d.field_goals_made
          - d.field_goals_attempted + d.free_throws_made - d.free_throws_attempted + d.three_point_field_goals_made)
    return pd.DataFrame({"pid": d.athlete_id.astype("int64").astype(str), "date": pd.to_datetime(d.game_date), "fp": fp.astype(float)})

def nhl(y):
    d = pd.read_parquet(f"{H}/nhl_skater_boxscores_skater_box_{y}.parquet")
    d = d[d.game_id.astype(str).str[4:6] == "02"]
    fp = 2 * d.goals + d.assists + 0.5 * d.power_play_goals + 0.1 * d.shots_on_goal + 0.1 * d.hits + 0.5 * d.blocked_shots
    return pd.DataFrame({"pid": d.player_id.astype("int64").astype(str), "date": pd.to_datetime(d.game_date), "fp": fp.astype(float)})

def samples(load, years):
    rows = []
    for y in years:
        cur = load(y); prev = load(y - 1).groupby("pid").fp.agg(["mean", "count"])
        d0, d1 = cur.date.min(), cur.date.max()
        for q in (.15, .3, .45, .6, .75):
            ck = d0 + (d1 - d0) * q
            bef = cur[cur.date < ck]; aft = cur[cur.date >= ck]
            b = bef.groupby("pid").fp.agg(["mean", "count"]); a = aft.groupby("pid").fp.agg(["mean", "count"])
            l = bef[bef.date >= ck - pd.Timedelta(days=15)].groupby("pid").fp.agg(["mean", "count"])
            pop = b["mean"][b["count"] >= 3].mean()
            for pid in b.index[(b["count"] >= 3)]:
                if pid not in a.index or a.loc[pid, "count"] < 10: continue
                S, n = b.loc[pid, "mean"], b.loc[pid, "count"]
                L = l.loc[pid, "mean"] if pid in l.index and l.loc[pid, "count"] >= 2 else S
                Pr = prev.loc[pid, "mean"] if pid in prev.index and prev.loc[pid, "count"] >= 10 else pop * 0.7
                rows.append((y, q, n, S, L, Pr, a.loc[pid, "mean"], a.loc[pid, "count"]))
    return pd.DataFrame(rows, columns=["y", "q", "n", "S", "L", "Pr", "T", "w"])

def pred(x, D):
    k, r = x
    return (1 - r) * (D.n * D.S + k * D.Pr) / (D.n + k) + r * D.L

def err(p, D):
    return float(np.sqrt(np.average((p - D["T"]) ** 2, weights=D.w)))

out = {}
for sport, load in (("nba", nba), ("nhl", nhl)):
    D = samples(load, [2024, 2025, 2026]); tr = D[D.y < 2026]; te = D[D.y == 2026]
    f = lambda x: err(pred(x, tr), tr)
    best = min((minimize(f, x0, bounds=[(0, 200), (0, 1)], method="L-BFGS-B") for x0 in ([10, .1], [30, .2], [60, .05])), key=lambda r: r.fun)
    k, r = best.x
    res = {"k": round(float(k), 2), "r": round(float(r), 3), "players_tested": int(len(te)),
           "rmse_test": {"BFS": round(err(pred(best.x, te), te), 3), "season so far": round(err(te.S, te), 3),
                         "last 15 days": round(err(te.L, te), 3), "last season": round(err(te.Pr, te), 3)}}
    out[sport] = res; print(sport, json.dumps(res), flush=True)
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_fantasy.json"), "w"), indent=1)
