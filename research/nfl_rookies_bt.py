"""NFL Offensive and Defensive Rookie of the Year ladders (nflverse weekly player stats, regular season; rookies from
nflverse's player table, rookie_season = the season). Weights chosen on 2012-2018, tested on 2019-2025 (AP awards; 2025:
Tetairoa McMillan and Carson Schwesinger, NFL.com).
  OROY: z(EPA) + a z(yards: passing + rushing + receiving) + b z(touchdowns)
  DROY: z(tackles) a + z(sacks) b + z(interceptions) c + z(passes defended) d + z(tackles for loss) e
    python research/nfl_rookies_bt.py"""
import os, json, itertools, re, unicodedata
import numpy as np, pandas as pd
NFLV = os.environ.get("NFLV", "/home/claude/work/pipe"); PL = os.environ.get("PL", "/home/claude/work/cache/sdv/nflv_players.csv")
OROY = {2012: "Robert Griffin III", 2013: "Eddie Lacy", 2014: "Odell Beckham Jr.", 2015: "Todd Gurley", 2016: "Dak Prescott", 2017: "Alvin Kamara", 2018: "Saquon Barkley",
        2019: "Kyler Murray", 2020: "Justin Herbert", 2021: "Ja'Marr Chase", 2022: "Garrett Wilson", 2023: "C.J. Stroud", 2024: "Jayden Daniels", 2025: "Tetairoa McMillan"}
DROY = {2012: "Luke Kuechly", 2013: "Sheldon Richardson", 2014: "Aaron Donald", 2015: "Marcus Peters", 2016: "Joey Bosa", 2017: "Marshon Lattimore", 2018: "Darius Leonard",
        2019: "Nick Bosa", 2020: "Chase Young", 2021: "Micah Parsons", 2022: "Sauce Gardner", 2023: "Will Anderson Jr.", 2024: "Jared Verse", 2025: "Carson Schwesinger"}
ALIAS = {"darius leonard": "shaquille leonard", "sauce gardner": "ahmad gardner"}
key = lambda n: re.sub(r"\b(jr|sr|ii|iii|iv)\b", "", re.sub(r"[^a-z ]", "", unicodedata.normalize("NFKD", str(n)).encode("ascii", "ignore").decode().lower())).replace(" ", "")
P = pd.read_csv(PL, usecols=["gsis_id", "rookie_season"], dtype={"gsis_id": str}).dropna()
RS = dict(zip(P.gsis_id, P.rookie_season.astype(int)))


def season(y):
    d = pd.read_parquet(os.path.join(NFLV, f"stats_player_week_{y}.parquet")); d = d[d.season_type == "REG"]
    num = [c for c in d.columns if d[c].dtype.kind in "fi"]; d = d.assign(**{c: d[c].fillna(0) for c in num})
    d = d.assign(epa=d.passing_epa + d.rushing_epa + d.receiving_epa, yds=d.passing_yards + d.rushing_yards + d.receiving_yards, td=d.passing_tds + d.rushing_tds + d.receiving_tds,
                 tk=d.def_tackles_solo + d.def_tackle_assists)
    p = d.groupby("player_id").agg(n=("player_display_name", "last"), pos=("position", "last"), gp=("week", "nunique"), epa=("epa", "sum"), yds=("yds", "sum"), td=("td", "sum"),
                                   tk=("tk", "sum"), sk=("def_sacks", "sum"), it=("def_interceptions", "sum"), pd_=("def_pass_defended", "sum"), tfl=("def_tackles_for_loss", "sum")).reset_index()
    p = p[p.player_id.map(RS) == y]
    off = p[p.pos.isin(["QB", "RB", "WR", "TE", "FB"]) & (p.gp >= 6)].copy(); de = p[~p.pos.isin(["QB", "RB", "WR", "TE", "FB", "K", "P", "LS"]) & (p.gp >= 6)].copy()
    return off, de


S = {y: season(y) for y in range(2012, 2026)}
z = lambda x: (x - x.mean()) / (x.std() or 1)


def rk(L, name):
    k = key(ALIAS.get(name.lower(), name)); ks = list(map(key, L.n)); return ks.index(k) + 1 if k in ks else 99


def oroy(y, p):
    e = S[y][0]; a, b = p; return e.assign(i=z(e.epa) + a * z(e.yds) + b * z(e.td)).sort_values("i", ascending=False)


def droy(y, p):
    e = S[y][1]; a, b, c, d, f = p; return e.assign(i=a * z(e.tk) + b * z(e.sk) + c * z(e.it) + d * z(e.pd_) + f * z(e.tfl)).sort_values("i", ascending=False)


def fit(fn, W, grid):
    best = None
    for p in grid:
        r = [rk(fn(y, p), W[y]) for y in range(2012, 2019)]; sc = (sum(x == 1 for x in r), -sum(min(x, 15) for x in r))
        if best is None or sc > best[0]: best = (sc, p, r)
    p = best[1]; det = {y: {"winner": W[y], "rank": rk(fn(y, p), W[y]), "top3": fn(y, p).n[:3].tolist()} for y in range(2019, 2026)}
    return {"p": [round(float(x), 2) for x in p], "train": {"seasons": [2012, 2018], "no1": best[0][0], "ranks": best[2]},
            "test": {"seasons": [2019, 2025], "no1": sum(v["rank"] == 1 for v in det.values()), "top3": sum(v["rank"] <= 3 for v in det.values()), "n": len(det), "detail": det}}


g = [0, .5, 1, 1.5]
out = {"oroy": fit(oroy, OROY, list(itertools.product(g, g))), "droy": fit(droy, DROY, list(itertools.product([0, .5, 1], [0, .5, 1], [0, .5, 1], [0, .5, 1], [0, .5, 1])))}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_nfl_rookies.json"), "w"), indent=1)
for k, v in out.items():
    print(k, v["p"], v["train"], {a: b for a, b in v["test"].items() if a != "detail"})
    for y, x in v["test"]["detail"].items(): print("  ", y, x)
