"""BFS advanced stats for the player profile cards (data/advanced.json, plus past seasons in data/advanced_hist.json).

NBA and WNBA: Box Plus/Minus 2.0 and VORP (sports/bpm.py, checked against Basketball-Reference), true shooting, usage,
  assist and rebound rates, and BFS Shot Value Added.
NFL (nflverse play-by-play totals): EPA per dropback / carry / target, completion % over expected, average depth of target,
  adjusted net yards per attempt, target and air-yards share, WOPR, RACR, havoc plays, and BFS EPA Over Replacement.
NHL (NHL box scores): points, goals and shots per 60 minutes, shooting %, hits and blocks per 60, takeaway-giveaway, faceoffs,
  BFS Points Over Replacement per 82; goalies: save %, even-strength save %, goals saved above average (total and per 60).

BFS-made stats (named BFS ... on the site):
  - Shot Value Added (basketball): points a player scored minus what a league-average shooter scores on the same number of
    true shot attempts (FGA + 0.44 FTA). Per 100 possessions and for the season.
  - EPA Over Replacement (NFL): a player's total EPA minus what a replacement-level player at his position adds on the same
    number of plays. Replacement = the 20th percentile of EPA per play among the position's regulars this season.
  - Points Over Replacement per 82 (NHL): the same idea in points: (points per 60 - replacement points per 60 at forward or
    defense) x his minutes a game x 82 games.
Percentiles compare a player with the regulars at his position this season (0 = lowest, 100 = highest; for stats where low is
good, such as turnovers, the percentile is flipped so higher is always better)."""
import os, json, datetime, warnings
import numpy as np, pandas as pd
from . import sources as S, bpm
from .awards import load, key, nfl_week_file, nfl_espn_ids, NFL_AB, NHL_AB, nhl_season, today

OUT = os.environ.get("BFS_OUT", "data")
warnings.filterwarnings("ignore", category=pd.errors.PerformanceWarning)
YEARS_BACK = 10


def r(x, k=1):
    try: x = float(x)
    except Exception: return None
    return None if not np.isfinite(x) else round(x, k)


def pctl(v, ref, low_good=False):
    ref = pd.Series(ref, dtype=float).dropna()
    if not len(ref) or v is None or not np.isfinite(v): return None
    p = 100 * ((ref < v).sum() + .5 * (ref == v).sum()) / len(ref)
    return int(round(100 - p if low_good else p))


def pack(row, specs, ref, qual):
    """{key: [value, percentile or None]}; percentiles only for players with enough playing time"""
    o = {}
    for k, nd, low in specs:
        v = r(row.get(k), nd)
        if v is None: continue
        o[k] = [v, pctl(row.get(k), ref[k], low) if qual else None]
    return o


# ------------------------------------------------------------------------------------------------------------ basketball
BB_SPECS = [("bpm", 1, False), ("obpm", 1, False), ("dbpm", 1, False), ("vorp", 1, False), ("ts", 3, False), ("efg", 3, False), ("usg", 1, False),
            ("astp", 1, False), ("trbp", 1, False), ("sva", 1, False), ("sva_tot", 0, False)]


def bball_season(release, y, season_games):
    d = S.sdv(release, f"player_box_{y}", refresh=False)
    if d is None: return None, None
    d = d[d.season_type == 2]
    if d.empty or d.game_id.nunique() < 30: return None, None
    P, lg = bpm.compute(d, season_games=season_games)
    C = bpm.combine(P)
    ab = d.groupby("team_id").team_abbreviation.last()
    C["tm"] = C.team.map(ab)
    tg = d.groupby("team_id").game_id.nunique().max()
    C["mpg"] = C.mp / C.gp
    C["qual"] = (C.mpg >= 15) & (C.gp >= .4 * tg)
    return C, lg


def bball(sport, release, season_games, cur_year, label):
    C, lg = bball_season(release, cur_year, season_games)
    if C is None: return None, {}
    ref = C[C.qual]
    players = {}
    for eid, row in C.iterrows():
        players[str(int(float(eid)))] = {"n": row.n, "tm": row.tm, "gp": int(row.gp), "q": bool(row.qual), "s": pack(row, BB_SPECS, ref, bool(row.qual))}
    hist = {}
    for yy in range(cur_year - YEARS_BACK, cur_year):
        H, _ = bball_season(release, yy, season_games)
        if H is None: continue
        sea = f"{yy - 1}-{str(yy)[2:]}" if sport == "nba" else str(yy)
        for eid, row in H.iterrows():
            hist.setdefault(str(int(float(eid))), []).append([sea, row.tm, int(row.gp), r(row.mpg), r(row.ts, 3), r(row.usg), r(row.bpm), r(row.obpm), r(row.dbpm), r(row.vorp), r(row.sva_tot, 0)])
    return ({"season": label, "players": players, "lg": {"ts": r(lg["lg_ts"], 3), "ortg": r(lg["lg_ortg"])}, "qual": "15+ minutes a game in 40% of team games"},
            {"cols": ["Season", "Team", "GP", "MPG", "TS%", "USG%", "BPM", "OBPM", "DBPM", "VORP", "BFS SVA"], "rows": hist})


# ------------------------------------------------------------------------------------------------------------------- NFL
def nfl_table(W):
    W = W[W.season_type == "REG"].copy()
    num = [c for c in W.columns if W[c].dtype.kind in "if" and c not in ("season", "week", "target_share", "air_yards_share", "wopr", "racr", "pacr", "passing_cpoe")]
    W["cpoe_w"] = W.passing_cpoe.fillna(0) * W.attempts.where(W.passing_cpoe.notna(), 0); W["cpoe_n"] = W.attempts.where(W.passing_cpoe.notna(), 0)
    g = W.groupby("player_id").agg(n=("player_display_name", "last"), pos=("position", "last"), tm=("team", "last"), gp=("week", "nunique"),
                                   **{c: (c, "sum") for c in num + ["cpoe_w", "cpoe_n"]})
    # a player's share of his teams' targets and air yards, in the weeks he played for each team
    tt = W[["player_id", "team", "week"]].drop_duplicates().merge(W.groupby(["team", "week"])[["targets", "receiving_air_yards"]].sum().reset_index(), on=["team", "week"]).groupby("player_id")[["targets", "receiving_air_yards"]].sum()
    g["tgt_sh"] = g.targets / tt.targets.reindex(g.index); g["ay_sh"] = g.receiving_air_yards / tt.receiving_air_yards.reindex(g.index)
    g["wopr"] = 1.5 * g.tgt_sh + .7 * g.ay_sh
    g["racr"] = g.receiving_yards / g.receiving_air_yards.where(g.receiving_air_yards > 0)
    g["db"] = g.attempts + g.sacks_suffered
    g["epa_db"] = g.passing_epa / g.db.where(g.db > 0); g["cpoe"] = g.cpoe_w / g.cpoe_n.where(g.cpoe_n > 0)
    g["adot"] = g.passing_air_yards / g.attempts.where(g.attempts > 0)
    g["anya"] = (g.passing_yards + 20 * g.passing_tds - 45 * g.passing_interceptions - g.sack_yards_lost) / g.db.where(g.db > 0)
    g["sack_rate"] = 100 * g.sacks_suffered / g.db.where(g.db > 0)
    g["epa_car"] = g.rushing_epa / g.carries.where(g.carries > 0); g["ypc"] = g.rushing_yards / g.carries.where(g.carries > 0)
    g["epa_tgt"] = g.receiving_epa / g.targets.where(g.targets > 0); g["rec_adot"] = g.receiving_air_yards / g.targets.where(g.targets > 0)
    g["yac_rec"] = g.receiving_yards_after_catch / g.receptions.where(g.receptions > 0); g["catch"] = 100 * g.receptions / g.targets.where(g.targets > 0)
    g["havoc"] = g.def_sacks + g.def_tackles_for_loss + g.def_interceptions + g.def_pass_defended + g.def_fumbles_forced
    g["havoc_g"] = g.havoc / g.gp; g["tkl"] = g.def_tackles_solo + g.def_tackle_assists
    g["qbh_g"] = g.def_qb_hits / g.gp
    tgp = W.groupby("team").week.nunique().max()
    grp = g.pos.map(lambda p: "QB" if p == "QB" else "RB" if p in ("RB", "FB") else "WR" if p == "WR" else "TE" if p == "TE" else
                    "DL" if p in ("DE", "DT", "NT", "DL", "OLB", "EDGE") else "LB" if p in ("LB", "ILB", "MLB") else "DB" if p in ("CB", "S", "SS", "FS", "DB") else "")
    g["grp"] = grp
    # BFS EPA Over Replacement: plays x (EPA per play - the position's 20th percentile among regulars)
    plays = {"QB": g.db + g.carries, "RB": g.carries + g.targets, "WR": g.targets + g.carries, "TE": g.targets + g.carries}
    epa = g.passing_epa + g.rushing_epa + g.receiving_epa
    need = {"QB": 12 * tgp, "RB": 6 * tgp, "WR": 3.5 * tgp, "TE": 2.5 * tgp}
    g["plays"] = np.nan; g["epa_pp"] = np.nan; g["epar"] = np.nan; g["qual"] = False; g["repl"] = np.nan
    for k, pl in plays.items():
        m = g.grp == k
        g.loc[m, "plays"] = pl[m]; g.loc[m, "epa_pp"] = (epa / pl.where(pl > 0))[m]
        q = m & (pl >= need[k]); g.loc[q, "qual"] = True
        rep = g.loc[q, "epa_pp"].quantile(.2) if q.sum() >= 8 else np.nan
        g.loc[m, "repl"] = rep; g.loc[m, "epar"] = (pl * (g.epa_pp - rep))[m]
    for k in ("DL", "LB", "DB"):
        m = g.grp == k; g.loc[m & (g.tkl + g.havoc >= 1.5 * tgp) & (g.gp >= .5 * tgp), "qual"] = True
    return g, tgp


NFL_SPECS = {"QB": [("epa_db", 2, False), ("cpoe", 1, False), ("anya", 1, False), ("adot", 1, False), ("sack_rate", 1, True), ("epa_car", 2, False), ("epar", 0, False)],
             "RB": [("epa_car", 2, False), ("ypc", 1, False), ("tgt_sh", 3, False), ("epa_tgt", 2, False), ("yac_rec", 1, False), ("epar", 0, False)],
             "WR": [("tgt_sh", 3, False), ("ay_sh", 3, False), ("wopr", 2, False), ("racr", 2, False), ("rec_adot", 1, False), ("epa_tgt", 2, False),
                    ("yac_rec", 1, False), ("catch", 1, False), ("epar", 0, False)],
             "DL": [("havoc", 0, False), ("havoc_g", 2, False), ("qbh_g", 2, False)], "LB": [("havoc", 0, False), ("havoc_g", 2, False), ("qbh_g", 2, False)],
             "DB": [("havoc", 0, False), ("havoc_g", 2, False)]}
NFL_SPECS["TE"] = NFL_SPECS["WR"]


def nfl():
    d = today(); y = d.year if d.month >= 9 else d.year - 1
    W = nfl_week_file(y)
    if W is None or W.empty: return None, {}
    E = nfl_espn_ids()
    g, tgp = nfl_table(W)
    players = {}
    for pid, row in g.iterrows():
        e = E.get(pid); sp = NFL_SPECS.get(row.grp)
        if not e or not sp: continue
        ref = g[(g.grp == row.grp) & g.qual]
        s = pack(row, sp, ref, bool(row.qual))
        if s: players[e] = {"n": row.n, "tm": NFL_AB.get(row.tm, row.tm), "gp": int(row.gp), "pos": row.grp, "q": bool(row.qual), "s": s}
    hist = {}
    for yy in range(y - YEARS_BACK, y):
        f = os.path.join(S.CACHE, f"nflv_stats_player_week_{yy}.parquet")
        if not os.path.exists(f):
            if S.OFFLINE: continue
            Wh = nfl_week_file(yy)
        else: Wh = pd.read_parquet(f)
        if Wh is None or Wh.empty: continue
        h, _ = nfl_table(Wh)
        for pid, row in h.iterrows():
            e = E.get(pid)
            if not e or row.grp not in ("QB", "RB", "WR", "TE", "DL", "LB", "DB"): continue
            main = (r(row.epa_db, 2) if row.grp == "QB" else r(row.epa_car, 2) if row.grp == "RB" else r(row.epa_tgt, 2) if row.grp in ("WR", "TE") else None)
            hist.setdefault(e, []).append([str(yy), NFL_AB.get(row.tm, row.tm), int(row.gp), row.grp, main, r(row.cpoe) if row.grp == "QB" else r(row.tgt_sh, 3) if row.grp != "QB" and row.grp in ("RB", "WR", "TE") else None,
                                           r(row.wopr, 2) if row.grp in ("WR", "TE", "RB") else None, r(row.epar, 0), int(row.havoc) if row.grp in ("DL", "LB", "DB") else None])
    return ({"season": str(y), "players": players, "qual": "regular playing time at the position (QB 12 dropbacks or runs a team game, RB 6 touches, WR 3.5 and TE 2.5 targets or runs; defenders 1.5 tackles or havoc plays)"},
            {"cols": ["Season", "Team", "GP", "Pos", "EPA/play", "CPOE / Tgt share", "WOPR", "BFS EPA-R", "Havoc"], "rows": hist})


# ------------------------------------------------------------------------------------------------------------------- NHL
def nhl_tables(y):
    s = S.sdv("nhl_skater_boxscores", f"skater_box_{y}", refresh=False); g = S.sdv("nhl_goalie_boxscores", f"goalie_box_{y}", refresh=False)
    if s is None or g is None or s.empty: return None
    reg = lambda x: x[x.game_id.astype(str).str[4:6] == "02"]
    s, g = reg(s).copy(), reg(g).copy()
    if s.empty: return None
    mins = lambda t: pd.to_numeric(t.astype(str).str.split(":").str[0], errors="coerce") + pd.to_numeric(t.astype(str).str.split(":").str[1], errors="coerce") / 60
    s["t"] = mins(s.toi); g["t"] = mins(g.toi)
    s["fo"] = pd.to_numeric(s.faceoff_winning_pctg, errors="coerce")
    tg = s.groupby("team_abbrev").game_id.nunique().max()
    sk = s.groupby("player_id").agg(n=("player_name", "last"), tm=("team_abbrev", "last"), pos=("position", "last"), gp=("game_id", "nunique"), t=("t", "sum"),
                                   g=("goals", "sum"), a=("assists", "sum"), pts=("points", "sum"), sog=("shots_on_goal", "sum"), hits=("hits", "sum"), blk=("blocked_shots", "sum"),
                                   tk=("takeaways", "sum"), gv=("giveaways", "sum"), ppg=("power_play_goals", "sum"), pm=("plus_minus", "sum"), fo=("fo", "mean"))
    sk["grp"] = np.where(sk.pos == "D", "D", "F")
    h = sk.t / 60
    sk["p60"] = sk.pts / h; sk["g60"] = sk.g / h; sk["s60"] = sk.sog / h; sk["shp"] = 100 * sk.g / sk.sog.where(sk.sog > 0)
    sk["hit60"] = sk.hits / h; sk["blk60"] = sk.blk / h; sk["tkgv"] = sk.tk - sk.gv; sk["toi"] = sk.t / sk.gp
    sk["fo"] = sk.fo.where(sk.grp == "F") * (100 if sk.fo.max() <= 1 else 1)
    sk["qual"] = (sk.gp >= .4 * tg) & (sk.toi >= 10)
    sk["por82"] = np.nan
    for k in ("F", "D"):
        m = sk.grp == k; q = m & sk.qual
        rep = sk.loc[q, "p60"].quantile(.2) if q.sum() >= 20 else np.nan
        sk.loc[m, "por82"] = ((sk.p60 - rep) * sk.toi / 60 * 82)[m]
    sv = g.saves.sum() / max(1, g.shots_against.sum())
    es = lambda c: pd.to_numeric(g[c], errors="coerce").fillna(0)
    g["essa"] = es("even_strength_shots_against"); g["esga"] = es("even_strength_goals_against")
    go = g.groupby("player_id").agg(n=("player_name", "last"), tm=("team_abbrev", "last"), gp=("game_id", "nunique"), t=("t", "sum"), sa=("shots_against", "sum"),
                                   ga=("goals_against", "sum"), sav=("saves", "sum"), essa=("essa", "sum"), esga=("esga", "sum"))
    go["svp"] = go.sav / go.sa.where(go.sa > 0); go["essv"] = (go.essa - go.esga) / go.essa.where(go.essa > 0)
    go["gsaa"] = go.sa * (1 - sv) - go.ga; go["gsaa60"] = go.gsaa / (go.t / 60); go["gaa"] = go.ga / (go.t / 60)
    go["qual"] = go.gp >= .25 * tg; go["grp"] = "G"
    return sk, go


SK_SPECS = [("p60", 2, False), ("g60", 2, False), ("s60", 1, False), ("shp", 1, False), ("toi", 1, False), ("hit60", 1, False), ("blk60", 1, False),
            ("fo", 1, False), ("por82", 1, False)]
G_SPECS = [("svp", 3, False), ("essv", 3, False), ("gsaa", 1, False), ("gsaa60", 2, False), ("gaa", 2, True)]


def nhl_ids():
    """NHL API player id -> ESPN id, through BFS's NHL fantasy list (team + first initial + last name, as sports/awards.py)"""
    F = load("nhl_fantasy") or {}; FT, FN = {}, {}
    ik = lambda n: (key(str(n).split(" ")[0])[:1], key(" ".join(str(n).split(" ")[1:])))
    for p in F.get("players") or []:
        FT[(ik(p["n"]), p.get("tm"))] = p; FN.setdefault(ik(p["n"]), []).append(p)
    def look(n, tm):
        k_ = ik(n); p = FT.get((k_, NHL_AB.get(tm, tm))) or (FN[k_][0] if len(FN.get(k_, [])) == 1 else None)
        return p["id"] if p else None
    return look


def nhl():
    y = nhl_season(); T = nhl_tables(y)
    if T is None: return None, {}
    sk, go = T; look = nhl_ids(); ids = {}; players = {}
    for X, specs in ((sk, SK_SPECS), (go, G_SPECS)):
        for pid, row in X.iterrows():
            e = look(row.n, row.tm)
            if not e: continue
            ids[pid] = e
            ref = X[(X.grp == row.grp) & X.qual]
            players[str(e)] = {"n": row.n, "tm": NHL_AB.get(row.tm, row.tm), "gp": int(row.gp), "pos": row.grp, "q": bool(row.qual), "s": pack(row, specs, ref, bool(row.qual))}
    hist = {}
    for yy in range(y - YEARS_BACK, y):
        H = nhl_tables(yy)
        if H is None: continue
        sea = f"{yy - 1}-{str(yy)[2:]}"
        for pid, row in H[0].iterrows():
            if pid in ids: hist.setdefault(str(ids[pid]), []).append([sea, NHL_AB.get(row.tm, row.tm), int(row.gp), r(row.toi), int(row.pts), r(row.p60, 2), r(row.shp), r(row.por82), None])
        for pid, row in H[1].iterrows():
            if pid in ids: hist.setdefault(str(ids[pid]), []).append([sea, NHL_AB.get(row.tm, row.tm), int(row.gp), r(row.t / max(1, row.gp)), None, None, r(100 * row.svp, 1), None, r(row.gsaa)])
    return ({"season": f"{y - 1}-{str(y)[2:]}", "players": players, "qual": "skaters: 40% of team games and 10+ minutes a game; goalies: 25% of team games"},
            {"cols": ["Season", "Team", "GP", "TOI", "PTS", "P/60", "SH% / SV%", "BFS POR/82", "GSAA"], "rows": hist})


# --------------------------------------------------------------------------------------------------------------- build
def build():
    d = today(); at = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"); counts = {}
    yn = d.year + 1 if d.month >= 10 else d.year; wy = d.year if d.month >= 5 else d.year - 1
    jobs = {"nba": lambda: bball("nba", "espn_nba_player_boxscores", 82, yn, f"{yn - 1}-{str(yn)[2:]}"),
            "wnba": lambda: bball("wnba", "espn_wnba_player_boxscores", 44, wy, str(wy)),
            "nfl": nfl, "nhl": nhl}
    for sp, f in jobs.items():
        try:
            a, h = f()
            if not a or not a.get("players"): continue
            a["at"] = at
            if h and h.get("rows"):
                keep = set(a["players"])
                for k, v in h["rows"].items():
                    if len(v) and any(str(x[0])[:4] >= str(int(str(a["season"])[:4]) - 3) for x in v): keep.add(k)
                a["hist"] = {"cols": h["cols"], "rows": {k: v for k, v in h["rows"].items() if k in keep}}
            S.dump(a, os.path.join(OUT, f"adv_{sp}.json")); counts[sp] = (len(a["players"]), len((a.get("hist") or {}).get("rows") or {}))
        except Exception as e:
            S.STATS["fail"].append(f"advanced {sp}: {e}")
    print("advanced (players this season, players with past seasons):", counts)


if __name__ == "__main__":
    build()
