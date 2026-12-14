"""BFS Power Ratings backtest: does BFS rank teams and pick games better than the usual public methods?

Walk-forward on real past seasons (sportsdataverse's open ESPN/NHL/MLB data; nflverse for the NFL): every game is
predicted from the games before its date only, exactly as the site would have shown it that morning.
Methods compared:
  - Record: win percentage so far (the "standings" ranking)
  - SRS: Simple Rating System, the classic opponent-adjusted average margin (this season only), as most rating sites show
  - Elo: FiveThirtyEight-style Elo with a margin-of-victory multiplier and preseason reversion (K, home edge and
    reversion tuned on the training seasons, so it is a fair, strong baseline)
  - BFS: sports/ratings.py (blowout-capped margins with a win bonus, recency-weighted ridge regression over this and last
    season, home edge), parameters tuned on the training seasons
  - where available: the AP poll (college football: the ranked team picked), Vegas (NFL: the closing spread)
Scores on the TEST seasons (never used for tuning): log loss and Brier score of the win chances (lower is better),
games picked right, and ranking accuracy: at checkpoints through each season, the Spearman correlation between the
ranking and each team's margin per game over the REST of that season (how well the ranking says who is really better).
    python research/bt_power.py [sport ...]      (data in BFS_HIST, default ./hist; writes research/results_power.json)
"""
import os, sys, json, math, glob, time
import numpy as np, pandas as pd
from scipy.optimize import minimize_scalar
from scipy.stats import spearmanr
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
from sports.ratings import fit, shrink, PARAMS

H = os.environ.get("BFS_HIST", "hist")
T0 = pd.Timestamp("2000-01-01", tz="UTC")
SPLIT = {   # (train seasons, test seasons); season = the year the season ends (NBA 2025 = 2024-25)
    "nba": (range(2013, 2021), range(2022, 2027)), "ncaam": (range(2013, 2021), range(2022, 2027)),
    "nhl": (range(2013, 2021), range(2022, 2027)), "mlb": (range(2013, 2021), range(2022, 2027)),
    "ncaaf": (range(2013, 2021), range(2022, 2026)), "nfl": (range(2010, 2019), range(2019, 2026)),
    "wnba": (range(2013, 2021), range(2021, 2027)),     # WNBA seasons are named for the year they are played
}


def load(sport):
    """completed regular-season and postseason games: season, t (days), home, away, margin, neutral, post, rank_h, rank_a, spread"""
    rows = []
    def days(s): return (pd.to_datetime(s, utc=True, errors="coerce") - T0).dt.total_seconds() / 86400.0
    if sport in ("nba", "ncaam", "wnba"):
        pat = {"nba": "espn_nba_schedules_nba_schedule_*.parquet", "wnba": "espn_wnba_schedules_wnba_schedule_*.parquet"}.get(sport, "espn_mens_college_basketball_schedules_mbb_schedule_*.parquet")
        for f in sorted(glob.glob(os.path.join(H, pat))):
            d = pd.read_parquet(f)
            d = d[d.status_type_completed.astype(bool) & d.season_type.isin([2, 3])]
            if sport == "wnba":     # drop the All-Star game (its "teams" play once a year)
                n = pd.concat([d.home_id, d.away_id]).value_counts(); real = set(n[n >= 10].index); d = d[d.home_id.isin(real) & d.away_id.isin(real)]
            rows.append(pd.DataFrame({"season": d.season.astype(int), "t": days(d.date), "home": d.home_id.astype(str), "away": d.away_id.astype(str),
                                      "margin": pd.to_numeric(d.home_score) - pd.to_numeric(d.away_score), "neutral": d.neutral_site.astype(bool),
                                      "post": d.season_type == 3}))
    elif sport == "nhl":
        for f in sorted(glob.glob(os.path.join(H, "nhl_schedules_nhl_schedule_*.parquet"))):
            d = pd.read_parquet(f); d = d[d.game_type.isin(["R", "P"]) & d.game_state.isin(["OFF", "FINAL"])]
            m = pd.to_numeric(d.home_score) - pd.to_numeric(d.away_score)
            so = d.shootout.astype(bool) & (m.abs() == 1)
            rows.append(pd.DataFrame({"season": d.season.astype(int), "t": days(d.game_date), "home": d.home_team_abbr, "away": d.away_team_abbr,
                                      "margin": m.where(~so, np.sign(m) * 0.25), "neutral": False, "post": d.game_type == "P"}))
    elif sport == "mlb":
        for f in sorted(glob.glob(os.path.join(H, "mlb_schedules_mlb_schedule_*.parquet"))):
            d = pd.read_parquet(f); d = d[d.game_type.isin(["R", "F", "D", "L", "W"]) & (d.status_code == "F")]
            rows.append(pd.DataFrame({"season": d.season.astype(int), "t": days(d.game_datetime), "home": d.home_team_id.astype(str), "away": d.away_team_id.astype(str),
                                      "margin": d.home_score - d.away_score, "neutral": False, "post": d.game_type != "R"}))
    elif sport == "ncaaf":
        for f in sorted(glob.glob(os.path.join(H, "cfb_schedules_cfb_schedules_*.parquet"))):
            d = pd.read_parquet(f); d = d[d.completed.astype(bool) & d.home_points.notna() & d.away_points.notna()]
            rows.append(pd.DataFrame({"season": d.season.astype(int), "t": days(d.start_date), "home": d.home_id.astype(str), "away": d.away_id.astype(str),
                                      "margin": d.home_points - d.away_points, "neutral": d.neutral_site.astype(bool), "post": d.season_type == "postseason",
                                      "rank_h": pd.to_numeric(d.home_rank, errors="coerce"), "rank_a": pd.to_numeric(d.away_rank, errors="coerce"),
                                      "fbs_h": d.home_division == "fbs", "fbs_a": d.away_division == "fbs"}))
    elif sport == "nfl":
        d = pd.read_csv(os.environ.get("BFS_NFL_GAMES", "games.csv"))
        d = d[d.home_score.notna() & d.game_type.isin(["REG", "WC", "DIV", "CON", "SB"])]
        rows.append(pd.DataFrame({"season": d.season.astype(int) + 0, "t": days(d.gameday + "T17:00:00Z"), "home": d.home_team, "away": d.away_team,
                                  "margin": d.home_score - d.away_score, "neutral": d.location.eq("Neutral"), "post": d.game_type != "REG",
                                  "spread": pd.to_numeric(d.spread_line, errors="coerce")}))
    g = pd.concat(rows, ignore_index=True).dropna(subset=["t", "margin"])
    g = g[g.home != g.away].sort_values("t").reset_index(drop=True)
    # days of rest before each game (back-to-backs, byes): from each team's previous game
    last = {}; rh = []; ra = []
    for h, a, t in zip(g.home, g.away, g.t):
        rh.append(min(t - last.get(h, t - 30), 30)); ra.append(min(t - last.get(a, t - 30), 30)); last[h] = t; last[a] = t
    g["rest_h"] = rh; g["rest_a"] = ra
    return g


def situ(g, sport):
    """situational features for the win chance (not the ratings): back-to-backs and rest (NFL: byes and short weeks)"""
    rh = g.rest_h.to_numpy(float); ra = g.rest_a.to_numpy(float)
    if sport in ("nfl", "ncaaf"):
        return np.c_[(np.clip(rh, 4, 14) - np.clip(ra, 4, 14)) / 7.0]
    b2b = lambda r: (r < 1.6).astype(float)
    return np.c_[b2b(ra) - b2b(rh), np.clip(rh, 0, 4) - np.clip(ra, 0, 4)]


def logit_fit(x, y):
    """the scale s minimising log loss of P = 1/(1+exp(-s*x))"""
    x = np.asarray(x, float); y = np.asarray(y, float)
    f = lambda s: -np.mean(y * np.log(1 / (1 + np.exp(-s * x)) + 1e-12) + (1 - y) * np.log(1 - 1 / (1 + np.exp(-s * x)) + 1e-12))
    return minimize_scalar(f, bounds=(1e-4, 50), method="bounded").x


def scores(p, y):
    p = np.clip(np.asarray(p, float), 1e-6, 1 - 1e-6); y = np.asarray(y, float)
    return {"logloss": float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))), "brier": float(np.mean((p - y) ** 2)),
            "picked": float(np.mean((p > .5) == (y == 1))), "games": int(len(y))}


# ---------------------------------------------------------------- the methods: each gives, per game, a rating gap x
# (home minus away, home edge included) from games before that day, and team ratings at checkpoints
def walk(g, seasons, rate_day):
    """run a rating function day by day; rate_day(season, day, games_before) -> (ratings dict, home edge)"""
    X = np.full(len(g), np.nan); CK = []
    for s in seasons:
        gs = g[g.season == s]
        if not len(gs): continue
        days_ = np.sort(gs.t.floordiv(1).unique()); n_ck = 6
        cks = set(days_[[int(len(days_) * q) for q in np.linspace(.25, .85, n_ck)]])
        for d in days_:
            R, hfa = rate_day(s, d)
            m = (g.season == s) & (g.t.floordiv(1) == d)
            for i in np.where(m)[0]:
                x = R.get(g.home[i], 0.0) - R.get(g.away[i], 0.0) + (0 if g.neutral[i] else hfa); X[i] = x
            if d in cks: CK.append((s, d, dict(R)))
    return X, CK


def m_bfs(g, p):
    teams = sorted(set(g.home) | set(g.away))
    return lambda s, d: fit(g, teams, d, p, season=s)


def m_srs(g, lam=1.0):
    teams = sorted(set(g.home) | set(g.away)); p = dict(cap=1e9, win_w=0.0, half=1e9, carry=0.0, lam=lam)
    return lambda s, d: fit(g, teams, d, p, season=s)


def m_record(g):
    def f(s, d):
        gs = g[(g.season == s) & (g.t < d)]
        w = {}; n = {}
        for h, a, m in zip(gs.home, gs.away, gs.margin):
            n[h] = n.get(h, 0) + 1; n[a] = n.get(a, 0) + 1
            w[h] = w.get(h, 0) + (m > 0) + .5 * (m == 0); w[a] = w.get(a, 0) + (m < 0) + .5 * (m == 0)
        return {t: (w[t] + 1) / (n[t] + 2) - .5 for t in n}, 0.0
    return f


def elo_run(g, K, hfa, rev, mov):
    """Elo through all games in order: returns the pre-game gap (home edge included) per game and ratings at checkpoints"""
    R = {}; last_season = {}; X = np.zeros(len(g)); RS = []
    for i, (s, h, a, m, neu) in enumerate(zip(g.season, g.home, g.away, g.margin, g.neutral)):
        for t in (h, a):
            if t not in R: R[t] = 1500.0
            if last_season.get(t, s) != s: R[t] = 1500 + (R[t] - 1500) * (1 - rev)
            last_season[t] = s
        d = R[h] - R[a] + (0 if neu else hfa); X[i] = d
        e = 1 / (1 + 10 ** (-d / 400)); res = 1.0 if m > 0 else 0.0 if m < 0 else 0.5
        mult = math.log(abs(m) + 1) * (2.2 / (abs(d) * .001 + 2.2)) if mov else 1.0
        R[h] += K * mult * (res - e); R[a] -= K * mult * (res - e)
        RS.append(None)
    return X


def elo_ratings_at(g, K, hfa, rev, mov, s, d):
    gg = g[(g.t < d) & (g.season <= s)]
    R = {}; last_season = {}
    for (ss, h, a, m, neu) in zip(gg.season, gg.home, gg.away, gg.margin, gg.neutral):
        for t in (h, a):
            if t not in R: R[t] = 1500.0
            if last_season.get(t, ss) != ss: R[t] = 1500 + (R[t] - 1500) * (1 - rev)
            last_season[t] = ss
        dd = R[h] - R[a] + (0 if neu else hfa); e = 1 / (1 + 10 ** (-dd / 400)); res = 1.0 if m > 0 else 0.0 if m < 0 else 0.5
        mult = math.log(abs(m) + 1) * (2.2 / (abs(dd) * .001 + 2.2)) if mov else 1.0
        R[h] += K * mult * (res - e); R[a] -= K * mult * (res - e)
    return R


def rank_acc(g, CK, teams_ok=None):
    """Spearman between the ratings at a checkpoint and each team's margin per game over the rest of that season"""
    out = []
    for s, d, R in CK:
        fut = g[(g.season == s) & (g.t >= d) & ~g.post]
        mg = {}
        for h, a, m in zip(fut.home, fut.away, fut.margin):
            mg.setdefault(h, []).append(m); mg.setdefault(a, []).append(-m)
        ts = [t for t in mg if len(mg[t]) >= 3 and t in R and (teams_ok is None or t in teams_ok)]
        if len(ts) < 8: continue
        out.append(spearmanr([R[t] for t in ts], [np.mean(mg[t]) for t in ts]).correlation)
    return float(np.mean(out)) if out else None


def evaluate(sport, tune=True, quick=False):
    g = load(sport); tr, te = SPLIT[sport]
    tr = [s for s in tr if s in set(g.season)]; te = [s for s in te if s in set(g.season)]
    y = (g.margin > 0).astype(float).to_numpy(); ok = (g.margin != 0).to_numpy()
    istr = g.season.isin(tr).to_numpy() & ok; iste = g.season.isin(te).to_numpy() & ok
    fbs = set(g.home[g.get("fbs_h", pd.Series(False, index=g.index)).astype(bool)]) if sport == "ncaaf" else None
    res = {"sport": sport, "train": [min(tr), max(tr)], "test": [min(te), max(te)], "methods": {}}
    t0 = time.time()

    def run_bfs(p, seasons):
        X, CK = walk(g, seasons, m_bfs(g, p)); return X, CK
    # ---- BFS: coordinate search on the training seasons (log loss after fitting the scale)
    p = dict(PARAMS[sport])
    grid = {"half": [45, 90, 150, 250, 400], "carry": [.15, .3, .45, .6, .8], "lam": [1, 2, 4, 8],
            "cap": [p["cap"] * f for f in (.5, .75, 1, 1.5, 2.5)], "win_w": [0, p["cap"] * .03, p["cap"] * .07, p["cap"] * .15]}
    def loss(pp):
        X, _ = run_bfs(pp, tr[-5:] if sport == "ncaam" else tr); m = istr & ~np.isnan(X)
        sc = logit_fit(X[m], y[m]); return scores(1 / (1 + np.exp(-sc * X[m])), y[m])["logloss"], sc
    if tune and not quick:
        best, sc = loss(p)
        for _ in range(2):
            for k, vals in grid.items():
                for v in vals:
                    q = dict(p); q[k] = v; l_, s_ = loss(q)
                    if l_ < best - 1e-5: best, p, sc = l_, q, s_
                print(f"  {sport} BFS tuning: {k} -> {p[k]:.3g} (train log loss {best:.4f}) [{time.time()-t0:.0f}s]", flush=True)
        p["scale"] = sc
    X, CK = run_bfs(p, tr + te)
    sc = logit_fit(X[istr & ~np.isnan(X)], y[istr & ~np.isnan(X)]); p["scale"] = round(float(sc), 4)
    m = iste & ~np.isnan(X)
    res["methods"]["BFS"] = {**scores(1 / (1 + np.exp(-sc * X[m])), y[m]), "rank_acc": rank_acc(g, [c for c in CK if c[0] in te], fbs), "params": {k: round(float(v), 4) for k, v in p.items()}}
    PB = 1 / (1 + np.exp(-sc * X))
    # ---- SRS (this season only, no recency or caps)
    Xs, CKs = walk(g, tr + te, m_srs(g)); ms = istr & ~np.isnan(Xs); scs = logit_fit(Xs[ms], y[ms]); m2 = iste & ~np.isnan(Xs)
    res["methods"]["SRS"] = {**scores(1 / (1 + np.exp(-scs * Xs[m2])), y[m2]), "rank_acc": rank_acc(g, [c for c in CKs if c[0] in te], fbs)}
    # ---- Record
    Xr, CKr = walk(g, tr + te, m_record(g)); mr = istr & ~np.isnan(Xr)
    # home edge for the record method: fit a logit with intercept
    from sklearn.linear_model import LogisticRegression
    lr = LogisticRegression(C=1e6).fit(np.c_[Xr[mr]], y[mr]); m3 = iste & ~np.isnan(Xr)
    res["methods"]["Record"] = {**scores(lr.predict_proba(np.c_[Xr[m3]])[:, 1], y[m3]), "rank_acc": rank_acc(g, [c for c in CKr if c[0] in te], fbs)}
    # ---- Elo, tuned on the training seasons
    bestE = None
    Ks = {"nfl": [15, 20, 25, 30], "nba": [12, 16, 20, 25], "nhl": [4, 6, 8, 12], "mlb": [2, 3, 4, 6], "ncaaf": [20, 25, 30, 40], "ncaam": [16, 20, 25, 32], "wnba": [12, 16, 20, 25]}[sport]
    Hs = {"nfl": [40, 55, 65], "nba": [60, 80, 100], "nhl": [20, 35, 50], "mlb": [15, 25, 35], "ncaaf": [55, 70, 90], "ncaam": [60, 85, 110], "wnba": [40, 60, 80]}[sport]
    for K in Ks:
        for hf in Hs:
            for rev in ([.25, .4, .55] if not quick else [.33]):
                for mov in (True, False):
                    Xe = elo_run(g, K, hf, rev, mov); me = istr
                    l_ = scores(1 / (1 + 10 ** (-Xe[me] / 400)), y[me])["logloss"]
                    if bestE is None or l_ < bestE[0]: bestE = (l_, K, hf, rev, mov)
    _, K, hf, rev, mov = bestE; Xe = elo_run(g, K, hf, rev, mov)
    CKe = [(s, d, elo_ratings_at(g, K, hf, rev, mov, s, d)) for (s, d, _) in CK if s in te]
    res["methods"]["Elo"] = {**scores(1 / (1 + 10 ** (-Xe[iste] / 400)), y[iste]), "rank_acc": rank_acc(g, CKe, fbs), "params": {"K": K, "home": hf, "revert": rev, "mov": mov}}
    # ---- the AP poll (college football: games with a ranked team; the better-ranked team picked) and Vegas (NFL)
    if sport == "ncaaf":
        rh = g.rank_h.fillna(99).to_numpy(); ra = g.rank_a.fillna(99).to_numpy(); mm = iste & ((rh < 99) | (ra < 99)) & (rh != ra)
        res["methods"]["AP poll"] = {"picked": float(np.mean((rh[mm] < ra[mm]) == (y[mm] == 1))), "games": int(mm.sum()),
                                     "BFS on the same games": float(np.mean((PB[mm] > .5) == (y[mm] == 1)))}
    if sport == "nfl":
        sp = g.spread.to_numpy(float); mv = iste & ~np.isnan(sp); sv = logit_fit(sp[istr & ~np.isnan(sp)], y[istr & ~np.isnan(sp)])
        res["methods"]["Vegas (closing spread)"] = {**scores(1 / (1 + np.exp(-sv * sp[mv])), y[mv])}
    # ---- BFS final: the ridge rating gap, the Elo gap and rest, combined by a logistic model fit on the training seasons
    from sklearn.linear_model import LogisticRegression as LR
    F = np.c_[X, Xe / 25.0, situ(g, sport)]; okf = ~np.isnan(F).any(axis=1)
    lr2 = LR(C=1e4).fit(F[istr & okf], y[istr & okf]); m4 = iste & okf
    PBF = lr2.predict_proba(F[m4])[:, 1]
    coef = [round(float(c), 4) for c in lr2.coef_[0]] + [round(float(lr2.intercept_[0]), 4)]
    # its ranking: the two ratings combined with the same weights (in BFS points)
    a_, b_ = lr2.coef_[0][0], lr2.coef_[0][1]
    CKc = [(s, d, {t: R[t] + (b_ / a_) * ((E.get(t, 1500) - 1500) / 25.0) for t in R}) for (s, d, R), (_, _, E) in zip([c for c in CK if c[0] in te], CKe)]
    res["methods"]["BFS (ratings + Elo + rest)"] = {**scores(PBF, y[m4]), "rank_acc": rank_acc(g, CKc, fbs), "coef": coef}
    if sport == "ncaaf":
        mm = iste & okf & ((g.rank_h.fillna(99).to_numpy() < 99) | (g.rank_a.fillna(99).to_numpy() < 99)) & (g.rank_h.fillna(99).to_numpy() != g.rank_a.fillna(99).to_numpy())
        res["methods"]["AP poll"]["BFS final on the same games"] = float(np.mean((lr2.predict_proba(F[mm])[:, 1] > .5) == (y[mm] == 1)))
    res["seconds"] = round(time.time() - t0)
    return res


if __name__ == "__main__":
    sports = sys.argv[1:] or ["nba", "nhl", "mlb", "ncaaf", "ncaam", "nfl"]
    out_f = os.path.join(os.path.dirname(os.path.abspath(__file__)), "results_power.json")
    R = json.load(open(out_f)) if os.path.exists(out_f) else {}
    for s in sports:
        print("==", s, flush=True); r = evaluate(s); R[s] = r
        for k, v in r["methods"].items(): print(f"  {k:24s} {json.dumps({a: (round(b, 4) if isinstance(b, float) else b) for a, b in v.items() if a != 'params'})}", flush=True)
        print("  BFS params:", r["methods"]["BFS"].get("params"), "| Elo:", r["methods"]["Elo"].get("params"), flush=True)
        json.dump(R, open(out_f, "w"), indent=1)
