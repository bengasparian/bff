"""Box Plus/Minus 2.0 and VORP, from ESPN box scores, following Basketball-Reference's published method
(https://www.basketball-reference.com/about/bpm2.html). Checked against Basketball-Reference's 2025-26 numbers in
research/bpm_check.py.

Every rate below is "per 100 of the team's possessions while the player is on the floor":
  on-floor possessions = team possessions x minutes / (team minutes / 5)
Steps (all from the BPM 2.0 page):
  1. Position (1 = point guard ... 5 = center) = 2.130 + 8.668 %TRB - 2.486 %STL + 0.992 %PF - 3.536 %AST + 1.667 %BLK,
     where %X is the player's share of his team's X while he is on the floor; blended with 50 minutes at his listed position,
     kept between 1 and 5, and shifted so every team's minute-weighted average is 3.
  2. Offensive role (1 = creator ... 5 = receiver) = 6.00 - 6.642 %AST - 8.544 %threshold points, where threshold points are
     points scored above a shooting threshold 0.33 points per true shot attempt below the team's average; blended with 50
     minutes at 4.0, kept between 1 and 5, team average 3.
  3. Raw BPM = sum of coefficient x stat per 100, coefficients slide between the point-guard and center values with position
     (and between creator and receiver values with role for shot attempts), plus a position constant and a role constant.
     Points are first adjusted for the team's shooting: pts - TSA x (team points per TSA - BASE).
  4. Team adjustment: one constant per team so that sum(BPM x share of minutes x 5) equals the team's net rating per 100
     possessions plus 0.35/2 x its average lead (approximated here as half the average final margin: ESPN box scores have no
     running score). OBPM is adjusted the same way to the team's offensive rating minus the league's. DBPM = BPM - OBPM.
  5. VORP = (BPM + 2.0) x share of team minutes x (team games / season games).
BASE (the regression's baseline points per shot attempt) is not printed on the page; it was set to the value that best
reproduces Basketball-Reference's 2025-26 BPM (research/bpm_check.py)."""
import numpy as np, pandas as pd

BASE = 1.01
POSN = {"PG": 1, "SG": 2, "G": 1.5, "SF": 3, "GF": 2.5, "F": 3.5, "PF": 4, "FC": 4.5, "C": 5}
# (point guard, center) coefficients per 100 possessions: BPM and OBPM
CO = {"pts": (.860, .860), "tpm": (.389, .389), "ast": (.580, 1.034), "tov": (-.964, -.964), "orb": (.613, .181), "drb": (.116, .181),
      "stl": (1.369, 1.008), "blk": (1.327, .703), "pf": (-.367, -.367)}
CR = {"fga": (-.560, -.780), "fta": (-.246, -.343)}
OCO = {"pts": (.605, .605), "tpm": (.477, .477), "ast": (.476, .476), "tov": (-.579, -.882), "orb": (.606, .422), "drb": (-.112, .103),
       "stl": (.177, .294), "blk": (.725, .097), "pf": (-.439, -.439)}
OCR = {"fga": (-.330, -.472), "fta": (-.145, -.208)}
COLS = {"points": "pts", "three_point_field_goals_made": "tpm", "assists": "ast", "turnovers": "tov", "offensive_rebounds": "orb",
        "defensive_rebounds": "drb", "steals": "stl", "blocks": "blk", "fouls": "pf", "field_goals_attempted": "fga", "free_throws_attempted": "fta",
        "field_goals_made": "fgm", "free_throws_made": "ftm", "rebounds": "trb", "minutes": "mp", "three_point_field_goals_attempted": "tpa"}


def lerp(c, x):
    return c[0] + (x - 1) / 4 * (c[1] - c[0])


def center(v, w, team, k):
    """clamp to [1, 5] and shift each team to a minute-weighted average of 3, repeated because of the clamp"""
    v = v.copy()
    for _ in range(25):
        v = v.clip(1, 5); m = (v * w).groupby(team).sum() / w.groupby(team).sum()
        if (m - 3).abs().max() < 1e-6: break
        v = v - team.map(m - 3)
    return v.clip(1, 5)


def team_games(d):
    """team totals per game, the opponent's, and possessions (Basketball-Reference's possession estimate)"""
    g = d.groupby(["game_id", "team_id"])[list(COLS.values())].sum()
    g["margin"] = d.groupby(["game_id", "team_id"]).apply(lambda x: float(x.team_score.iloc[0]) - float(x.opponent_team_score.iloc[0]), include_groups=False)
    o = g.reset_index().merge(g.reset_index(), on="game_id", suffixes=("", "_o"))
    o = o[o.team_id != o.team_id_o].set_index(["game_id", "team_id"])
    half = lambda a, b: a.fga + .4 * a.fta - 1.07 * (a.orb / (a.orb + b.drb)).fillna(0) * (a.fga - a.fgm) + a.tov
    A = o[[c for c in o.columns if not c.endswith("_o") and c != "team_id_o"]]; Bo = o[[c for c in o.columns if c.endswith("_o")]].rename(columns=lambda c: c[:-2])
    o["poss"] = .5 * (half(A, Bo) + half(Bo, A))
    return o


def compute(d, season_games=82, game_min=48):
    """d: ESPN player box scores of one regular season. Returns one row per player-team stint."""
    d = d[~d.did_not_play.fillna(False).astype(bool)].copy()
    for c, k in COLS.items(): d[k] = pd.to_numeric(d[c], errors="coerce").fillna(0)
    d = d[d.mp > 0]
    G = team_games(d)
    T = G.groupby(level="team_id").agg(gp=("poss", "size"), poss=("poss", "sum"), mp=("mp", "sum"), pts=("pts", "sum"), pts_o=("pts_o", "sum"),
                                       margin=("margin", "mean"), **{k: (k, "sum") for k in ("trb", "stl", "pf", "ast", "blk", "fga", "fta", "fgm", "trb_o", "drb_o", "orb", "drb")})
    T["ortg"] = 100 * T.pts / T.poss; T["drtg"] = 100 * T.pts_o / T.poss
    lg_ortg = 100 * T.pts.sum() / T.poss.sum()
    T["tsa"] = T.fga + .44 * T.fta; T["ppt"] = T.pts / T.tsa
    P = d.groupby(["athlete_id", "team_id"]).agg(n=("athlete_display_name", "last"), pos=("athlete_position_abbreviation", "last"), gp=("game_id", "nunique"),
                                                **{k: (k, "sum") for k in set(COLS.values())}).reset_index()
    tm = P.team_id
    f = P.mp / (tm.map(T.mp) / 5)                         # share of the team's minutes (1 = every minute)
    onp = tm.map(T.poss) * f                              # team possessions with the player on the floor
    sh = lambda k: P[k] / (tm.map(T[k]) * f)              # share of the team's stat while on the floor
    P["tsa"] = P.fga + .44 * P.fta
    lp = P.pos.map(POSN).fillna(3)
    pos = 2.130 + 8.668 * sh("trb") - 2.486 * sh("stl") + .992 * sh("pf") - 3.536 * sh("ast") + 1.667 * sh("blk")
    pos = (pos * P.mp + lp * 50) / (P.mp + 50)
    pos = center(pos, P.mp, tm, "pos")
    thr = P.pts - P.tsa * (tm.map(T.ppt) - .33); tthr = tm.map(T.pts - T.tsa * (T.ppt - .33))
    role = 6.00 - 6.642 * sh("ast") - 8.544 * thr / (tthr * f)
    role = (role * P.mp + 4.0 * 50) / (P.mp + 50)
    role = center(role, P.mp, tm, "role")
    per = lambda k: 100 * P[k] / onp
    adj = P.pts - P.tsa * (tm.map(T.ppt) - BASE)
    x = {k: per(k) for k in ("tpm", "ast", "tov", "orb", "drb", "stl", "blk", "pf", "fga", "fta")}; x["pts"] = 100 * adj / onp

    def raw(co, cr, pc, rc):
        r = sum(lerp(co[k], pos) * x[k] for k in co) + sum(lerp(cr[k], role) * x[k] for k in cr)
        return r + np.where(pos < 3, pc * (3 - pos) / 2, 0) + rc * (role - 3)
    rb = raw(CO, CR, -.818, 2.774 / 2); ro = raw(OCO, OCR, -1.698, .860 / 2)
    lead = .35 / 2 * (tm.map(T.margin) / 2)
    tgt = tm.map(T.ortg - T.drtg) + lead; otgt = tm.map(T.ortg) - lg_ortg + lead / 2
    w = f
    P["bpm"] = rb + (tgt - (rb * w).groupby(tm).transform("sum")) / 5
    P["obpm"] = ro + (otgt - (ro * w).groupby(tm).transform("sum")) / 5
    P["dbpm"] = P.bpm - P.obpm
    P["vorp"] = (P.bpm + 2.0) * f * tm.map(T.gp) / season_games
    P["position"] = pos; P["role"] = role
    # the rest of the advanced line
    P["ts"] = P.pts / (2 * P.tsa)
    P["efg"] = (P.fgm + .5 * P.tpm) / P.fga
    P["usg"] = 100 * (P.fga + .44 * P.fta + P.tov) / (tm.map(T.fga + .44 * T.fta) + tm.map(G.groupby(level="team_id").tov.sum())) / f
    P["astp"] = 100 * P.ast / (tm.map(T.fgm) * f - P.fgm)
    P["trbp"] = 100 * P.trb / ((tm.map(T.trb) + tm.map(T.trb_o)) * f)
    lg_ppt = T.pts.sum() / T.tsa.sum()
    P["sva"] = 100 * (P.pts - lg_ppt * P.tsa) / onp      # BFS Shot Value Added per 100 possessions
    P["sva_tot"] = P.pts - lg_ppt * P.tsa
    P["min_share"] = f
    return P, {"lg_ts": float(lg_ppt / 2), "lg_ortg": float(lg_ortg)}


def combine(P):
    """one row per player: stints combined (minute-weighted rates, summed totals), like Basketball-Reference's "2TM" rows"""
    w = P.mp
    def agg(x):
        ww = x.mp.sum() or 1
        o = {k: (x[k] * x.mp).sum() / ww for k in ("bpm", "obpm", "dbpm", "position", "role", "usg", "astp", "trbp", "sva")}
        tsa = x.tsa.sum()
        o.update(vorp=x.vorp.sum(), mp=x.mp.sum(), gp=x.gp.sum(), n=x.n.iloc[-1], team=x.sort_values("mp").team_id.iloc[-1], sva_tot=x.sva_tot.sum(),
                 ts=x.pts.sum() / (2 * tsa) if tsa else np.nan, efg=(x.fgm.sum() + .5 * x.tpm.sum()) / x.fga.sum() if x.fga.sum() else np.nan,
                 pts=x.pts.sum(), tsa=tsa)
        return pd.Series(o)
    return P.groupby("athlete_id").apply(agg, include_groups=False)
