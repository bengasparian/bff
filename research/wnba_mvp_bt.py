"""WNBA MVP ladder: the NBA method (research/mvp_bt.py) on sportsdataverse's ESPN WNBA player box scores.
Index = z(Game Score per game) + w x z(team win %), players with 60%+ of their team's games; w chosen on 2014-2020,
tested on 2021-2026. Winners: WNBA.com (2026: A'ja Wilson, her fifth).
    python research/wnba_mvp_bt.py   (writes research/results_wnba_mvp.json)"""
import os, sys, json
import numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports import sources as S
MVP = {2014: "Maya Moore", 2015: "Elena Delle Donne", 2016: "Nneka Ogwumike", 2017: "Sylvia Fowles", 2018: "Breanna Stewart", 2019: "Elena Delle Donne",
       2020: "A'ja Wilson", 2021: "Jonquel Jones", 2022: "A'ja Wilson", 2023: "Breanna Stewart", 2024: "A'ja Wilson", 2025: "A'ja Wilson", 2026: "A'ja Wilson"}
TRAIN, TEST = range(2014, 2021), range(2021, 2027)
norm = lambda s: str(s).lower().replace("’", "'").strip()


def season_table(y):
    d = S.sdv("espn_wnba_player_boxscores", f"player_box_{y}", refresh=False)
    d = d[(d.season_type == 2) & (~d.did_not_play.fillna(False).astype(bool)) & (pd.to_numeric(d.minutes, errors="coerce").fillna(0) > 0)].copy()
    num = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0)
    d["gmsc"] = (num("points") + .4 * num("field_goals_made") - .7 * num("field_goals_attempted") - .4 * (num("free_throws_attempted") - num("free_throws_made"))
                 + .7 * num("offensive_rebounds") + .3 * num("defensive_rebounds") + num("steals") + .7 * num("assists") + .7 * num("blocks")
                 - .4 * num("fouls") - num("turnovers"))
    g = d.groupby("athlete_id").agg(n=("athlete_display_name", "first"), gp=("game_id", "nunique"), gmsc=("gmsc", "mean"), team=("team_id", lambda x: x.value_counts().index[0]))
    tg = d.drop_duplicates(["game_id", "team_id"]); g["win"] = g.team.map(tg.groupby("team_id").team_winner.mean())
    g["tgp"] = tg.groupby("team_id").game_id.nunique().max()
    return g.dropna(subset=["win"])


def ladder(g, w):
    e = g[g.gp >= 0.6 * g.tgp].copy(); z = lambda x: (x - x.mean()) / x.std()
    e["idx"] = z(e.gmsc) + w * z(e.win); return e.sort_values("idx", ascending=False)


def rank_of(L, y):
    names = [norm(n) for n in L.n]; return names.index(norm(MVP[y])) + 1 if norm(MVP[y]) in names else 99


T = {y: season_table(y) for y in MVP}
best = None
for w in np.arange(0, 2.01, .05):
    rk = [rank_of(ladder(T[y], w), y) for y in TRAIN]; sc = (sum(r == 1 for r in rk), -sum(min(r, 10) for r in rk))
    if best is None or sc > best[0]: best = (sc, round(float(w), 2), rk)
w = best[1]
det = {y: {"mvp": MVP[y], "rank": rank_of(ladder(T[y], w), y), "top3": ladder(T[y], w).n[:3].tolist()} for y in TEST}
out = {"w": w, "train": {"seasons": [2014, 2020], "no1": best[0][0], "ranks": best[2]},
       "test": {"seasons": [2021, 2026], "no1": sum(v["rank"] == 1 for v in det.values()), "top3": sum(v["rank"] <= 3 for v in det.values()), "n": len(det), "detail": det},
       "method": "z(Game Score per game) + w * z(team win %), players with 60%+ of their team's games"}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_wnba_mvp.json"), "w"), indent=1)
print(json.dumps({k: v for k, v in out.items() if k != "test"}), json.dumps({k: v for k, v in out["test"].items() if k != "detail"}))
for y, v in det.items(): print(y, v)
