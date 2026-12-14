"""Does knowing who is out help predict NHL games? A test on 2012-2026 NHL box scores (regular seasons).
Skaters: each team's 'missing value' = the season-to-date average of an NHL Game Score (after Luszczyszyn, with the box
score's columns: 0.75 G + 0.625 A + 0.075 shots + 0.05 blocks - 0.075 PIM + 0.15 plus-minus) of its regulars (60%+ of the
team's games so far, 12+ minutes a game) who are not in this game's box score.
Goalies: 'goalie gap' = the usual starter's goals saved above average per game minus tonight's starter's (season to date,
both with 5+ starts; 0 when the usual starter plays).
Baseline: Elo (K 8, home 35, reverting 40% each season, margin multiplier), the input BFS's NHL Power leans on.
Fit on 2012-2019 (skipping the short 2013 and 2021 seasons' quirks is not needed), scored on 2022-2026: log loss and share
picked right. Games before each team's 10th are skipped."""
import os, json, numpy as np, pandas as pd
from scipy.optimize import minimize
C = os.environ.get("BFS_CACHE", "/home/claude/work/cache/sdv")
mins = lambda t: pd.to_numeric(t.astype(str).str.split(":").str[0], errors="coerce") + pd.to_numeric(t.astype(str).str.split(":").str[1], errors="coerce") / 60
rows = []; ELO = {}
for y in range(2012, 2027):
    fs, fg = os.path.join(C, f"nhl_skater_boxscores__skater_box_{y}.parquet"), os.path.join(C, f"nhl_goalie_boxscores__goalie_box_{y}.parquet")
    if not (os.path.exists(fs) and os.path.exists(fg)): continue
    s = pd.read_parquet(fs); g = pd.read_parquet(fg)
    s = s[s.game_id.astype(str).str[4:6] == "02"].copy(); g = g[g.game_id.astype(str).str[4:6] == "02"].copy()
    n = lambda c: pd.to_numeric(s[c], errors="coerce").fillna(0)
    s["t"] = mins(s.toi).fillna(0)
    s["gs"] = .75 * n("goals") + .625 * n("assists") + .075 * n("shots_on_goal") + .05 * n("blocked_shots") - .075 * n("pim") + .15 * n("plus_minus")
    g["sa"] = pd.to_numeric(g.shots_against, errors="coerce").fillna(0); g["ga"] = pd.to_numeric(g.goals_against, errors="coerce").fillna(0)
    g["st"] = g.starter.fillna(False).astype(bool)
    lg_sv = 1 - g.ga.sum() / max(1, g.sa.sum())       # league save rate this season (fixed; a small look-ahead on one constant)
    g["gsaa"] = g.sa * (1 - lg_sv) - g.ga
    games = s.groupby("game_id").agg(date=("game_date", "first")).sort_values("date").index
    S = {k: v for k, v in s.groupby("game_id")}; Gd = {k: v for k, v in g.groupby("game_id")}
    ELO = {t: 1500 + .6 * (v - 1500) for t, v in ELO.items()}
    P = {}; GO = {}; tg = {}; starts = {}
    for gid in games:
        b = S[gid]; gb = Gd.get(gid)
        if gb is None: continue
        teams = b[["team_abbrev", "home_away"]].drop_duplicates()
        if len(teams) != 2: continue
        side = {r.home_away: r.team_abbrev for r in teams.itertuples()}
        if "home" not in side or "away" not in side: continue
        score = {r.team_abbrev: 0 for r in teams.itertuples()}
        for r in gb.itertuples(): score[r.team_abbrev] = score.get(r.team_abbrev, 0)
        # goals for = the other goalie's goals against
        ga = gb.groupby("team_abbrev").ga.sum().to_dict()
        hs, as_ = ga.get(side["away"], 0), ga.get(side["home"], 0)
        info = {}
        for ha, tm in side.items():
            n_ = tg.get(tm, 0); played = set(b[b.team_abbrev == tm].player_id)
            miss = sum(v[1] / v[0] for pid, v in P.get(tm, {}).items() if n_ and v[0] >= .6 * n_ and v[2] / v[0] >= 12 and pid not in played)
            st = gb[(gb.team_abbrev == tm) & gb.st]; tonight = st.player_id.iloc[0] if len(st) else None
            usual = max(starts.get(tm, {}).items(), key=lambda x: x[1])[0] if starts.get(tm) else None
            q = lambda pid: (GO[pid][1] / GO[pid][0]) if pid in GO and GO[pid][0] >= 5 else None
            gap = 0.0
            if usual is not None and tonight is not None and usual != tonight and q(usual) is not None and q(tonight) is not None: gap = q(usual) - q(tonight)
            info[ha] = (tm, n_, miss, gap)
        h, a = info["home"], info["away"]
        if h[1] >= 10 and a[1] >= 10:
            rows.append((y, ELO.get(h[0], 1500) + 35 - ELO.get(a[0], 1500), a[2] - h[2], a[3] - h[3], 1 if hs > as_ else 0))
        # Elo update (ties after a shootout count by the final score in the box; a shootout winner is not marked, so a tie is a half)
        eh, ea = ELO.get(h[0], 1500), ELO.get(a[0], 1500); dd = eh + 35 - ea; m = hs - as_; pe = 1 / (1 + 10 ** (-dd / 400))
        res = 1 if m > 0 else 0 if m < 0 else .5
        mult = np.log(abs(m) + 1) * 2.2 / ((dd if m > 0 else -dd) * .001 + 2.2) if m else 1
        ch = 8 * mult * (res - pe); ELO[h[0]] = eh + ch; ELO[a[0]] = ea - ch
        for tm in side.values(): tg[tm] = tg.get(tm, 0) + 1
        for r in b.itertuples():
            v = P.setdefault(r.team_abbrev, {}).setdefault(r.player_id, [0, 0.0, 0.0]); v[0] += 1; v[1] += r.gs; v[2] += r.t
        for r in gb.itertuples():
            v = GO.setdefault(r.player_id, [0, 0.0]); v[0] += 1; v[1] += r.gsaa
            if r.st: starts.setdefault(r.team_abbrev, {}); starts[r.team_abbrev][r.player_id] = starts[r.team_abbrev].get(r.player_id, 0) + 1
    print(y, len(rows), flush=True)
R = pd.DataFrame(rows, columns=["y", "de", "dsk", "dg", "win"])
R = R[R.win.isin([0, 1])]
tr, te = R[R.y <= 2019], R[R.y >= 2022]
def ll(p, X, use):
    z = p[0] + p[1] * X.de / 100 + (p[2] * X.dsk if "s" in use else 0) + (p[3] * X.dg if "g" in use else 0)
    q = (1 / (1 + np.exp(-z))).clip(1e-6, 1 - 1e-6); return -np.mean(X.win * np.log(q) + (1 - X.win) * np.log(1 - q))
def acc(p, X, use): return float(np.mean(((p[0] + p[1] * X.de / 100 + (p[2] * X.dsk if "s" in use else 0) + (p[3] * X.dg if "g" in use else 0)) > 0) == (X.win == 1)))
out = {"n_train": len(tr), "n_test": len(te)}
for use in ("", "s", "g", "sg"):
    b = minimize(lambda p: ll(p, tr, use), [0.0, 0.5, 0.0, 0.0]).x
    out[use or "elo"] = {"p": list(map(float, b)), "ll_test": float(ll(b, te, use)), "acc_test": acc(b, te, use), "ll_train": float(ll(b, tr, use))}
# is the skater term's gain real? paired bootstrap of the per-game log-loss difference on the test seasons
def per(p, X, use):
    z = p[0] + p[1] * X.de / 100 + (p[2] * X.dsk if "s" in use else 0) + (p[3] * X.dg if "g" in use else 0)
    q = (1 / (1 + np.exp(-z))).clip(1e-6, 1 - 1e-6); return -(X.win * np.log(q) + (1 - X.win) * np.log(1 - q)).values
dlt = per(out["elo"]["p"], te, "") - per(out["s"]["p"], te, "s"); rng = np.random.default_rng(1)
bs = [dlt[rng.integers(0, len(dlt), len(dlt))].mean() for _ in range(2000)]
out["s_gain"] = {"mean": float(dlt.mean()), "ci95": [float(np.percentile(bs, 2.5)), float(np.percentile(bs, 97.5))]}
out["share_games_missing"] = float((R.dsk != 0).mean()); out["share_backup_goalie"] = float((R.dg != 0).mean())
print(json.dumps(out, indent=1))
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_nhl_avail.json"), "w"), indent=1)
