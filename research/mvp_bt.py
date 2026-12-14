"""BFS NBA MVP ladder: which mix of individual production and team success picks the real MVP?

Data: sportsdataverse's ESPN NBA player box scores (regular season only), 2014 to 2026.
Production: Hollinger's Game Score per game, GmSc = PTS + 0.4 FGM - 0.7 FGA - 0.4 (FTA - FTM) + 0.7 ORB + 0.3 DRB + STL
            + 0.7 AST + 0.7 BLK - 0.4 PF - TOV.
Index = z(GmSc per game) + w x z(team win %), among players with enough games (the NBA's 65-game rule from 2023-24 on;
        before that 50 games, roughly what voters required in practice).
The weight w is chosen on 2014-2020 and tested on 2021-2026: how often the ladder's No. 1 was the MVP, and where the
real MVP ranked. Winners: NBA.com (2026: Shai Gilgeous-Alexander, announced May 17, 2026).
    python research/mvp_bt.py        (writes research/results_mvp.json)
"""
import os, sys, json
import numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports import sources as S

MVP = {2014: "Kevin Durant", 2015: "Stephen Curry", 2016: "Stephen Curry", 2017: "Russell Westbrook", 2018: "James Harden",
       2019: "Giannis Antetokounmpo", 2020: "Giannis Antetokounmpo", 2021: "Nikola Jokic", 2022: "Nikola Jokic", 2023: "Joel Embiid",
       2024: "Nikola Jokic", 2025: "Shai Gilgeous-Alexander", 2026: "Shai Gilgeous-Alexander"}
TRAIN = range(2014, 2021); TEST = range(2021, 2027)
norm = lambda s: str(s).lower().replace("ć", "c").replace("č", "c").replace("ö", "o").strip()


def season_table(y):
    d = S.sdv("espn_nba_player_boxscores", f"player_box_{y}", refresh=False)
    d = d[(d.season_type == 2) & (~d.did_not_play.fillna(False).astype(bool)) & (d.minutes.fillna(0) > 0)].copy()
    num = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0)
    d["gmsc"] = (num("points") + .4 * num("field_goals_made") - .7 * num("field_goals_attempted") - .4 * (num("free_throws_attempted") - num("free_throws_made"))
                 + .7 * num("offensive_rebounds") + .3 * num("defensive_rebounds") + num("steals") + .7 * num("assists") + .7 * num("blocks")
                 - .4 * num("fouls") - num("turnovers"))
    g = d.groupby("athlete_id").agg(n=("athlete_display_name", "first"), gp=("game_id", "nunique"), gmsc=("gmsc", "mean"),
                                    team=("team_id", lambda x: x.value_counts().index[0]), pts=("points", "mean"))
    # team win % over the season (one row per team-game)
    tg = d.drop_duplicates(["game_id", "team_id"])
    win = tg.groupby("team_id").team_winner.mean()
    tgp = tg.groupby("team_id").game_id.nunique().max()
    g["win"] = g.team.map(win)
    g["season_games"] = tgp
    return g


def ladder(g, y, w):
    need = 65 if y >= 2024 else 50
    if y == 2020: need = int(need * 0.86)        # the 2019-20 season was cut short (about 65-75 games a team)
    if y == 2021: need = int(need * 72 / 82)     # a 72-game season
    e = g[g.gp >= need].copy()
    z = lambda x: (x - x.mean()) / x.std()
    e["idx"] = z(e.gmsc) + w * z(e.win)
    return e.sort_values("idx", ascending=False)


def rank_of(L, y):
    names = [norm(n) for n in L.n]
    return names.index(norm(MVP[y])) + 1 if norm(MVP[y]) in names else None


if __name__ == "__main__":
    T = {y: season_table(y) for y in MVP}
    print({y: len(t) for y, t in T.items()}, flush=True)
    res = {}
    for w in [0, .25, .5, .75, 1.0, 1.25, 1.5, 2.0]:
        tr = [rank_of(ladder(T[y], y, w), y) for y in TRAIN]
        res[w] = (sum(r == 1 for r in tr if r), float(np.mean([r or 30 for r in tr])), tr)
    best = max(res, key=lambda w: (res[w][0], -res[w][1]))
    print("train:", {w: res[w][:2] for w in res}, "best w", best)
    test = {}
    for y in TEST:
        L = ladder(T[y], y, best); r = rank_of(L, y)
        test[y] = {"mvp": MVP[y], "rank": r, "top3": list(L.n[:3])}
        print(y, MVP[y], "rank", r, "| ladder:", list(L.n[:3]))
    hits = sum(1 for v in test.values() if v["rank"] == 1); top3 = sum(1 for v in test.values() if v["rank"] and v["rank"] <= 3)
    out = {"w": best, "train": {"seasons": [min(TRAIN), max(TRAIN)], "no1": res[best][0], "ranks": res[best][2]},
           "test": {"seasons": [min(TEST), max(TEST)], "no1": hits, "top3": top3, "n": len(test), "detail": test},
           "method": "z(Game Score per game) + w * z(team win %), players with enough games"}
    json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_mvp.json"), "w"), indent=1)
    print("test: No. 1 =", hits, "of", len(test), "| top 3 =", top3)
