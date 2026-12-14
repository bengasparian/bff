"""Checks sports/bpm.py against Basketball-Reference's published 2025-26 BPM and VORP (top 38 by VORP, read from
https://www.basketball-reference.com/leagues/NBA_2026_advanced.html on 2026-12-14) and picks BASE, the baseline points
per true shot attempt that the BPM 2.0 page does not print. Run: BFS_CACHE=... python3 -m research.bpm_check"""
import sys, os, json, numpy as np, pandas as pd
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from sports import bpm
BR = """Nikola Jokić|14.2|10.1|9.2|.670|30.4
Shai Gilgeous-Alexander|11.7|8.7|7.8|.665|33.4
Luka Dončić|9.3|8.0|6.6|.616|38.1
Victor Wembanyama|10.7|6.5|6.0|.626|32.4
Kawhi Leonard|8.0|7.4|5.3|.629|33.5
Tyrese Maxey|5.4|5.0|4.9|.588|29.4
Kevin Durant|4.5|4.4|4.7|.641|27.1
Cade Cunningham|6.3|4.8|4.6|.564|30.5
Donovan Mitchell|5.1|5.2|4.2|.613|32.2
Scottie Barnes|4.2|1.9|4.2|.577|23.4
Jamal Murray|4.1|5.5|4.1|.622|27.9
Jalen Johnson|4.2|2.8|4.0|.581|27.0
Alperen Şengün|4.2|2.7|3.7|.569|26.6
James Harden|3.9|4.6|3.6|.610|28.6
Derrick White|3.2|2.2|3.5|.529|22.0
Jalen Duren|5.0|4.4|3.5|.688|23.6
Deni Avdija|4.3|3.7|3.5|.600|29.3
Anthony Edwards|4.5|4.7|3.5|.617|31.5
Amen Thompson|2.6|1.6|3.4|.594|20.0
LaMelo Ball|4.7|4.8|3.4|.546|32.0
Jaylen Brown|3.3|3.5|3.3|.573|36.2
Jalen Brunson|3.1|4.0|3.3|.580|30.4
Mikal Bridges|2.7|1.3|3.2|.587|17.3
Chet Holmgren|4.2|2.4|3.1|.653|21.9
Karl-Anthony Towns|3.3|2.7|3.1|.619|25.9
Kon Knueppel|2.8|3.1|3.1|.633|22.3
Giannis Antetokounmpo|9.5|7.7|3.0|.658|37.0
LeBron James|3.5|3.3|2.8|.594|27.2
Payton Pritchard|2.3|2.6|2.8|.584|21.4
Trey Murphy III|2.4|3.0|2.6|.613|22.7
Donovan Clingan|3.0|2.4|2.6|.604|16.9
Evan Mobley|3.0|1.8|2.6|.596|22.6
Collin Gillespie|2.5|1.9|2.6|.575|18.7
Josh Hart|3.0|1.0|2.5|.612|16.7
Stephen Curry|5.4|6.3|2.5|.637|32.5
Immanuel Quickley|2.4|1.9|2.5|.577|21.1
Reed Sheppard|2.7|1.2|2.5|.564|21.7
De'Aaron Fox|2.2|1.5|2.4|.578|24.9"""
from sports.awards import key
R = pd.DataFrame([l.split("|") for l in BR.splitlines()], columns=["n", "bpm", "obpm", "vorp", "ts", "usg"]).assign(n=lambda x: x.n.map(key)).set_index("n").astype(float)
d = pd.read_parquet(os.path.join(os.environ.get("BFS_CACHE", "/home/claude/work/cache/sdv"), "espn_nba_player_boxscores__player_box_2026.parquet"))
d = d[d.season_type == 2]
out = {}
for base in (0.9, 0.95, 0.97, 0.98, 0.99, 1.0, 1.01, 1.02, 1.03, 1.05, 1.10):
    bpm.BASE = base
    P, lg = bpm.compute(d); C = bpm.combine(P).assign(n=lambda x: x.n.map(key)).set_index("n")
    j = R.join(C, rsuffix="_m", how="left")
    miss = j.bpm_m.isna().sum()
    e = {k: float((j[k] - j[k + "_m"]).abs().mean()) for k in ("bpm", "obpm", "vorp")}
    e["ts"] = float((j.ts - j.ts_m).abs().mean()); e["usg"] = float((j.usg - j.usg_m).abs().mean()); e["missing"] = int(miss)
    out[base] = e; print(base, {k: round(v, 3) for k, v in e.items()})
best = min(out, key=lambda b: out[b]["bpm"] + out[b]["obpm"])
bpm.BASE = best; P, lg = bpm.compute(d); C = bpm.combine(P).assign(n=lambda x: x.n.map(key)).set_index("n"); j = R.join(C, rsuffix="_m")
print("best", best); print(j[["bpm", "bpm_m", "obpm", "obpm_m", "vorp", "vorp_m", "ts", "ts_m", "usg", "usg_m"]].round(2).to_string())
json.dump({"base": best, "err": out[best], "all": {str(k): v for k, v in out.items()}, "n": len(R)}, open(os.path.join(os.path.dirname(__file__), "results_bpm.json"), "w"), indent=1)
