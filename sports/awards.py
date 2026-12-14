"""BFS award races (added to data/leaders.json by sports/leaders.py).

Every ladder below was tested on past seasons against the real winners before it went on the site; the weights come
from the research/ scripts (chosen on the older seasons, scored on the newer ones) and the page shows that record.
  - NFL MVP:  z(total EPA: passing + rushing + receiving) + w x z(team win %)            research/nfl_mvp_bt.py
  - NFL DPOY: z(sacks) + a z(QB hits) + d z(tackles for loss) + w z(team win %)           research/nfl_opoy_dpoy_bt.py
  - NBA MVP:  z(Game Score per game) + w x z(team win %), 65-game rule                     research/mvp_bt.py (in leaders.py)
  - WNBA MVP: the same, on WNBA box scores                                                research/wnba_mvp_bt.py
  - NHL Hart: skaters z(points), goalies k x z(goals saved above average)                  research/nhl_hart_bt.py
  - College basketball Player of the Year: z(Game Score) + w z(win %) + v z(schedule-adjusted margin)   research/ncaam_poy_bt.py
Awards that are decided by one statistic are shown as that race, exactly: the Art Ross (points), the Rocket Richard (goals)
and each soccer league's Golden Boot (goals). When a season is over, the winners come from sports/award_winners.json.
"""
import os, json, datetime, unicodedata, re
import numpy as np, pandas as pd
from scipy.sparse import csr_matrix
from scipy.sparse.linalg import lsqr
from . import sources as S

OUT = os.environ.get("BFS_OUT", "data")
HERE = os.path.dirname(os.path.abspath(__file__))
RES = os.path.join(HERE, "..", "research")
NFLV = "https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_{y}.parquet"
NFL_AB = {"LA": "LAR", "WAS": "WSH"}                                  # nflverse -> ESPN team abbreviations
NHL_AB = {"LAK": "LA", "NJD": "NJ", "SJS": "SJ", "TBL": "TB"}        # NHL API -> ESPN
SOC_GAMES = {"epl": 38, "laliga": 38, "seriea": 38, "bund": 34, "ligue1": 34, "mls": 34}


def today():
    return datetime.datetime.now(datetime.timezone.utc).date()


def res(f):
    return json.load(open(os.path.join(RES, f)))


def load(name):
    try: return json.load(open(os.path.join(OUT, f"{name}.json")))
    except Exception: return None


def winners(sport, season):
    try: W = json.load(open(os.path.join(HERE, "award_winners.json")))
    except Exception: return []
    return W.get(sport, {}).get(str(season), [])


def z(x):
    x = pd.Series(x, dtype=float); s = x.std()
    return (x - x.mean()) / (s if s and s == s else 1)


def key(n):
    n = unicodedata.normalize("NFKD", str(n)).encode("ascii", "ignore").decode().lower()
    n = re.sub(r"\b(jr|sr|ii|iii|iv)\b", "", n)
    return re.sub(r"[^a-z]", "", n)


def r1(x, k=1):
    return None if x is None or x != x else round(float(x), k)


def rec(w, l, t=0):
    return f"{int(w)}-{int(l)}" + (f"-{int(t)}" if t else "")


def span(T, two_year):
    """'2019 to 2025' or '2020-21 to 2025-26' for a test block"""
    a, b = T["seasons"]
    f = (lambda y: f"{y - 1}-{str(y)[2:]}") if two_year else str
    return f"{f(a)} to {f(b)}"


def acc(T, award, two_year):
    if not T or not T.get("n"): return None
    top = "every time" if T["top3"] == T["n"] else f"in {T['top3']} of {T['n']}"
    return (f"Tested on {span(T, two_year)}: its No. 1 won the {award} in {T['no1']} of {T['n']} seasons, "
            f"and the winner was in its top 3 {top}.")


def nfl_tids():
    D = load("nfl") or {}
    return {t.get("ab"): tid for tid, t in (D.get("teams") or {}).items()}


# --------------------------------------------------------------------------------------------------------------- NFL
def nfl_season():
    d = today(); return d.year if d.month >= 9 else d.year - 1


def nfl_week_file(y):
    os.makedirs(S.CACHE, exist_ok=True); f = os.path.join(S.CACHE, f"nflv_stats_player_week_{y}.parquet")
    if not S.OFFLINE:
        try:
            b = S.get(NFLV.format(y=y), timeout=180); tmp = f + ".part"; open(tmp, "wb").write(b); os.replace(tmp, f)
        except Exception as e:
            S.STATS["fail"].append(f"nflverse week stats {y}: {e}")
    return pd.read_parquet(f) if os.path.exists(f) else None


def nfl_espn_ids():
    """nflverse's player table: NFL (gsis) id -> ESPN id, so award rows can open ESPN-based player profiles"""
    f = os.path.join(S.CACHE, "nflv_players.csv")
    if not S.OFFLINE:
        try:
            b = S.get("https://github.com/nflverse/nflverse-data/releases/download/players/players.csv", timeout=180); open(f + ".part", "wb").write(b); os.replace(f + ".part", f)
        except Exception as e:
            S.STATS["fail"].append(f"nflverse players: {e}")
    try:
        P = pd.read_csv(f, usecols=["gsis_id", "espn_id"], dtype=str).dropna()
        return {g: str(int(float(e))) for g, e in zip(P.gsis_id, P.espn_id) if str(e).replace(".0", "").isdigit()}
    except Exception:
        return {}


def nfl_rookie_seasons():
    f = os.path.join(S.CACHE, "nflv_players.csv")
    try:
        P = pd.read_csv(f, usecols=["gsis_id", "rookie_season"], dtype={"gsis_id": str}).dropna(); return dict(zip(P.gsis_id, P.rookie_season.astype(int)))
    except Exception:
        return {}


def nfl():
    y = nfl_season(); d = nfl_week_file(y); G = S.nfl_games()
    if d is None or G is None: return []
    d = d[d.season_type == "REG"].copy()
    if d.empty: return []
    d = d.copy()                                                        # one block in memory (pandas warns on a fragmented frame)
    num = [c for c in d.columns if d[c].dtype.kind in "fi"]; d[num] = d[num].fillna(0)
    d = d.assign(epa=d.passing_epa + d.rushing_epa + d.receiving_epa)
    agg = {"n": ("player_display_name", "last"), "team": ("team", "last"), "pos": ("position", "last"), "gp": ("week", "nunique"), "img": ("headshot_url", "last"),
           **{c: (c, "sum") for c in ["epa", "passing_yards", "passing_tds", "passing_interceptions", "rushing_yards", "rushing_tds", "receptions",
                                      "receiving_yards", "receiving_tds", "def_sacks", "def_qb_hits", "def_tackles_for_loss", "def_interceptions",
                                      "def_pass_defended", "def_fumbles_forced", "def_tackles_solo", "def_tackle_assists"]}}
    p = d.groupby("player_id").agg(**agg).reset_index()
    g = G[(G.season == y) & (G.game_type == "REG") & G.home_score.notna()]
    W = {}
    for r in g.itertuples():
        for t, s, o in ((r.home_team, r.home_score, r.away_score), (r.away_team, r.away_score, r.home_score)):
            a = W.setdefault(t, [0, 0, 0]); a[0 if s > o else 1 if s < o else 2] += 1
    if not W: return []
    tg = max(sum(v) for v in W.values())
    p["win"] = p.team.map(lambda t: (W[t][0] + .5 * W[t][2]) / sum(W[t]) if t in W and sum(W[t]) else np.nan)
    need = max(1, round(10 / 17 * tg))                                  # the backtest's 10 of 17 games, scaled to games played so far
    p = p[(p.gp >= need) & p.win.notna()].copy()
    T = nfl_tids(); EID = nfl_espn_ids(); final = g.week.max() >= 18 and today().month in (1, 2, 3, 4, 5, 6, 7, 8) if len(g) else False
    wins = {w["k"]: w for w in winners("nfl", y)} if final else {}

    def team(t):
        ab = NFL_AB.get(t, t); a = W.get(t, [0, 0, 0]); return ab, T.get(ab), rec(*a)          # team pages are keyed LA and WAS for the Rams and Commanders

    def row(r, line, score):
        ab, tid, rc = team(r.team)
        return {"id": r.player_id, "eid": EID.get(r.player_id), "n": r.n, "tm": ab, "tid": tid, "pos": r.pos, "img": r.img if isinstance(r.img, str) else None,
                "line": f"{line} · team {rc}", "dv": f"{score:+.2f}", "gp": int(r.gp)}

    out = []
    R = res("results_nfl_mvp.json"); w = R["w"]
    L = p[(p.passing_yards + p.rushing_yards + p.receiving_yards) > 0].copy()
    L["idx"] = z(L.epa).values + w * z(L.win).values
    rows = []
    for r in L.sort_values("idx", ascending=False).head(10).itertuples():
        bits = []
        if r.passing_yards >= 300: bits.append(f"{int(r.passing_yards):,} pass yds, {int(r.passing_tds)} TD, {int(r.passing_interceptions)} INT")
        if r.rushing_yards >= 150 or (r.pos == "RB"): bits.append(f"{int(r.rushing_yards):,} rush yds, {int(r.rushing_tds)} TD")
        if r.receiving_yards >= 150: bits.append(f"{int(r.receptions)} rec, {int(r.receiving_yards):,} yds, {int(r.receiving_tds)} TD")
        rows.append(row(r, "; ".join(bits[:2]) + f" · EPA {r.epa:+.0f}", r.idx))
    out.append({"k": "mvp", "n": "MVP ladder", "season": str(y), "rows": rows, "score": "BFS score", "final": final, "won": wins.get("mvp"),
                "acc": acc(R.get("test"), "AP MVP", False),
                "how": f"Expected points added (EPA) measures how much every pass, run and catch moved a team's scoring chances; voters also reward winning teams. "
                       f"Score = z(total EPA) + {w} × z(team win %), among players with {need}+ games. The weight was chosen on 2012-2018."})
    R2 = res("results_nfl_opoy_dpoy.json")["dpoy"]; wt = R2["wts"]
    D_ = p[~p.pos.isin(["QB", "RB", "WR", "TE", "K", "P", "FB"]) & ((p.def_sacks + p.def_qb_hits + p.def_tackles_for_loss + p.def_interceptions) > 0)].copy()
    if len(D_) >= 20:
        D_["idx"] = (wt["sk"] * z(D_.def_sacks).values + wt["qbh"] * z(D_.def_qb_hits).values + wt["int"] * z(D_.def_interceptions).values
                     + wt["pd"] * z(D_.def_pass_defended).values + wt["tfl"] * z(D_.def_tackles_for_loss).values + R2["w"] * z(D_.win).values)
        rows = [row(r, f"{r1(r.def_sacks)} sacks, {int(r.def_qb_hits)} QB hits, {int(r.def_tackles_for_loss)} TFL"
                       + (f", {int(r.def_interceptions)} INT" if r.def_interceptions else "") + (f", {int(r.def_fumbles_forced)} FF" if r.def_fumbles_forced else ""), r.idx)
                for r in D_.sort_values("idx", ascending=False).head(10).itertuples()]
        out.append({"k": "dpoy", "n": "Defensive Player of the Year ladder", "season": str(y), "rows": rows, "score": "BFS score", "final": final, "won": wins.get("dpoy"),
                    "acc": acc(R2.get("test"), "AP award", False),
                    "how": f"Built on pass rush: score = z(sacks) + {wt['qbh']} × z(QB hits) + {wt['tfl']} × z(tackles for loss), the mix that best matched the winners of 2012-2018. "
                           "It cannot see coverage, so a cornerback who wins on shutdown play (Stephon Gilmore in 2019, Patrick Surtain II in 2024) will not show up here."})
    # Offensive and Defensive Rookie of the Year (research/nfl_rookies_bt.py); rookies from nflverse's player table
    try:
        RS = nfl_rookie_seasons(); RR = res("results_nfl_rookies.json"); rk_ = p[p.player_id.map(RS) == y].copy()
        rk_["yds"] = rk_.passing_yards + rk_.rushing_yards + rk_.receiving_yards; rk_["td"] = rk_.passing_tds + rk_.rushing_tds + rk_.receiving_tds
        rk_["tk"] = rk_.def_tackles_solo + rk_.def_tackle_assists; need6 = max(1, round(6 / 17 * tg))
        O_ = rk_[rk_.pos.isin(["QB", "RB", "WR", "TE", "FB"]) & (rk_.gp >= need6)].copy(); a_, b_ = RR["oroy"]["p"]
        if len(O_) >= 8:
            O_["idx"] = z(O_.epa).values + a_ * z(O_.yds).values + b_ * z(O_.td).values
            rows = [row(r, f"{int(r.yds):,} yards, {int(r.td)} TD · EPA {r.epa:+.0f}", r.idx) for r in O_.sort_values("idx", ascending=False).head(10).itertuples()]
            out.append({"k": "oroy", "n": "Offensive Rookie of the Year ladder", "season": str(y), "rows": rows, "score": "BFS score", "final": final, "won": wins.get("oroy"),
                        "acc": acc(RR["oroy"].get("test"), "AP award", False),
                        "how": f"Rookies only: z(expected points added) + {a_} × z(total yards) + {b_} × z(touchdowns). The weights were chosen on 2012-2018."})
        D2 = rk_[~rk_.pos.isin(["QB", "RB", "WR", "TE", "FB", "K", "P", "LS"]) & (rk_.gp >= need6)].copy(); w5 = RR["droy"]["p"]
        if len(D2) >= 8:
            D2["idx"] = (w5[0] * z(D2.tk).values + w5[1] * z(D2.def_sacks).values + w5[2] * z(D2.def_interceptions).values + w5[3] * z(D2.def_pass_defended).values
                         + w5[4] * z(D2.def_tackles_for_loss).values)
            rows = [row(r, f"{int(r.tk)} tackles, {r1(r.def_sacks)} sacks, {int(r.def_tackles_for_loss)} TFL, {int(r.def_interceptions)} INT", r.idx)
                    for r in D2.sort_values("idx", ascending=False).head(10).itertuples()]
            out.append({"k": "droy", "n": "Defensive Rookie of the Year ladder", "season": str(y), "rows": rows, "score": "BFS score", "final": final, "won": wins.get("droy"),
                        "acc": acc(RR["droy"].get("test"), "AP award", False),
                        "how": f"Rookies only: {w5[0]} × z(tackles) + {w5[1]} × z(sacks) + {w5[2]} × z(interceptions) + {w5[4]} × z(tackles for loss). The weights were chosen on 2012-2018."})
    except Exception as e:
        S.STATS["fail"].append(f"awards nfl rookies: {e}")
    return out


# --------------------------------------------------------------------------------------------------------------- NHL
def nhl_season():
    d = today(); return d.year + 1 if d.month >= 9 else d.year


def nhl():
    y = nhl_season()
    s = S.sdv("nhl_skater_boxscores", f"skater_box_{y}"); g = S.sdv("nhl_goalie_boxscores", f"goalie_box_{y}")
    if s is None or g is None or s.empty: return []
    reg = lambda x: x[x.game_id.astype(str).str[4:6] == "02"]
    s, g = reg(s), reg(g)
    if s.empty: return []
    dec = g[g.decision.isin(["W", "L", "O"])].groupby(["team_abbrev", "game_id"]).decision.first().reset_index()
    tp = dec.groupby("team_abbrev").decision.apply(lambda x: ((x == "W").sum() * 2 + (x == "O").sum()) / (2 * len(x))).to_dict()
    tr = dec.groupby("team_abbrev").decision.apply(lambda x: rec((x == "W").sum(), (x == "L").sum(), (x == "O").sum())).to_dict()
    tg = max(dec.groupby("team_abbrev").size().max(), 1)
    s = s.assign(t=pd.to_numeric(s.toi.astype(str).str.split(":").str[0], errors="coerce") + pd.to_numeric(s.toi.astype(str).str.split(":").str[1], errors="coerce") / 60)
    sk = s.groupby("player_id").agg(n=("player_name", "last"), team=("team_abbrev", "last"), pos=("position", "last"), gp=("game_id", "nunique"),
                                   pts=("points", "sum"), g=("goals", "sum"), a=("assists", "sum"), pm=("plus_minus", "sum"), t=("t", "mean")).reset_index()
    sv = g.saves.sum() / max(1, g.shots_against.sum())
    go = g.groupby("player_id").agg(n=("player_name", "last"), team=("team_abbrev", "last"), gp=("game_id", "nunique"), sa=("shots_against", "sum"),
                                   ga=("goals_against", "sum"), sav=("saves", "sum")).reset_index()
    go["gsaa"] = go.sa * (1 - sv) - go.ga
    for x in (sk, go): x["win"] = x.team.map(tp)
    # the NHL's box scores give "C. McDavid": the full name and ESPN id come from BFS's NHL fantasy list (same team, initial and last name)
    F = load("nhl_fantasy") or {}; FT, FN = {}, {}
    ik = lambda n: (key(str(n).split(" ")[0])[:1], key(" ".join(str(n).split(" ")[1:])))
    for p in F.get("players") or []:
        FT[(ik(p["n"]), p.get("tm"))] = p; FN.setdefault(ik(p["n"]), []).append(p)
    TM = {t.get("ab"): tid for tid, t in ((load("nhl") or {}).get("teams") or {}).items()}

    def base(r):
        ab = NHL_AB.get(r.team, r.team); k_ = ik(r.n); p = FT.get((k_, ab)) or (FN[k_][0] if len(FN.get(k_, [])) == 1 else None)
        return {"id": p["id"] if p else None, "n": p["n"] if p else r.n, "tm": ab, "tid": TM.get(ab), "gp": int(r.gp)}

    R = res("results_nhl_hart.json"); w, k = R["w"], R["k"]
    S_ = sk[sk.gp >= 0.6 * tg].dropna(subset=["win"]).copy(); G_ = go[go.gp >= 0.45 * tg].dropna(subset=["win"]).copy()
    out = []
    if len(S_) >= 30:
        S_["idx"] = z(S_.pts).values + w * z(S_.win).values; G_["idx"] = k * z(G_.gsaa).values + w * z(G_.win).values
        L = pd.concat([S_.assign(kind="S"), G_.assign(kind="G")]).sort_values("idx", ascending=False).head(10)
        rows = []
        for r in L.itertuples():
            line = (f"{int(r.g)} G, {int(r.a)} A, {int(r.pts)} PTS in {int(r.gp)} GP" if r.kind == "S"
                    else f"{r.gsaa:+.1f} goals saved above average, {r.sav / max(1, r.sa):.3f} SV% in {int(r.gp)} GP")
            rows.append({**base(r), "line": f"{line} · team {tr.get(r.team, '')}", "dv": f"{r.idx:+.2f}"})
        out.append({"k": "hart", "n": "Hart Trophy ladder", "season": f"{y - 1}-{str(y)[2:]}", "rows": rows, "score": "BFS score", "final": False,
                    "acc": acc(R.get("test"), "Hart", True),
                    "how": f"Skaters are scored on points and goalies on goals saved above average (how many goals a goalie kept out compared with a "
                           f"league-average save rate on the same shots), each as a z-score against this season's regulars (goalie score × {k}). "
                           f"Team success added nothing in the 2011-2018 tests, so it carries no weight."})
    by = lambda c, t: sk[sk.gp > 0].sort_values([c, t, "gp"], ascending=[False, False, True]).head(10)
    rows = [{**base(r), "line": f"{int(r.g)} G, {int(r.a)} A in {int(r.gp)} GP", "dv": str(int(r.pts))} for r in by("pts", "g").itertuples()]
    out.append({"k": "artross", "n": "Art Ross Trophy (points)", "season": f"{y - 1}-{str(y)[2:]}", "rows": rows, "score": "Points",
                "how": "The Art Ross goes to the player with the most points. Ties go to the player with more goals."})
    rows = [{**base(r), "line": f"{int(r.a)} A, {int(r.pts)} PTS in {int(r.gp)} GP", "dv": str(int(r.g))} for r in by("g", "pts").itertuples()]
    out.append({"k": "richard", "n": "Rocket Richard Trophy (goals)", "season": f"{y - 1}-{str(y)[2:]}", "rows": rows, "score": "Goals",
                "how": "The Maurice \"Rocket\" Richard Trophy goes to the NHL's top goal scorer."})
    # Vezina, Norris and Calder (research/nhl_awards_bt.py)
    try:
        A = res("results_nhl_awards.json"); sea = f"{y - 1}-{str(y)[2:]}"
        w_, v_ = A["vezina"]["p"]; V = go[go.gp >= .45 * tg].dropna(subset=["win"]).copy()
        if len(V) >= 10:
            V["i"] = z(V.gsaa).values + w_ * z(V.gp).values + v_ * z(V.win).values
            rows = [{**base(r), "line": f"{r.gsaa:+.1f} goals saved above average, {r.sav / max(1, r.sa):.3f}".replace(" 0.", " .") + f" SV% in {int(r.gp)} GP · team {tr.get(r.team, '')}", "dv": f"{r.i:+.2f}"}
                    for r in V.sort_values("i", ascending=False).head(10).itertuples()]
            out.append({"k": "vezina", "n": "Vezina Trophy ladder", "season": sea, "rows": rows, "score": "BFS score", "final": False, "acc": acc(A["vezina"].get("test"), "Vezina", True),
                        "how": f"Goals saved above average (goals kept out compared with a league-average save rate on the same shots), plus {v_} × z(team points %), "
                               "among goalies with 45%+ of their team's games. The weights were chosen on 2012-2018."})
        w_, v_, u_ = A["norris"]["p"]; N_ = sk[(sk.pos == "D") & (sk.gp >= .6 * tg)].dropna(subset=["win"]).copy()
        if len(N_) >= 20:
            N_["i"] = z(N_.pts).values + w_ * z(N_.t).values + v_ * z(N_.pm).values + u_ * z(N_.win).values
            rows = [{**base(r), "line": f"{int(r.g)} G, {int(r.a)} A, {int(r.pts)} PTS, {int(r.pm):+d}, {int(r.t)}:{int(round((r.t % 1) * 60)):02d} a night in {int(r.gp)} GP", "dv": f"{r.i:+.2f}"}
                    for r in N_.sort_values("i", ascending=False).head(10).itertuples()]
            out.append({"k": "norris", "n": "Norris Trophy ladder", "season": sea, "rows": rows, "score": "BFS score", "final": False, "acc": acc(A["norris"].get("test"), "Norris", True),
                        "how": f"Defensemen only: z(points) + {w_} × z(ice time a night) + {v_} × z(plus-minus). Voters reward defensemen who produce and play big minutes; "
                               "the weights were chosen on 2012-2018. It cannot see shutdown defense that does not show up in these numbers."})
        # rookies under the NHL's rule: not 25+ games in an earlier season, nor 6+ in each of the two before (last 4 seasons checked)
        GP = {}
        for x in range(y - 4, y):
            a_ = S.sdv("nhl_skater_boxscores", f"skater_box_{x}", refresh=False); b_ = S.sdv("nhl_goalie_boxscores", f"goalie_box_{x}", refresh=False)
            if a_ is None or b_ is None: continue
            GP[x] = pd.concat([reg(a_), reg(b_)]).groupby("player_id").game_id.nunique()
        if len(GP) >= 2:
            seen = set().union(*[set(v[v > 25].index) for v in GP.values()])
            if y - 1 in GP and y - 2 in GP: seen |= set(GP[y - 1][GP[y - 1] >= 6].index) & set(GP[y - 2][GP[y - 2] >= 6].index)
            w_, v_ = A["calder"]["p"]
            ca = sk[~sk.player_id.isin(seen) & (sk.gp >= .4 * tg)].copy(); ca["ppg"] = ca.pts / ca.gp; ca["i"] = z(ca.ppg).values + w_ * z(ca.gp).values
            cg = go[~go.player_id.isin(seen) & (go.gp >= .35 * tg)].copy(); cg["i"] = v_ * z(cg.gsaa).values if len(cg) > 1 else -9
            L = pd.concat([ca.assign(kind="S"), cg.assign(kind="G")]).sort_values("i", ascending=False).head(10)
            rows = [{**base(r), "line": (f"{int(r.g)} G, {int(r.a)} A, {int(r.pts)} PTS in {int(r.gp)} GP" if r.kind == "S" else f"{r.gsaa:+.1f} goals saved above average in {int(r.gp)} GP"), "dv": f"{r.i:+.2f}"}
                    for r in L.itertuples()]
            if len(rows) >= 5:
                out.append({"k": "calder", "n": "Calder Trophy ladder (rookies)", "season": sea, "rows": rows, "score": "BFS score", "final": False, "acc": acc(A["calder"].get("test"), "Calder", True),
                            "how": f"Rookies under the NHL's rule: skaters on z(points a game) + {w_} × z(games played), goalies on {v_} × z(goals saved above average). "
                                   "The NHL also requires rookies to be under 26 on Sept. 15, which this ladder does not check."})
    except Exception as e:
        S.STATS["fail"].append(f"awards nhl extra: {e}")
    return out


# ----------------------------------------------------------------------------------- basketball ladders from box scores
def gmsc_table(d):
    d = d[(d.season_type == 2) & (~d.did_not_play.fillna(False).astype(bool)) & (pd.to_numeric(d.minutes, errors="coerce").fillna(0) > 0)].copy()
    if d.empty: return None, None
    n = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0)
    d["gmsc"] = (n("points") + .4 * n("field_goals_made") - .7 * n("field_goals_attempted") - .4 * (n("free_throws_attempted") - n("free_throws_made"))
                 + .7 * n("offensive_rebounds") + .3 * n("defensive_rebounds") + n("steals") + .7 * n("assists") + .7 * n("blocks") - .4 * n("fouls") - n("turnovers"))
    for c in ("points", "rebounds", "assists"): d[c] = n(c)
    g = d.groupby("athlete_id").agg(n=("athlete_display_name", "first"), gp=("game_id", "nunique"), gmsc=("gmsc", "mean"), pts=("points", "mean"),
                                    reb=("rebounds", "mean"), ast=("assists", "mean"), img=("athlete_headshot_href", "last"),
                                    team=("team_id", lambda x: x.value_counts().index[0])).reset_index()
    tg = d.drop_duplicates(["game_id", "team_id"])
    g["win"] = g.team.map(tg.groupby("team_id").team_winner.mean())
    W = tg.groupby("team_id").team_winner.agg(["sum", "count"])
    g["rec"] = g.team.map(lambda t: rec(W.loc[t, "sum"], W.loc[t, "count"] - W.loc[t, "sum"]) if t in W.index else "")
    g["ab"] = g.team.map(tg.groupby("team_id").team_abbreviation.last())
    g["tgp"] = tg.groupby("team_id").game_id.nunique().max()
    return g.dropna(subset=["win"]), tg


def srs(tg):
    """schedule-adjusted scoring margin (as research/ncaam_poy_bt.py)"""
    tg = tg[tg.team_score.notna() & tg.opponent_team_score.notna()]
    ids = {t: i for i, t in enumerate(sorted(set(tg.team_id) | set(tg.opponent_team_id)))}; n = len(ids); m = len(tg)
    r = np.r_[np.arange(m), np.arange(m), np.arange(m)]; c = np.r_[tg.team_id.map(ids), tg.opponent_team_id.map(ids), np.full(m, n)]
    v = np.r_[np.ones(m), -np.ones(m), (tg.home_away == "home").astype(float) - (tg.home_away == "away").astype(float)]
    X = csr_matrix((v, (r, c)), shape=(m, n + 1)); y = (pd.to_numeric(tg.team_score) - pd.to_numeric(tg.opponent_team_score)).clip(-30, 30).to_numpy(float)
    sol = lsqr(X, y, damp=0.3)[0]; return {t: sol[i] for t, i in ids.items()}


def bball_rows(L):
    return [{"id": str(r.athlete_id), "n": r.n, "tm": r.ab, "tid": str(r.team), "img": r.img if isinstance(r.img, str) else None, "gp": int(r.gp),
             "line": f"{r.pts:.1f} pts, {r.reb:.1f} reb, {r.ast:.1f} ast · team {r.rec}", "dv": f"{r.idx:+.2f}"} for r in L.itertuples()]


def nba_more():
    """NBA Defensive Player, Rookie, Sixth Man and Most Improved ladders (research/nba_awards_bt.py)"""
    d0 = today(); y = d0.year + 1 if d0.month >= 10 else d0.year
    if d0.month in range(5, 10): return []
    def table(yy, refresh=False):
        d = S.sdv("espn_nba_player_boxscores", f"player_box_{yy}", refresh=refresh)
        if d is None: return None
        d = d[(d.season_type == 2) & (~d.did_not_play.fillna(False).astype(bool)) & (pd.to_numeric(d.minutes, errors="coerce").fillna(0) > 0)].copy()
        if d.empty: return None
        n = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0)
        for c in ("points", "rebounds", "assists", "steals", "blocks", "defensive_rebounds", "minutes", "plus_minus"): d[c] = n(c)
        d["gmsc"] = (n("points") + .4 * n("field_goals_made") - .7 * n("field_goals_attempted") - .4 * (n("free_throws_attempted") - n("free_throws_made"))
                     + .7 * n("offensive_rebounds") + .3 * n("defensive_rebounds") + n("steals") + .7 * n("assists") + .7 * n("blocks") - .4 * n("fouls") - n("turnovers"))
        d["st"] = d.starter.fillna(False).astype(bool)
        g = d.groupby("athlete_id").agg(n=("athlete_display_name", "first"), gp=("game_id", "nunique"), gmsc=("gmsc", "mean"), mn=("minutes", "mean"), pts=("points", "mean"),
                                        reb=("rebounds", "mean"), ast=("assists", "mean"), blk=("blocks", "mean"), stl=("steals", "mean"), dreb=("defensive_rebounds", "mean"),
                                        pm=("plus_minus", "mean"), starts=("st", "sum"), img=("athlete_headshot_href", "last"), team=("team_id", lambda x: x.value_counts().index[0]))
        tg = d.drop_duplicates(["game_id", "team_id"])
        W = tg.groupby("team_id").team_winner.agg(["sum", "count"])
        g["win"] = g.team.map(tg.groupby("team_id").team_winner.mean()); g["opp"] = g.team.map(tg.groupby("team_id").opponent_team_score.apply(lambda x: pd.to_numeric(x).mean()))
        g["tg"] = g.team.map(W["count"]); g["rec"] = g.team.map(lambda t: rec(W.loc[t, "sum"], W.loc[t, "count"] - W.loc[t, "sum"]) if t in W.index else "")
        g["ab"] = g.team.map(tg.groupby("team_id").team_abbreviation.last())
        return g.dropna(subset=["win", "opp"])
    T0 = table(y, refresh=True)
    if T0 is None or T0.tg.max() < 8: return []
    A = res("results_nba_awards.json"); sea = f"{y - 1}-{str(y)[2:]}"
    can65 = (T0.gp + (82 - T0.tg)) >= 65
    def rows(L, line):
        return [{"id": str(int(float(r.Index))), "n": r.n, "tm": r.ab, "tid": str(r.team), "img": r.img if isinstance(r.img, str) else None, "gp": int(r.gp),
                 "line": line(r) + f" · team {r.rec}", "dv": f"{r.i:+.2f}"} for r in L.head(10).itertuples()]
    out = []
    a, b, c, dd, ee = A["dpoy"]["p"]; e = T0[can65 & (T0.gp >= .6 * T0.tg) & (T0.mn >= 20)].copy()
    if len(e) >= 30:
        e["i"] = a * z(e.blk).values + b * z(e.stl).values + c * z(e.dreb).values - dd * z(e.opp).values + ee * z(e.pm).values
        out.append({"k": "dpoy", "n": "Defensive Player of the Year ladder", "season": sea, "score": "BFS score", "final": False, "acc": acc(A["dpoy"].get("test"), "DPOY", True),
                    "rows": rows(e.sort_values("i", ascending=False), lambda r: f"{r.blk:.1f} blk, {r.stl:.1f} stl, {r.pm:+.1f} on-court +/- a game, team allows {r.opp:.1f}"),
                    "how": f"z(blocks) + {b} × z(steals) + {dd} × z(fewer points allowed by the team) + {ee} × z(on-court plus-minus), among players who can still reach "
                           "65 games. Box scores see blocks and steals but not the possessions a great defender wrecks without either, so voters' favorite bigs can rank lower."})
    seen = set()
    for x in range(y - 14, y):
        t_ = S.sdv("espn_nba_player_boxscores", f"player_box_{x}", refresh=False)
        if t_ is not None: seen |= set(t_.athlete_id)
    w, v = A["roy"]["p"]; e = T0[~T0.index.isin(seen) & (T0.gp >= .5 * T0.tg)].copy()
    if len(e) >= 8 and seen:
        e["i"] = z(e.gmsc).values + w * z(e.gp).values + v * z(e.win).values
        out.append({"k": "roy", "n": "Rookie of the Year ladder", "season": sea, "score": "BFS score", "final": False, "acc": acc(A["roy"].get("test"), "ROY", True),
                    "rows": rows(e.sort_values("i", ascending=False), lambda r: f"{r.pts:.1f} pts, {r.reb:.1f} reb, {r.ast:.1f} ast in {int(r.gp)} games"),
                    "how": f"First-year players (no NBA game in the 14 seasons before): z(Game Score per game) + {w} × z(games played). The weights were chosen on 2015-2020."})
    w, v = A["smoy"]["p"]; e = T0[(T0.starts < T0.gp / 2) & can65 & (T0.gp >= .6 * T0.tg)].copy()
    if len(e) >= 15:
        e["i"] = z(e.gmsc).values + w * z(e.mn).values + v * z(e.win).values
        out.append({"k": "smoy", "n": "Sixth Man of the Year ladder", "season": sea, "score": "BFS score", "final": False, "acc": acc(A["smoy"].get("test"), "Sixth Man award", True),
                    "rows": rows(e.sort_values("i", ascending=False), lambda r: f"{r.pts:.1f} pts in {r.mn:.0f} min, off the bench in {int(r.gp - r.starts)} of {int(r.gp)}"),
                    "how": f"Players who came off the bench in more games than they started (the award's rule): z(Game Score) + {w} × z(minutes) + {v} × z(team win %). "
                           "The weights were chosen on 2014-2020."})
    P_ = table(y - 1)
    if P_ is not None:
        w, v, cap = A["mip"]["p"]; e = T0[T0.gp >= .6 * T0.tg].join(P_[["gmsc", "mn", "gp"]], rsuffix="0", how="inner"); e = e[(e.gp0 >= 20) & (e.gmsc0 <= cap)].copy()
        if len(e) >= 30:
            e["i"] = z(e.gmsc - e.gmsc0).values + w * z(e.gmsc).values + v * z(e.mn - e.mn0).values
            out.append({"k": "mip", "n": "Most Improved Player ladder", "season": sea, "score": "BFS score", "final": False, "acc": acc(A["mip"].get("test"), "Most Improved award", True),
                        "rows": rows(e.sort_values("i", ascending=False), lambda r: f"Game Score {r.gmsc:.1f}, up from {r.gmsc0:.1f} last season; {r.pts:.1f} pts in {r.mn:.0f} min"),
                        "how": f"The jump in Game Score from last season, plus {w} × z(Game Score now), among players who were not already stars (Game Score of {cap:g} or less "
                               "last season: voters almost never give it to an established All-Star). The weights were chosen on 2014-2020."})
    return out


def wnba():
    d0 = today(); y = d0.year if d0.month >= 5 else d0.year - 1
    d = S.sdv("espn_wnba_player_boxscores", f"player_box_{y}", refresh=d0.month in range(5, 11))
    if d is None: return []
    g, _ = gmsc_table(d)
    if g is None: return []
    R = res("results_wnba_mvp.json"); w = R["w"]
    e = g[g.gp >= 0.6 * g.tgp].copy()
    if len(e) < 20: return []
    e["idx"] = z(e.gmsc).values + w * z(e.win).values
    final = d0.month >= 10 or d0.month < 5
    won = {x["k"]: x for x in winners("wnba", y)}.get("mvp") if final else None
    more = [x for x in winners("wnba", y) if x["k"] != "mvp"] if final else []
    return [{"k": "mvp", "n": "MVP ladder", "season": str(y), "rows": bball_rows(e.sort_values("idx", ascending=False).head(10)), "score": "BFS score",
             "final": final, "won": won, "acc": acc(R.get("test"), "MVP", False),
             "how": f"Game Score (John Hollinger's one-number box score) per game, as a z-score against this season's regulars (60%+ of their team's games), "
                    f"plus {w} × z(team win %). The weight was chosen on 2014-2020."}] + (
        [{"k": "won", "n": f"{y} award winners", "season": str(y), "final": True, "winners": more, "how": "Voted by a national media panel."}] if more else [])


def ncaam():
    d0 = today(); y = d0.year + 1 if d0.month >= 8 else d0.year
    d = S.sdv("espn_mens_college_basketball_player_boxscores", f"player_box_{y}", refresh=d0.month >= 11 or d0.month <= 4)
    if d is None: return []
    g, tg = gmsc_table(d)
    if g is None: return []
    R = res("results_ncaam_poy.json"); w, v = R["w"], R["v"]
    g["srs"] = g.team.map(srs(tg))
    e = g[(g.gp >= 0.6 * g.tgp)].dropna(subset=["srs"]).copy()
    if len(e) < 100: return []
    e["idx"] = z(e.gmsc).values + w * z(e.win).values + v * z(e.srs).values
    return [{"k": "poy", "n": "Player of the Year ladder", "season": f"{y - 1}-{str(y)[2:]}", "rows": bball_rows(e.sort_values("idx", ascending=False).head(10)),
             "score": "BFS score", "final": False, "acc": acc(R.get("test"), "Naismith Trophy", True),
             "how": f"Game Score per game as a z-score against every Division I regular, plus {w} × z(team win %) and {v} × z(team strength), where team "
                    f"strength is the scoring margin adjusted for every opponent played (so a 28-3 record in a weak conference counts for less). "
                    f"The weights were chosen on 2014-2020."}]


# ---------------------------------------------------------------------------------------------------- finished seasons
def mlb():
    d0 = today(); y = d0.year if d0.month >= 11 else d0.year - 1
    if d0.month in range(4, 11): return []                              # the season is on: the winners shown are last year's
    W = winners("mlb", y)
    if not W: return []
    F = load("mlb_fantasy") or {}; P = {key(p["n"]): p for p in F.get("players") or []}
    TM = {t.get("ab"): tid for tid, t in ((load("mlb") or {}).get("teams") or {}).items()}
    rows = []
    for x in W:
        p = P.get(key(x["w"])); s = (p or {}).get("season") or {}; line = None
        if p and str(F.get("season")) == str(y) and F.get("mode") == "pre":     # before the draft season, the fantasy file holds last season's totals
            try:
                if s.get("ERA") is not None:
                    ip = float(s.get("IP") or 0); outs = round(ip * 3); ip_ = f"{outs // 3}" + (f".{outs % 3}" if outs % 3 else "")   # baseball notation: 193.2 = 193 2/3
                    line = f"{s['ERA']:.2f} ERA, {int(s.get('K') or 0)} K in {ip_} IP, {int(s.get('W') or 0)} wins"
                elif s.get("AVG") is not None: line = f"{s['AVG']:.3f}".lstrip("0") + f" AVG, {int(s.get('HR') or 0)} HR, {int(s.get('RBI') or 0)} RBI, {int(s.get('SB') or 0)} SB"
            except Exception: line = None
        rows.append({**x, "id": p["id"] if p else None, "tid": TM.get(x["tm"]), "line": line})
    return [{"k": "won", "n": f"{y} award winners", "season": str(y), "final": True, "winners": rows, "how": "Voted by the Baseball Writers' Association of America."}]


def ncaaf():
    d0 = today(); y = d0.year if d0.month >= 8 else d0.year - 1
    W = winners("ncaaf", y)
    if not W or (d0.month in range(8, 12) and d0.year == y): return []
    return [{"k": "won", "n": f"{y} award winners", "season": str(y), "final": True, "winners": W}]


# --------------------------------------------------------------------------------------------------------------- soccer
def golden_boot(lg, X):
    """the Golden Boot race from ESPN's scoring leaders, with each player's pace over a full season"""
    cats = {c.get("k"): c for c in X.get("cats") or []}
    gl = cats.get("goalsLeaders") or next((c for c in X.get("cats") or [] if (c.get("n") or "").lower() == "goals"), None)
    if not gl: return []
    ast = {r["id"]: r.get("v") for c in X.get("cats") or [] if (c.get("n") or "").lower() == "assists" for r in c["rows"]}
    D = load(lg) or {}; T = D.get("teams") or {}; full = SOC_GAMES.get(lg)
    rows = []; done = bool(full) and T and all((t.get("gp") or 0) >= full for t in T.values())
    for r in gl["rows"][:10]:
        g = r.get("v") or 0; t = T.get(str(r.get("tid"))) or {}; tgp = t.get("gp") or 0
        bits = [f"{int(r['gp'])} apps" if r.get("gp") else None, f"{int(ast[r['id']])} assists" if ast.get(r["id"]) is not None else None]
        pace = round(g * full / tgp) if full and tgp and not done else None
        if pace is not None and tgp < full: bits.append(f"on pace for {pace}")
        rows.append({"id": r["id"], "n": r["n"], "tm": r.get("tm"), "tid": r.get("tid"), "line": " · ".join(b for b in bits if b), "dv": str(int(g))})
    if not rows: return []
    nm = {"ucl": "Champions League top scorer"}.get(lg, "Golden Boot race")
    m = re.search(r"\d{4}(-\d{2})?", str(X.get("season") or ""))
    return [{"k": "boot", "n": nm, "season": m.group(0) if m else None, "rows": rows, "score": "Goals", "final": done,
             "how": "Most goals wins; the pace is goals so far × the league's full schedule ÷ the team's games played." if full else "Most goals in the competition."}]


SPORTS = {"nfl": nfl, "nhl": nhl, "wnba": wnba, "ncaam": ncaam, "mlb": mlb, "ncaaf": ncaaf, "nba": nba_more}


def add(res_):
    """put every award race into leaders.json's sports (keeps the last good race if one fails)"""
    try: old = json.load(open(os.path.join(OUT, "leaders.json"))).get("sports", {})
    except Exception: old = {}
    for sp, fn in SPORTS.items():
        try: A = fn()
        except Exception as e:
            S.STATS["fail"].append(f"awards {sp}: {type(e).__name__}: {e}"); A = (old.get(sp) or {}).get("awards") or []
        if A:
            X = res_["sports"].setdefault(sp, {"cats": []})
            keep = [a for a in X.get("awards") or [] if a.get("k") == "mvp"] if sp == "nba" else []   # the NBA MVP ladder is built in leaders.py
            X["awards"] = keep + [a for a in A if a.get("k") not in {k.get("k") for k in keep}]
    for lg, X in list(res_["sports"].items()):
        if lg in SOC_GAMES or lg == "ucl":
            try:
                A = golden_boot(lg, X)
                if A: X["awards"] = A
            except Exception as e:
                S.STATS["fail"].append(f"awards {lg}: {e}")
