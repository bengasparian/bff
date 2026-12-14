"""NHL Vezina, Norris and Calder ladders, tested on past seasons (sportsdataverse NHL box scores, regular season).
  Vezina: z(goals saved above average) + w z(games) + v z(team points %), goalies with 45%+ of their team's games
  Norris: z(points) + w z(ice time) + v z(plus-minus) + u z(team points %), defensemen with 60%+ of the games
  Calder: z(points per game) + w z(games) + v z(goals saved above average, goalies) among rookies under the NHL's rule (not 25+
          games in any earlier season, nor 6+ in each of the two seasons before; the age limit of 26 is not checked)
Weights chosen on 2012-2018 (Calder from 2013), tested on 2019-2026. Names are matched as initial + last name (the NHL's box
scores print "C. McDavid").  2026 winners: Vasilevskiy, Werenski, Schaefer (NHL.com).
    python research/nhl_awards_bt.py   (writes research/results_nhl_awards.json)"""
import os, json, itertools, re, unicodedata
import numpy as np, pandas as pd
SDV = os.environ.get("SDV", "/home/claude/work/cache/sdv")
VEZ = {2012: "Henrik Lundqvist", 2013: "Sergei Bobrovsky", 2014: "Tuukka Rask", 2015: "Carey Price", 2016: "Braden Holtby", 2017: "Sergei Bobrovsky", 2018: "Pekka Rinne",
       2019: "Andrei Vasilevskiy", 2020: "Connor Hellebuyck", 2021: "Marc-Andre Fleury", 2022: "Igor Shesterkin", 2023: "Linus Ullmark", 2024: "Connor Hellebuyck",
       2025: "Connor Hellebuyck", 2026: "Andrei Vasilevskiy"}
NOR = {2012: "Erik Karlsson", 2013: "P.K. Subban", 2014: "Duncan Keith", 2015: "Erik Karlsson", 2016: "Drew Doughty", 2017: "Brent Burns", 2018: "Victor Hedman",
       2019: "Mark Giordano", 2020: "Roman Josi", 2021: "Adam Fox", 2022: "Cale Makar", 2023: "Erik Karlsson", 2024: "Quinn Hughes", 2025: "Cale Makar", 2026: "Zach Werenski"}
CAL = {2013: "Jonathan Huberdeau", 2014: "Nathan MacKinnon", 2015: "Aaron Ekblad", 2016: "Artemi Panarin", 2017: "Auston Matthews", 2018: "Mathew Barzal",
       2019: "Elias Pettersson", 2020: "Cale Makar", 2021: "Kirill Kaprizov", 2022: "Moritz Seider", 2023: "Matty Beniers", 2024: "Connor Bedard", 2025: "Lane Hutson",
       2026: "Matthew Schaefer"}
asc = lambda n: unicodedata.normalize("NFKD", str(n)).encode("ascii", "ignore").decode().lower()
ik = lambda n: (re.sub(r"[^a-z]", "", asc(n).split(" ")[0])[:1], re.sub(r"[^a-z]", "", asc(" ".join(str(n).replace(".", ". ").split()[1:]) if "." in str(n).split(" ")[0] else " ".join(str(n).split(" ")[1:]))))
YEARS = range(2011, 2027)
toi = lambda t: pd.to_numeric(t.astype(str).str.split(":").str[0], errors="coerce") + pd.to_numeric(t.astype(str).str.split(":").str[1], errors="coerce") / 60


def season(y):
    s = pd.read_parquet(os.path.join(SDV, f"nhl_skater_boxscores__skater_box_{y}.parquet")); g = pd.read_parquet(os.path.join(SDV, f"nhl_goalie_boxscores__goalie_box_{y}.parquet"))
    reg = lambda d: d[d.game_id.astype(str).str[4:6] == "02"]; s, g = reg(s).copy(), reg(g).copy()
    dec = g[g.decision.isin(["W", "L", "O"])].groupby(["team_abbrev", "game_id"]).decision.first().reset_index()
    tp = dec.groupby("team_abbrev").decision.apply(lambda x: ((x == "W").sum() * 2 + (x == "O").sum()) / (2 * len(x))).to_dict()
    tg = max(dec.groupby("team_abbrev").size().max(), 1)
    s["t"] = toi(s.toi)
    sk = s.groupby("player_id").agg(n=("player_name", "last"), team=("team_abbrev", "last"), pos=("position", "last"), gp=("game_id", "nunique"), pts=("points", "sum"),
                                    pm=("plus_minus", "sum"), t=("t", "mean")).reset_index()
    sv = g.saves.sum() / g.shots_against.sum()
    go = g.groupby("player_id").agg(n=("player_name", "last"), team=("team_abbrev", "last"), gp=("game_id", "nunique"), sa=("shots_against", "sum"), ga=("goals_against", "sum")).reset_index()
    go["gsaa"] = go.sa * (1 - sv) - go.ga
    for d in (sk, go): d["win"] = d.team.map(tp); d["tg"] = tg
    return sk.dropna(subset=["win"]), go.dropna(subset=["win"])


S = {y: season(y) for y in YEARS}
GP = {y: pd.concat([S[y][0][["player_id", "gp"]], S[y][1][["player_id", "gp"]]]).groupby("player_id").gp.sum() for y in YEARS}
z = lambda x: (x - x.mean()) / (x.std() or 1)


def rk(L, name):
    k = ik(name); r = [i for i, n in enumerate(L.n) if ik(n) == k]; return r[0] + 1 if r else 99


def vez(y, p):
    go = S[y][1]; e = go[go.gp >= .45 * go.tg].copy(); w, v = p
    return e.assign(i=z(e.gsaa) + w * z(e.gp) + v * z(e.win)).sort_values("i", ascending=False).reset_index(drop=True)


def nor(y, p):
    sk = S[y][0]; e = sk[(sk.pos == "D") & (sk.gp >= .6 * sk.tg)].copy(); w, v, u = p
    return e.assign(i=z(e.pts) + w * z(e.t) + v * z(e.pm) + u * z(e.win)).sort_values("i", ascending=False).reset_index(drop=True)


def rookie_ids(y):
    """players who are NOT rookies under the NHL's rule: 25+ games in any earlier season, or 6+ in each of the two seasons before"""
    seen = set()
    for x in YEARS:
        if x < y: seen |= set(GP[x][GP[x] > 25].index)
    if y - 1 in GP and y - 2 in GP: seen |= set(GP[y - 1][GP[y - 1] >= 6].index) & set(GP[y - 2][GP[y - 2] >= 6].index)
    return seen


def cal(y, p):
    seen = rookie_ids(y); sk, go = S[y]; w, v = p
    a = sk[~sk.player_id.isin(seen) & (sk.gp >= .4 * sk.tg)].copy(); a["ppg"] = a.pts / a.gp
    b = go[~go.player_id.isin(seen) & (go.gp >= .35 * go.tg)].copy()
    a["i"] = z(a.ppg) + w * z(a.gp)
    b["i"] = v * z(b.gsaa) if len(b) > 1 else -9
    return pd.concat([a, b]).sort_values("i", ascending=False).reset_index(drop=True)


def fit(fn, W, grid, train, test):
    best = None
    for p in grid:
        r = [rk(fn(y, p), W[y]) for y in train]; sc = (sum(x == 1 for x in r), -sum(min(x, 15) for x in r))
        if best is None or sc > best[0]: best = (sc, p, r)
    p = best[1]; det = {y: {"winner": W[y], "rank": rk(fn(y, p), W[y]), "top3": fn(y, p).n[:3].tolist()} for y in test}
    return {"p": [round(float(x), 2) for x in p], "train": {"seasons": [min(train), max(train)], "no1": best[0][0], "ranks": best[2]},
            "test": {"seasons": [min(test), max(test)], "no1": sum(v["rank"] == 1 for v in det.values()), "top3": sum(v["rank"] <= 3 for v in det.values()), "n": len(det), "detail": det}}


g = [0, .25, .5, 1]
out = {"vezina": fit(vez, VEZ, list(itertools.product(g, g)), range(2012, 2019), range(2019, 2027)),
       "norris": fit(nor, NOR, list(itertools.product(g, g, g)), range(2012, 2019), range(2019, 2027)),
       "calder": fit(cal, CAL, list(itertools.product(g, [.5, 1, 1.5, 2])), range(2013, 2019), range(2019, 2027))}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_nhl_awards.json"), "w"), indent=1)
for k, v in out.items():
    print(k, v["p"], v["train"], {a: b for a, b in v["test"].items() if a != "detail"})
    for y, x in v["test"]["detail"].items(): print("  ", y, x)
