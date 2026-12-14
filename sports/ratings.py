"""BFS Power Ratings: one rating engine for every team sport (NFL, NBA, NHL, MLB, college football, men's college
basketball). A team's rating is how many points (runs, goals) better than an average team it is on a neutral field.

How it works (research/bt_power.py tests every piece on past seasons, walk-forward, before it is used):
  1. Every game's margin is shrunk for blowouts: m' = cap * tanh(m / cap), so running up the score counts less, and a
     win also earns a small bonus (win_w, in points), because winning close games is partly skill.
  2. Ratings are a ridge regression of those margins on (home team - away team), with a home edge (zero at neutral
     sites), solved over this season's games plus last season's, each game weighted by how recent it is (half-life in
     days; last season's games count carry times as much). Ridge pulls teams with few games toward average.
  3. A win chance comes from the rating gap: P(home wins) = 1 / (1 + exp(-scale * (R_home - R_away + home edge))), with
     scale fit on training seasons.
Parameters per sport are chosen on training seasons only (research/bt_power.py) and stored in PARAMS.
"""
import math
import numpy as np

# tuned in research/bt_power.py on the training seasons (see results_power.json); test seasons were never used to choose them
PARAMS = {
    "nfl":   dict(cap=21.0, win_w=1.5, half=60.0, carry=0.35, lam=3.0, scale=0.150),
    "nba":   dict(cap=20.0, win_w=1.0, half=150.0, carry=0.45, lam=4.0, scale=0.187),
    "wnba":  dict(cap=50.0, win_w=0.0, half=150.0, carry=0.30, lam=1.0, scale=0.1273),
    "soccer": dict(cap=50.0, win_w=0.0, half=600.0, carry=0.75, lam=4.0, scale=1.0309),   # research/soccer_bt.py
    "nhl":   dict(cap=3.0,  win_w=0.3, half=70.0, carry=0.50, lam=3.0, scale=0.700),
    "mlb":   dict(cap=5.0,  win_w=0.3, half=80.0, carry=0.45, lam=5.0, scale=0.450),
    "ncaaf": dict(cap=28.0, win_w=2.0, half=60.0, carry=0.30, lam=2.0, scale=0.120),
    "ncaam": dict(cap=20.0, win_w=1.0, half=45.0, carry=0.30, lam=2.0, scale=0.140),
}


def shrink(m, cap, win_w):
    """a game's margin after the blowout cap, plus the win bonus"""
    m = np.asarray(m, dtype=float)
    return cap * np.tanh(m / cap) + win_w * np.sign(m)


def fit(games, teams, asof, p, home_col="home", away_col="away", margin_col="margin", t_col="t", season_col="season",
        neutral_col="neutral", season=None):
    """Ratings as of time `asof` (days) from games before it. games: a DataFrame with home, away, margin (home - away),
    t (days), season, neutral. Returns (ratings dict team -> points, home edge)."""
    g = games[games[t_col] < asof]
    if season is not None: g = g[g[season_col] >= season - 1]
    if not len(g): return {t: 0.0 for t in teams}, 0.0
    idx = {t: i for i, t in enumerate(teams)}
    n = len(teams)
    age = asof - g[t_col].to_numpy(float)
    w = 0.5 ** (age / p["half"])
    if season is not None: w = w * np.where(g[season_col].to_numpy() < season, p["carry"], 1.0)
    y = shrink(g[margin_col].to_numpy(float), p["cap"], p["win_w"])
    hi = g[home_col].map(idx).to_numpy(); ai = g[away_col].map(idx).to_numpy()
    hfa = (~g[neutral_col].to_numpy(bool)).astype(float)
    # normal equations for [ratings (n), home edge (1)]: (X'WX + lam*I) b = X'Wy, X row = e_home - e_away (+ hfa)
    A = np.zeros((n + 1, n + 1)); b = np.zeros(n + 1)
    np.add.at(A, (hi, hi), w); np.add.at(A, (ai, ai), w); np.add.at(A, (hi, ai), -w); np.add.at(A, (ai, hi), -w)
    np.add.at(A, (hi, n), w * hfa); np.add.at(A, (n, hi), w * hfa); np.add.at(A, (ai, n), -w * hfa); np.add.at(A, (n, ai), -w * hfa)
    A[n, n] += (w * hfa * hfa).sum()
    np.add.at(b, hi, w * y); np.add.at(b, ai, -w * y); b[n] += (w * hfa * y).sum()
    A[np.arange(n), np.arange(n)] += p["lam"]
    A[n, n] += 1e-3
    sol = np.linalg.solve(A, b)
    r = sol[:n] - sol[:n].mean()
    return {t: float(r[i]) for t, i in idx.items()}, float(sol[n])


def win_prob(r_home, r_away, hfa, scale, neutral=False):
    d = r_home - r_away + (0.0 if neutral else hfa)
    return 1.0 / (1.0 + math.exp(-scale * d))


def sos(games, ratings, team, home_col="home", away_col="away"):
    """strength of schedule: the average rating of a team's opponents in `games`"""
    opp = list(games.loc[games[home_col] == team, away_col]) + list(games.loc[games[away_col] == team, home_col])
    return float(np.mean([ratings.get(o, 0.0) for o in opp])) if opp else 0.0
