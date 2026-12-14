"""NBA Defensive Player of the Year, Rookie of the Year, Sixth Man and Most Improved ladders, tested on past seasons.
Data: sportsdataverse's ESPN NBA player box scores (every regular-season game). Each ladder is a weighted sum of z-scores
(against this season's eligible players); the weights are chosen on the older seasons and scored on the newer ones,
against the real winners (NBA.com; 2026: Wembanyama, Flagg, Keldon Johnson, Alexander-Walker).
  DPOY: z(blocks) a + z(steals) b + z(defensive rebounds) c + z(team points allowed, lower = better) d + z(on-court +/-) e   (65-game rule from 2024, 60% before)
  ROY:  z(Game Score) + w z(games played) + v z(team win %), first-year players
  6MOY: z(Game Score) + w z(minutes) + v z(team win %), players who came off the bench in more games than they started
  MIP:  z(change in Game Score from last season) + w z(Game Score now) + v z(change in minutes), among players whose Game Score last season was at most a cap
    python research/nba_awards_bt.py   (writes research/results_nba_awards.json)"""
import os, sys, json, itertools
import numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports import sources as S
DPOY = {2014: "Joakim Noah", 2015: "Kawhi Leonard", 2016: "Kawhi Leonard", 2017: "Draymond Green", 2018: "Rudy Gobert", 2019: "Rudy Gobert", 2020: "Giannis Antetokounmpo",
        2021: "Rudy Gobert", 2022: "Marcus Smart", 2023: "Jaren Jackson Jr.", 2024: "Rudy Gobert", 2025: "Evan Mobley", 2026: "Victor Wembanyama"}
ROY = {2015: "Andrew Wiggins", 2016: "Karl-Anthony Towns", 2017: "Malcolm Brogdon", 2018: "Ben Simmons", 2019: "Luka Doncic", 2020: "Ja Morant",
       2021: "LaMelo Ball", 2022: "Scottie Barnes", 2023: "Paolo Banchero", 2024: "Victor Wembanyama", 2025: "Stephon Castle", 2026: "Cooper Flagg"}
SMOY = {2014: "Jamal Crawford", 2015: "Lou Williams", 2016: "Jamal Crawford", 2017: "Eric Gordon", 2018: "Lou Williams", 2019: "Lou Williams", 2020: "Montrezl Harrell",
        2021: "Jordan Clarkson", 2022: "Tyler Herro", 2023: "Malcolm Brogdon", 2024: "Naz Reid", 2025: "Payton Pritchard", 2026: "Keldon Johnson"}
MIP = {2014: "Goran Dragic", 2015: "Jimmy Butler", 2016: "CJ McCollum", 2017: "Giannis Antetokounmpo", 2018: "Victor Oladipo", 2019: "Pascal Siakam", 2020: "Brandon Ingram",
       2021: "Julius Randle", 2022: "Ja Morant", 2023: "Lauri Markkanen", 2024: "Tyrese Maxey", 2025: "Dyson Daniels", 2026: "Nickeil Alexander-Walker"}
import unicodedata, re
key = lambda n: re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", str(n)).encode("ascii", "ignore").decode().lower().replace("jr", ""))


def table(y):
    d = S.sdv("espn_nba_player_boxscores", f"player_box_{y}", refresh=False)
    d = d[(d.season_type == 2) & (~d.did_not_play.fillna(False).astype(bool)) & (pd.to_numeric(d.minutes, errors="coerce").fillna(0) > 0)].copy()
    n = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0)
    for c in ("points", "rebounds", "assists", "steals", "blocks", "defensive_rebounds", "minutes", "plus_minus"): d[c] = n(c)
    d["gmsc"] = (n("points") + .4 * n("field_goals_made") - .7 * n("field_goals_attempted") - .4 * (n("free_throws_attempted") - n("free_throws_made"))
                 + .7 * n("offensive_rebounds") + .3 * n("defensive_rebounds") + n("steals") + .7 * n("assists") + .7 * n("blocks") - .4 * n("fouls") - n("turnovers"))
    d["st"] = d.starter.fillna(False).astype(bool)
    g = d.groupby("athlete_id").agg(n=("athlete_display_name", "first"), gp=("game_id", "nunique"), gmsc=("gmsc", "mean"), mn=("minutes", "mean"),
                                    blk=("blocks", "mean"), stl=("steals", "mean"), dreb=("defensive_rebounds", "mean"), pm=("plus_minus", "mean"),
                                    starts=("st", "sum"), team=("team_id", lambda x: x.value_counts().index[0]))
    tg = d.drop_duplicates(["game_id", "team_id"])
    g["win"] = g.team.map(tg.groupby("team_id").team_winner.mean())
    g["opp"] = g.team.map(tg.groupby("team_id").opponent_team_score.apply(lambda x: pd.to_numeric(x).mean()))
    g["tgp"] = tg.groupby("team_id").game_id.nunique().max()
    return g.dropna(subset=["win", "opp"])


YEARS = range(2013, 2027)
T = {y: table(y) for y in YEARS}
z = lambda x: (x - x.mean()) / (x.std() or 1)
rk = lambda L, name: (list(map(key, L.n)).index(key(name)) + 1) if key(name) in list(map(key, L.n)) else 99


def fit(ladder, W, grids, train, test):
    best = None
    for p in grids:
        r = [rk(ladder(y, p), W[y]) for y in train]; sc = (sum(x == 1 for x in r), -sum(min(x, 15) for x in r))
        if best is None or sc > best[0]: best = (sc, p, r)
    p = best[1]; det = {y: {"winner": W[y], "rank": rk(ladder(y, p), W[y]), "top3": ladder(y, p).n[:3].tolist()} for y in test}
    return {"p": [round(float(x), 2) for x in p], "train": {"seasons": [min(train), max(train)], "no1": best[0][0], "ranks": best[2]},
            "test": {"seasons": [min(test), max(test)], "no1": sum(v["rank"] == 1 for v in det.values()), "top3": sum(v["rank"] <= 3 for v in det.values()), "n": len(det), "detail": det}}


def elig(g, y, share=.6):
    return g[(g.gp >= (65 if y >= 2024 else share * g.tgp)) & (g.mn >= 20)].copy()


def dpoy(y, p):
    e = elig(T[y], y); a, b, c, dd, ee = p
    return e.assign(i=a * z(e.blk) + b * z(e.stl) + c * z(e.dreb) - dd * z(e.opp) + ee * z(e.pm)).sort_values("i", ascending=False)


def rookies(y):
    seen = set().union(*[set(T[x].index) for x in YEARS if x < y]); g = T[y]; return g[~g.index.isin(seen)]


def roy(y, p):
    e = rookies(y); e = e[e.gp >= .5 * e.tgp].copy(); w, v = p
    return e.assign(i=z(e.gmsc) + w * z(e.gp) + v * z(e.win)).sort_values("i", ascending=False)


def smoy(y, p):
    g = T[y]; e = g[(g.starts < g.gp / 2) & (g.gp >= (65 if y >= 2024 else .6 * g.tgp))].copy(); w, v = p
    return e.assign(i=z(e.gmsc) + w * z(e.mn) + v * z(e.win)).sort_values("i", ascending=False)


def mip(y, p):
    a, b = T[y], T[y - 1]; e = a[(a.gp >= .6 * a.tgp)].join(b[["gmsc", "mn", "gp"]], rsuffix="0", how="inner"); w, v, cap = p
    e = e[(e.gp0 >= 20) & (e.gmsc0 <= cap)].copy()   # voters rarely give it to someone who was already a star (Game Score above the cap last season)
    return e.assign(i=z(e.gmsc - e.gmsc0) + w * z(e.gmsc) + v * z(e.mn - e.mn0)).sort_values("i", ascending=False)


g3 = [0, .5, 1]; g2 = np.arange(0, 1.51, .25)
out = {"dpoy": fit(dpoy, DPOY, list(itertools.product([1], g3, g3, g3, g3)), range(2014, 2021), range(2021, 2027)),
       "roy": fit(roy, ROY, list(itertools.product(g2, g2)), range(2015, 2021), range(2021, 2027)),
       "smoy": fit(smoy, SMOY, list(itertools.product(g2, g2)), range(2014, 2021), range(2021, 2027)),
       "mip": fit(mip, MIP, list(itertools.product(g2, g2, [10, 12, 14, 16, 99])), range(2014, 2021), range(2021, 2027))}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_nba_awards.json"), "w"), indent=1)
for k, v in out.items():
    print(k, v["p"], v["train"], {a: b for a, b in v["test"].items() if a != "detail"})
    for y, x in v["test"]["detail"].items(): print("  ", y, x)
