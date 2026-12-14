"""Does knowing who is out help predict NBA games? A test on 2015-2025 box scores.
For every game, each team's 'missing value' = the average Game Score (per game, from the team's earlier games this season) of
its regulars (played 60%+ of the team's games so far, at least 15 minutes a game) who did not play in this game.
Baselines: (1) the two teams' scoring margins so far (season to date) plus a home edge; (2) an Elo rating (K 12, home 60,
reverting 55% to average each season, margin multiplier as FiveThirtyEight's), the stronger of BFS's two inputs.
With availability: the same plus k x (away missing value - home missing value).
Fit on 2015-2020, scored on 2021-2025 (log loss, accuracy). Games before each team's 10th are skipped."""
import os, json, numpy as np, pandas as pd
from scipy.optimize import minimize
C = os.environ.get("BFS_CACHE", "/home/claude/work/cache/sdv")
rows = []
ELO = {}
for y in range(2015, 2026):
    f = os.path.join(C, f"espn_nba_player_boxscores__player_box_{y}.parquet")
    if not os.path.exists(f): continue
    d = pd.read_parquet(f); d = d[d.season_type == 2].copy()
    n = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0)
    d["mp"] = n("minutes"); d["played"] = (~d.did_not_play.fillna(False).astype(bool)) & (d.mp > 0)
    d["gmsc"] = (n("points") + .4 * n("field_goals_made") - .7 * n("field_goals_attempted") - .4 * (n("free_throws_attempted") - n("free_throws_made"))
                 + .7 * n("offensive_rebounds") + .3 * n("defensive_rebounds") + n("steals") + .7 * n("assists") + .7 * n("blocks") - .4 * n("fouls") - n("turnovers"))
    d["game_date"] = pd.to_datetime(d.game_date)
    G = d.drop_duplicates(["game_id", "team_id"])[["game_id", "game_date", "team_id", "home_away", "team_score", "opponent_team_score"]].copy()
    G["m"] = pd.to_numeric(G.team_score) - pd.to_numeric(G.opponent_team_score)
    G = G.sort_values("game_date")
    # per team, walk the season in order
    ELO = {t: 1500 + .45 * (v - 1500) for t, v in ELO.items()}
    hist = {}; P = {}   # team -> list of margins; (team, player) -> [games played, gmsc sum, minutes sum]
    tg = {}
    byg = d.groupby("game_id")
    for gid, gd in G.groupby("game_id", sort=False):
        if len(gd) != 2: continue
        info = {}
        box = byg.get_group(gid)
        for _, t in gd.iterrows():
            tid = t.team_id; n_ = tg.get(tid, 0)
            regs = [(pid, v) for pid, v in P.get(tid, {}).items() if n_ and v[0] >= .6 * n_ and v[2] / max(v[0], 1) >= 15]
            played = set(box[(box.team_id == tid) & box.played].athlete_id)
            miss = sum(v[1] / v[0] for pid, v in regs if pid not in played)
            info[t.home_away] = (tid, n_, np.mean(hist.get(tid, [0])) if hist.get(tid) else 0.0, miss, t.m)
        if "home" in info and "away" in info and info["home"][1] >= 10 and info["away"][1] >= 10:
            h, a = info["home"], info["away"]
            rows.append((y, h[2] - a[2], a[3] - h[3], h[3], a[3], 1 if h[4] > 0 else 0, ELO.get(h[0], 1500) + 60 - ELO.get(a[0], 1500), h[4]))
        # update after the game
        if "home" in info and "away" in info:
            h, a = info["home"], info["away"]; eh, ea = ELO.get(h[0], 1500), ELO.get(a[0], 1500); dd = eh + 60 - ea; m = h[4]
            pe = 1 / (1 + 10 ** (-dd / 400)); mult = np.log(abs(m) + 1) * 2.2 / ((dd if m > 0 else -dd) * .001 + 2.2); ch = 12 * mult * ((1 if m > 0 else 0) - pe)
            ELO[h[0]] = eh + ch; ELO[a[0]] = ea - ch
        for _, t in gd.iterrows():
            hist.setdefault(t.team_id, []).append(t.m); tg[t.team_id] = tg.get(t.team_id, 0) + 1
        for r in box[box.played].itertuples():
            v = P.setdefault(r.team_id, {}).setdefault(r.athlete_id, [0, 0.0, 0.0]); v[0] += 1; v[1] += r.gmsc; v[2] += r.mp
    print(y, len(rows))
R = pd.DataFrame(rows, columns=["y", "dm", "dmiss", "mh", "ma", "win", "de", "m"])
tr, te = R[R.y <= 2020], R[R.y >= 2021]
def ll(p, X, k=True):
    z = p[0] + p[1] * X.dm + (p[2] * X.dmiss if k else 0); q = 1 / (1 + np.exp(-z)); q = q.clip(1e-6, 1 - 1e-6)
    return -np.mean(X.win * np.log(q) + (1 - X.win) * np.log(1 - q))
b0 = minimize(lambda p: ll([p[0], p[1], 0], tr, False), [0.1, 0.1]).x
b1 = minimize(lambda p: ll(p, tr), [0.1, 0.1, 0.0]).x
acc = lambda p, X: float(np.mean(((p[0] + p[1] * X.dm + p[2] * X.dmiss) > 0) == (X.win == 1)))
out = {"n_train": len(tr), "n_test": len(te), "base": {"p": list(map(float, b0)), "ll_test": float(ll([b0[0], b0[1], 0], te, False)), "acc_test": acc([b0[0], b0[1], 0], te)},
       "avail": {"p": list(map(float, b1)), "ll_test": float(ll(b1, te)), "acc_test": acc(b1, te)},
       "share_games_with_missing": float((R.dmiss != 0).mean()), "mean_abs_missing": float(R.dmiss.abs().mean())}
# with Elo as the baseline
def lle(p, X, k=True):
    z = p[0] + p[1] * X.de / 100 + (p[2] * X.dmiss if k else 0); q = (1 / (1 + np.exp(-z))).clip(1e-6, 1 - 1e-6)
    return -np.mean(X.win * np.log(q) + (1 - X.win) * np.log(1 - q))
e0 = minimize(lambda p: lle([p[0], p[1], 0], tr, False), [0.0, 0.5]).x; e1 = minimize(lambda p: lle(p, tr), [0.0, 0.5, 0.0]).x
acce = lambda p, X: float(np.mean(((p[0] + p[1] * X.de / 100 + p[2] * X.dmiss) > 0) == (X.win == 1)))
out["elo_base"] = {"p": list(map(float, e0)), "ll_test": float(lle([e0[0], e0[1], 0], te, False)), "acc_test": acce([e0[0], e0[1], 0], te)}
out["elo_avail"] = {"p": list(map(float, e1)), "ll_test": float(lle(e1, te)), "acc_test": acce(e1, te)}
# in points of margin: least squares of the final margin on the Elo gap and the missing value (training seasons)
X = np.c_[np.ones(len(tr)), tr.de / 100, tr.dmiss]; b = np.linalg.lstsq(X, tr.m.values, rcond=None)[0]; out["pts_per_gmsc"] = float(b[2])
print(json.dumps(out, indent=1))
json.dump(out, open(os.path.join(os.path.dirname(__file__), "results_nba_avail.json"), "w"), indent=1)
