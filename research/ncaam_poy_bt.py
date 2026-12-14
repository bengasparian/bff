"""Men's college basketball Player of the Year ladder: the NBA MVP method (research/mvp_bt.py) on sportsdataverse's ESPN
men's college basketball player box scores (every Division I game). Index = z(Game Score per game) + w x z(team win %) + v x z(team rating),
players with 60%+ of their team's games. The team rating is a schedule-adjusted
scoring margin (least squares over every game, like the Simple Rating System), so a 28-3 record in a weak conference counts
for less than 24-7 in the Big 12. w and v are chosen on 2014-2020, tested on 2021-2026 against the Naismith Trophy
(2026: Cameron Boozer, Duke). Seasons are named by the year they end.
    python research/ncaam_poy_bt.py   (writes research/results_ncaam_poy.json)"""
import os, sys, json
import numpy as np, pandas as pd
from scipy.sparse import csr_matrix
from scipy.sparse.linalg import lsqr
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports import sources as S
MVP = {2014: "Doug McDermott", 2015: "Frank Kaminsky", 2016: "Buddy Hield", 2017: "Frank Mason III", 2018: "Jalen Brunson", 2019: "Zion Williamson",
       2020: "Obi Toppin", 2021: "Luka Garza", 2022: "Oscar Tshiebwe", 2023: "Zach Edey", 2024: "Zach Edey", 2025: "Cooper Flagg", 2026: "Cameron Boozer"}
TRAIN, TEST = range(2014, 2021), range(2021, 2027)
norm = lambda s: str(s).lower().replace("’", "'").strip()


def season_table(y):
    d = S.sdv("espn_mens_college_basketball_player_boxscores", f"player_box_{y}", refresh=False)
    d = d[(d.season_type == 2) & (~d.did_not_play.fillna(False).astype(bool)) & (pd.to_numeric(d.minutes, errors="coerce").fillna(0) > 0)].copy()
    num = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0)
    d["gmsc"] = (num("points") + .4 * num("field_goals_made") - .7 * num("field_goals_attempted") - .4 * (num("free_throws_attempted") - num("free_throws_made"))
                 + .7 * num("offensive_rebounds") + .3 * num("defensive_rebounds") + num("steals") + .7 * num("assists") + .7 * num("blocks")
                 - .4 * num("fouls") - num("turnovers"))
    g = d.groupby("athlete_id").agg(n=("athlete_display_name", "first"), gp=("game_id", "nunique"), gmsc=("gmsc", "mean"), team=("team_id", lambda x: x.value_counts().index[0]))
    tg = d.drop_duplicates(["game_id", "team_id"]); g["win"] = g.team.map(tg.groupby("team_id").team_winner.mean())
    g["tgp"] = tg.groupby("team_id").game_id.nunique().max()
    g["srs"] = g.team.map(srs(tg))
    return g.dropna(subset=["win", "srs"])


def srs(tg):
    """schedule-adjusted margin: margin = r(team) - r(opponent) + home edge, least squares with a light ridge"""
    tg = tg[tg.team_score.notna() & tg.opponent_team_score.notna()]
    ids = {t: i for i, t in enumerate(sorted(set(tg.team_id) | set(tg.opponent_team_id)))}; n = len(ids); m = len(tg)
    r = np.r_[np.arange(m), np.arange(m), np.arange(m)]; c = np.r_[tg.team_id.map(ids), tg.opponent_team_id.map(ids), np.full(m, n)]
    v = np.r_[np.ones(m), -np.ones(m), (tg.home_away == "home").astype(float) - (tg.home_away == "away").astype(float)]
    X = csr_matrix((v, (r, c)), shape=(m, n + 1)); y = (tg.team_score - tg.opponent_team_score).clip(-30, 30).to_numpy(float)
    sol = lsqr(X, y, damp=0.3)[0]; return {t: sol[i] for t, i in ids.items()}


def ladder(g, w, v):
    e = g[g.gp >= 0.6 * g.tgp].copy(); z = lambda x: (x - x.mean()) / x.std()
    e["idx"] = z(e.gmsc) + w * z(e.win) + v * z(e.srs); return e.sort_values("idx", ascending=False)


def rank_of(L, y):
    names = [norm(n) for n in L.n]; return names.index(norm(MVP[y])) + 1 if norm(MVP[y]) in names else 99


T = {y: season_table(y) for y in MVP}
best = None
for w in np.arange(0, 1.51, .1):
    for v in np.arange(0, 2.01, .1):
        rk = [rank_of(ladder(T[y], w, v), y) for y in TRAIN]; sc = (sum(r == 1 for r in rk), -sum(min(r, 10) for r in rk))
        if best is None or sc > best[0]: best = (sc, round(float(w), 2), rk, round(float(v), 2))
w, v = best[1], best[3]
det = {y: {"mvp": MVP[y], "rank": rank_of(ladder(T[y], w, v), y), "top3": ladder(T[y], w, v).n[:3].tolist()} for y in TEST}
out = {"w": w, "v": v, "train": {"seasons": [2014, 2020], "no1": best[0][0], "ranks": best[2]},
       "test": {"seasons": [2021, 2026], "no1": sum(v["rank"] == 1 for v in det.values()), "top3": sum(v["rank"] <= 3 for v in det.values()), "n": len(det), "detail": det},
       "method": "z(Game Score per game) + w * z(team win %) + v * z(schedule-adjusted team margin), players with 60%+ of their team's games"}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_ncaam_poy.json"), "w"), indent=1)
print(json.dumps({k: v for k, v in out.items() if k != "test"}), json.dumps({k: v for k, v in out["test"].items() if k != "detail"}))
for y, v in det.items(): print(y, v)
