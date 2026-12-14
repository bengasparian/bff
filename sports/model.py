"""The BFS power model, exactly as tested in research/bt_power.py:

  win chance P(home) = 1 / (1 + exp(-(a*X + b*Xe/25 + c . situation + d)))
    X  = BFS ridge rating gap (sports/ratings.py) + its home edge (zero at neutral sites)
    Xe = Elo gap (FiveThirtyEight-style, margin-of-victory multiplier, preseason reversion) + Elo's home edge
    situation = rest: back-to-backs and days of rest (NBA, NHL, MLB, college hoops); rest-day difference (football)
  a, b, c, d are a logistic regression fit on the training seasons only; the test seasons scored it.

  BFS Power (the number in the rankings) puts both ratings on one scale, in points (goals, runs) better than an average
  team on a neutral field: Power = (a*R + b*(Elo - 1500)/25 + k*A) / s, centred on this season's teams, where s is the slope
  of the ridge rating alone (so a point of Power is worth what a point of rating is) and A is a third rating where tests
  showed it helps (NHL: shots on goal; NFL: the betting market's closing spreads; k = 0 elsewhere). Then
  P(home) = 1 / (1 + exp(-(s * (Power_home - Power_away + home edge) + c . situation + d))), the same number.
"""
import os, json, math
import numpy as np
from .ratings import fit, shrink

HERE = os.path.dirname(os.path.abspath(__file__))
PARAMS = json.load(open(os.path.join(HERE, "params.json")))


def situ_row(sport, rest_h, rest_a):
    """the situation features for one game (rest in days, capped as in the backtest)"""
    if sport in ("nfl", "ncaaf"):
        return [(min(max(rest_h, 4), 14) - min(max(rest_a, 4), 14)) / 7.0]
    b2b = lambda r: 1.0 if r < 1.6 else 0.0
    return [b2b(rest_a) - b2b(rest_h), min(max(rest_h, 0), 4) - min(max(rest_a, 0), 4)]


def add_rest(g):
    """days since each team's previous game (capped at 30), for every row in time order (completed and upcoming)"""
    g = g.sort_values("t", kind="mergesort").reset_index(drop=True)
    last = {}; rh = []; ra = []
    for h, a, t in zip(g.home, g.away, g.t):
        rh.append(min(t - last.get(h, t - 30), 30)); ra.append(min(t - last.get(a, t - 30), 30)); last[h] = t; last[a] = t
    g["rest_h"] = rh; g["rest_a"] = ra
    return g


def elo(g, K, home, revert, mov):
    """Elo through completed games in time order. Returns (pre-game gap per row incl. home edge, final ratings,
    history {team: [(t, rating after the game)]}, the season each team last played)"""
    R = {}; last_s = {}; X = np.zeros(len(g)); H = {}
    for i, (s, h, a, m, neu, t) in enumerate(zip(g.season, g.home, g.away, g.margin, g.neutral, g.t)):
        for tm in (h, a):
            if tm not in R: R[tm] = 1500.0
            if last_s.get(tm, s) != s: R[tm] = 1500 + (R[tm] - 1500) * (1 - revert)
            last_s[tm] = s
        d = R[h] - R[a] + (0 if neu else home); X[i] = d
        e = 1 / (1 + 10 ** (-d / 400)); res = 1.0 if m > 0 else 0.0 if m < 0 else 0.5
        mult = math.log(abs(m) + 1) * (2.2 / (abs(d) * .001 + 2.2)) if mov else 1.0
        R[h] += K * mult * (res - e); R[a] -= K * mult * (res - e)
        H.setdefault(h, []).append((t, R[h])); H.setdefault(a, []).append((t, R[a]))
    return X, R, H, last_s


def elo_now(R, last_s, season, revert):
    """ratings for the current season (a team that has not played yet this season gets the preseason reversion)"""
    return {t: (r if last_s.get(t) == season else 1500 + (r - 1500) * (1 - revert)) for t, r in R.items()}


def elo_at(H, t_cut, season_start, revert):
    """each team's Elo just before time t_cut (reverted if it has not played since the season started)"""
    out = {}
    for tm, hist in H.items():
        prev = [r for (t, r) in hist if t < t_cut]
        if not prev: continue
        r = prev[-1]
        played = any(season_start <= t < t_cut for (t, _) in hist)
        out[tm] = r if played else 1500 + (r - 1500) * (1 - revert)
    return out


class Model:
    """the fitted model for one sport. BFS Power is in points-equivalents: (a*R + b*(Elo-1500)/25) / s, where s is the slope
    of the ridge ratings alone, so 1 point of Power moves the odds as much as 1 point of rating would on its own."""
    def __init__(self, sport):
        self.sport = sport; P = PARAMS[sport]
        self.p = P["bfs"]; self.e = P["elo"]; c = P["coef"]
        # a third rating, where testing showed it adds accuracy (research/nhl_shots.py, research/nfl_market.py):
        #   NHL: a shot rating (the same ridge regression on shots-on-goal margins), NFL: a market rating (on earlier
        #   games' closing point spreads). Its weight k comes from the same logistic fit as a, b, c, d.
        self.aux = None; self.aux_kind = None; self.k = 0.0; self.line = None
        if sport == "nhl" and P.get("shots"): self.aux, self.aux_kind, c = P["shots"]["rating"], "shots", P["shots"]["coef"]
        elif sport == "nfl" and P.get("market"): self.aux, self.aux_kind, c = P["market"]["rating"], "market", P["market"]["with_rating"]
        if sport == "nfl" and P.get("market"): self.line = P["market"]["with_spread"]     # a game with a betting line
        if self.aux: self.a, self.b = c[0], c[1]; self.c = c[2:-2]; self.k = c[-2]; self.d = c[-1]
        else: self.a, self.b = c[0], c[1]; self.c = c[2:-1]; self.d = c[-1]
        self.s = float(self.p["scale"])

    def power(self, R, E, teams, A=None):
        """BFS Power for `teams` (not yet centred); A = the third rating (shots or market), when the sport has one"""
        A = A or {}
        return {t: (self.a * R.get(t, 0.0) + self.b * (E.get(t, 1500.0) - 1500.0) / 25.0 + self.k * A.get(t, 0.0)) / self.s for t in teams}

    def home_edge(self, hfa_ridge, hfa_aux=0.0):
        """the home edge on the Power scale"""
        return (self.a * hfa_ridge + self.b * self.e["home"] / 25.0 + self.k * hfa_aux) / self.s

    def aux_ratings(self, ga, teams, asof, season):
        """the third rating as of `asof` (ratings, its home edge); nothing when the sport has none or there is no data"""
        if not self.aux or ga is None or not len(ga): return {}, 0.0
        return fit(ga, teams, asof, self.aux, season=season)

    def prob(self, P_h, P_a, hfa_power, neutral, rest_h, rest_a):
        z = self.s * (P_h - P_a + (0.0 if neutral else hfa_power)) + float(np.dot(self.c, situ_row(self.sport, rest_h, rest_a))) + self.d
        return 1.0 / (1.0 + math.exp(-z))

    def prob_raw(self, X, Xe, rest_h, rest_a, Xa=0.0):
        """from the separate gaps, each with its own home edge (walk-forward checks)"""
        z = self.a * X + self.b * Xe / 25.0 + self.k * Xa + float(np.dot(self.c, situ_row(self.sport, rest_h, rest_a))) + self.d
        return 1.0 / (1.0 + math.exp(-z))

    def prob_line(self, X, Xe, rest_h, rest_a, spread):
        """NFL, a game with a betting line: BFS's ratings plus the line (spread > 0 = home favored by that many points).
        Tested on 2019-2025: log loss 0.610 against 0.636 for the ratings alone and 0.608 for the line alone."""
        L = self.line
        z = L[0] * X + L[1] * Xe / 25.0 + float(np.dot(L[2:3], situ_row(self.sport, rest_h, rest_a))) + L[3] * spread + L[4]
        return 1.0 / (1.0 + math.exp(-z))

    def ratings(self, g, teams, asof, season):
        return fit(g, teams, asof, self.p, season=season)


def off_def(g, teams, asof, season, half, carry, lam=3.0):
    """offense and defense ratings (points scored / allowed per game vs an average team, home edge removed), with the same
    recency weighting: score_home = mu + off_h - def_a + h/2, score_away = mu + off_a - def_h - h/2 (ridge)"""
    g = g[(g.t < asof) & (g.season >= season - 1)]
    if not len(g) or "hs" not in g: return {}, {}
    idx = {t: i for i, t in enumerate(teams)}; n = len(teams)
    w0 = 0.5 ** ((asof - g.t.to_numpy(float)) / half) * np.where(g.season.to_numpy() < season, carry, 1.0)
    rows = []; ys = []; ws = []
    for (h, a, hs, as_, neu), w in zip(zip(g.home, g.away, g.hs, g.as_, g.neutral), w0):
        if h not in idx or a not in idx or hs is None or as_ is None or (isinstance(hs, float) and math.isnan(hs)): continue
        hh = 0.0 if neu else 0.5
        rows.append((idx[h], idx[a], hh)); ys.append(hs); ws.append(w)
        rows.append((idx[a], idx[h], -hh)); ys.append(as_); ws.append(w)
    if not rows: return {}, {}
    m = len(rows); ys = np.array(ys, float); ws = np.array(ws, float)
    # unknowns: off (n), def (n), mu, home
    A = np.zeros((2 * n + 2, 2 * n + 2)); b = np.zeros(2 * n + 2)
    for (o, dd, hh), y, w in zip(rows, ys, ws):
        x = {o: 1.0, n + dd: -1.0, 2 * n: 1.0, 2 * n + 1: hh}
        for i, vi in x.items():
            b[i] += w * vi * y
            for j, vj in x.items(): A[i, j] += w * vi * vj
    for i in range(2 * n): A[i, i] += lam
    A[2 * n + 1, 2 * n + 1] += 1e-3
    s = np.linalg.solve(A, b)
    off = s[:n] - s[:n].mean(); de = s[n:2 * n] - s[n:2 * n].mean()
    return {t: float(off[i]) for t, i in idx.items()}, {t: float(de[i]) for t, i in idx.items()}
