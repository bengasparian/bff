"""NHL Hart Trophy ladder backtest (sportsdataverse NHL box scores, regular season).
Skaters: z(points) + w x z(team points %); goalies: k x z(goals saved above average) + w x z(team points %).
w and k are chosen on 2011-2018 and tested on 2019-2026 against the real Hart winners.
    python research/nhl_hart_bt.py   (SDV = folder with nhl_skater_boxscores__skater_box_<y>.parquet and goalie files)"""
import os, json
import numpy as np, pandas as pd
SDV = os.environ.get("SDV", "/home/claude/work/cache/sdv")
HART = {2011: 8470621, 2012: 8471215, 2013: 8471214, 2014: 8471675, 2015: 8471679, 2016: 8474141, 2017: 8478402, 2018: 8475791,
        2019: 8476453, 2020: 8477934, 2021: 8478402, 2022: 8479318, 2023: 8478402, 2024: 8477492, 2025: 8476945, 2026: 8476453}
NAMES = {8470621: "Corey Perry", 8471215: "Evgeni Malkin", 8471214: "Alex Ovechkin", 8471675: "Sidney Crosby", 8471679: "Carey Price", 8474141: "Patrick Kane",
         8478402: "Connor McDavid", 8475791: "Taylor Hall", 8476453: "Nikita Kucherov", 8477934: "Leon Draisaitl", 8479318: "Auston Matthews", 8477492: "Nathan MacKinnon", 8476945: "Connor Hellebuyck"}
TRAIN, TEST = range(2011, 2019), range(2019, 2027)


def season(y):
    s = pd.read_parquet(os.path.join(SDV, f"nhl_skater_boxscores__skater_box_{y}.parquet")); g = pd.read_parquet(os.path.join(SDV, f"nhl_goalie_boxscores__goalie_box_{y}.parquet"))
    reg = lambda d: d[d.game_id.astype(str).str[4:6] == "02"]
    s, g = reg(s), reg(g)
    # team points %: each game's decision for the team's goalie of record (W = 2 points, OT/SO loss = 1)
    dec = g[g.decision.isin(["W", "L", "O"])].groupby(["team_abbrev", "game_id"]).decision.first().reset_index()
    tp = dec.groupby("team_abbrev").decision.apply(lambda x: ((x == "W").sum() * 2 + (x == "O").sum()) / (2 * len(x))).to_dict()
    tg = dec.groupby("team_abbrev").size().to_dict()
    sk = s.groupby("player_id").agg(n=("player_name", "last"), team=("team_abbrev", "last"), gp=("game_id", "nunique"), pts=("points", "sum"), g=("goals", "sum"), a=("assists", "sum")).reset_index()
    sk = sk[sk.gp >= 0.6 * max(tg.values())].copy(); sk["kind"] = "S"
    sv = (g.saves.sum() / g.shots_against.sum())
    go = g.groupby("player_id").agg(n=("player_name", "last"), team=("team_abbrev", "last"), gp=("game_id", "nunique"), sa=("shots_against", "sum"), ga=("goals_against", "sum")).reset_index()
    go = go[go.gp >= 0.45 * max(tg.values())].copy()
    go["gsaa"] = go.sa * (1 - sv) - go.ga; go["kind"] = "G"
    for d in (sk, go): d["win"] = d.team.map(tp)
    return sk.dropna(subset=["win"]), go.dropna(subset=["win"])


S = {y: season(y) for y in list(TRAIN) + list(TEST)}


def ladder(y, w, k):
    sk, go = S[y]
    z = lambda x: (x - x.mean()) / (x.std() or 1)
    a = sk.assign(idx=z(sk.pts) + w * z(sk.win)); b = go.assign(idx=k * z(go.gsaa) + w * z(go.win))
    return pd.concat([a, b]).sort_values("idx", ascending=False).reset_index(drop=True)


def where(L, y):
    r = L.index[L.player_id == HART[y]]; return int(r[0]) + 1 if len(r) else 99


best = None
for w in np.arange(0, 1.51, .05):
    for k in np.arange(.4, 1.61, .1):
        rk = [where(ladder(y, w, k), y) for y in TRAIN]; sc = (sum(r == 1 for r in rk), -sum(min(r, 10) for r in rk))
        if best is None or sc > best[0]: best = (sc, round(float(w), 2), round(float(k), 2), rk)
w, k = best[1], best[2]
det = {y: {"hart": NAMES[HART[y]], "rank": where(ladder(y, w, k), y), "top3": ladder(y, w, k).n[:3].tolist()} for y in TEST}
out = {"w": w, "k": k, "train": {"seasons": [2011, 2018], "no1": best[0][0], "ranks": best[3]},
       "test": {"seasons": [2019, 2026], "no1": sum(v["rank"] == 1 for v in det.values()), "top3": sum(v["rank"] <= 3 for v in det.values()), "n": len(det), "detail": det},
       "method": "skaters: z(points) + w * z(team points %); goalies: k * z(goals saved above average) + w * z(team points %)"}
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_nhl_hart.json"), "w"), indent=1)
print(json.dumps({k_: v for k_, v in out.items() if k_ != "test"}), json.dumps({k_: v for k_, v in out["test"].items() if k_ != "detail"}))
for y, v in det.items(): print(y, v)
