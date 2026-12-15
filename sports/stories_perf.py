"""BFS performance stories: the night's (or the week's) insane individual games, every sport BFS has player data for.

A game becomes a story when it clears a "that was insane" bar, and every story says how rare it was, counted in the
same box-score data:
  NBA, WNBA, men's college basketball: ESPN box scores (sportsdataverse). Rarity: player-games since 2016-17 (NBA, WNBA)
     or this season (college) that matched it.
  NHL: NHL box scores (sportsdataverse), rarity since 2011-12.
  NFL: nflverse weekly player stats and play-by-play (down-by-down splits, deep throws, expected points), rarity since 2016.
Nothing is written that the data does not show; every number is computed here. Called by sports/stories.py."""
import os, re, math, datetime, warnings
import numpy as np, pandas as pd
from . import sources as S
from .stories_more import pick

TN = {}
HS = {"nba": "nba", "wnba": "wnba", "ncaam": "mens-college-basketball", "nhl": "nhl", "nfl": "nfl"}
warnings.filterwarnings("ignore", category=pd.errors.PerformanceWarning)
LEAGUE = {"nba": "NBA", "wnba": "WNBA", "ncaam": "college basketball", "nhl": "NHL", "nfl": "NFL"}


def num(x):
    try: return float(x)
    except Exception: return float("nan")


def plural(n, w, ws=None):
    return f"{n:,} {w if n == 1 else (ws or w + 's')}"


def ord_(n):
    n = int(n); return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def nice_date(d):
    d = pd.Timestamp(d); return f"{d.strftime('%B')} {d.day}"


def rarity_line(k, n, since, what, pop="player-games"):
    """'Since 2016 there have been only 12 ...' with the one-in-N rate, N counted in the population that could have done it"""
    if k <= 1: return f"Nothing else like it in the data since {since}: it is the only one of the {n:,} {pop} in that time."
    one = max(1, round(n / k))
    return f"Since {since} there have been only {k:,} {what}, about one in every {one:,} {pop}."


# ------------------------------------------------------------------------------------------------ basketball
BBR = {"nba": ("espn_nba_player_boxscores", 82), "wnba": ("espn_wnba_player_boxscores", 44), "ncaam": ("espn_mens_college_basketball_player_boxscores", 31)}


def bb_frame(d, types=(2, 3)):
    d = d[d.season_type.isin(types) & (~d.did_not_play.fillna(False).astype(bool))].copy()
    n = lambda c: pd.to_numeric(d[c], errors="coerce").fillna(0) if c in d.columns else pd.Series(0.0, index=d.index)
    for c, k in (("points", "pts"), ("rebounds", "reb"), ("assists", "ast"), ("steals", "stl"), ("blocks", "blk"), ("turnovers", "tov"),
                 ("three_point_field_goals_made", "tpm"), ("three_point_field_goals_attempted", "tpa"), ("field_goals_made", "fgm"),
                 ("field_goals_attempted", "fga"), ("free_throws_made", "ftm"), ("free_throws_attempted", "fta"), ("minutes", "mp"),
                 ("offensive_rebounds", "orb"), ("defensive_rebounds", "drb"), ("fouls", "pf"), ("plus_minus", "pm")):
        d[k] = n(c)
    d = d[d.mp > 0]
    d["gmsc"] = d.pts + .4 * d.fgm - .7 * d.fga - .4 * (d.fta - d.ftm) + .7 * d.orb + .3 * d.drb + d.stl + .7 * d.ast + .7 * d.blk - .4 * d.pf - d.tov
    d["dd"] = (d[["pts", "reb", "ast", "stl", "blk"]] >= 10).sum(axis=1)
    return d


def bb_tests(sport):
    big = {"nba": 45, "wnba": 35, "ncaam": 40}[sport]; gs = {"nba": 38, "wnba": 30, "ncaam": 36}[sport]
    return [
        ("pts", lambda r: r.pts >= big, lambda H, r: (H.pts >= r.pts).sum(), lambda r: f"{int(r.pts)}-point games"),
        ("td", lambda r: r.dd >= 3 and r.pts >= 25, lambda H, r: ((H.dd >= 3) & (H.pts >= r.pts)).sum(), lambda r: f"triple-doubles with {int(r.pts)}+ points"),
        ("2020", lambda r: r.pts >= 20 and r.reb >= 20, lambda H, r: ((H.pts >= r.pts) & (H.reb >= r.reb)).sum(), lambda r: f"games with {int(r.pts)}+ points and {int(r.reb)}+ rebounds"),
        ("3s", lambda r: r.tpm >= (10 if sport != "wnba" else 8), lambda H, r: (H.tpm >= r.tpm).sum(), lambda r: f"games with {int(r.tpm)}+ threes"),
        ("perf", lambda r: r.fga >= 12 and r.fgm == r.fga, lambda H, r: ((H.fga >= r.fga) & (H.fgm == H.fga)).sum(), lambda r: f"games of {int(r.fga)}+ shots without a miss"),
        ("5x5", lambda r: min(r.pts, r.reb, r.ast, r.stl, r.blk) >= 5 and r.pts >= 10, lambda H, r: ((H[["pts", "reb", "ast", "stl", "blk"]] >= 5).all(axis=1)).sum(), lambda r: "five-by-fives (5+ in points, rebounds, assists, steals and blocks)"),
        ("gmsc", lambda r: r.gmsc >= gs, lambda H, r: (H.gmsc >= r.gmsc).sum(), lambda r: f"games with a Game Score of {r.gmsc:.1f} or better"),
    ]


def bb_stories(sport, story, now, recent_days=3):
    rel, _ = BBR[sport]; d0 = now.date()
    y = (d0.year + 1 if d0.month >= 10 else d0.year) if sport in ("nba", "ncaam") else d0.year
    cur = S.sdv(rel, f"player_box_{y}", refresh=False)
    if cur is None or cur.empty: return []
    C = bb_frame(cur)
    C["day"] = pd.to_datetime(C.game_date).dt.date
    R = C[C.day >= d0 - datetime.timedelta(days=recent_days)]
    if sport == "ncaam":
        try:
            import json
            D = json.load(open(os.path.join(os.environ.get("BFS_OUT", "data"), "ncaam.json"))); T = D.get("teams") or {}
            ok = lambda t: str(int(num(t))) in T
            top = {k for k, v in T.items() if (v.get("rk") or 999) <= 150}
            R = R[R.team_id.map(ok) & R.opponent_team_id.map(ok) & (R.team_id.map(lambda t: str(int(num(t))) in top) | R.opponent_team_id.map(lambda t: str(int(num(t))) in top) | (R.pts >= 45))]
        except Exception: return []
    if R.empty: return []
    # history for rarity: regular seasons since 2016-17 (college: this season so far)
    if sport == "ncaam": H = C[C.season_type == 2]; since = "the start of this season"; hy = []
    else:
        hy = list(range(2017 if sport == "nba" else 2016, y + 1)); parts = []
        for yy in hy:
            t = cur if yy == y else S.sdv(rel, f"player_box_{yy}", refresh=False)
            if t is not None and not t.empty: parts.append(bb_frame(t, (2,)))
        H = pd.concat(parts, ignore_index=True) if parts else C; since = "2016-17" if sport == "nba" else "2016"
    if len(H) < 500: return []
    out = []
    for r in R.itertuples():
        best = None
        for k, cond, cnt, what in bb_tests(sport):
            if not cond(r): continue
            c = int(cnt(H, r)); sc = -math.log10(max(c, 1) / len(H))
            if best is None or sc > best[0]: best = (sc, k, c, what(r))
        if not best: continue
        out.append(bb_write(sport, r, C, H, best, since, story))
    return out


def bb_write(sport, r, C, H, best, since, story):
    sc, k, cnt, what = best
    name, tm, opp = r.athlete_display_name, r.team_display_name, r.opponent_team_display_name
    won = bool(r.team_winner); ts, os_ = int(num(r.team_score)), int(num(r.opponent_team_score))
    when = nice_date(r.game_date); po = r.season_type == 3
    prior = C[(C.athlete_id == r.athlete_id) & (pd.to_datetime(C.game_date) < pd.to_datetime(r.game_date))]
    ap = prior[["pts", "reb", "ast"]].mean() if len(prior) else None
    line = f"{int(r.pts)} points ({int(r.fgm)}-of-{int(r.fga)} shooting, {int(r.tpm)}-of-{int(r.tpa)} from three, {int(r.ftm)}-of-{int(r.fta)} at the line), {int(r.reb)} rebounds and {int(r.ast)} assists"
    extra = [x for x in (f"{int(r.stl)} steals" if r.stl >= 3 else "", f"{int(r.blk)} blocks" if r.blk >= 3 else "") if x]
    blocks = [{"p": f"**{name}** put up {line}{', plus ' + ' and '.join(extra) if extra else ''} in {int(r.mp)} minutes on {when}, "
                    f"and the {tm} {'won' if won else 'lost'} {max(ts, os_)}-{min(ts, os_)} {'against' if won else 'to'} the {opp}{' in the playoffs' if po else ''}."},
              {"stats": [["Points", str(int(r.pts)), f"{int(r.fgm)}/{int(r.fga)} FG"], ["Rebounds", str(int(r.reb)), ""], ["Assists", str(int(r.ast)), ""],
                         ["Threes", f"{int(r.tpm)}/{int(r.tpa)}", ""], ["Game Score", f"{r.gmsc:.1f}", "a one-number box score"], ["Plus-minus", f"{int(r.pm):+d}", "team margin with him on the floor"]]},
              {"h": "How rare is this?"},
              {"p": rarity_line(cnt, int((H.mp >= 20).sum()), since, what, "games of 20+ minutes") + (" (Counted in ESPN's box scores, regular season.)" if sport != "ncaam" else " (Counted across Division I box scores this season.)")}]
    if ap is not None and len(prior) >= 3:
        blocks.append({"p": f"He came in averaging {ap.pts:.1f} points, {ap.reb:.1f} rebounds and {ap.ast:.1f} assists over {plural(len(prior), 'game')} this season, "
                            f"so this was {r.pts - ap.pts:+.1f} points above his usual night."})
        last = pd.concat([prior.sort_values("game_date").tail(11), pd.DataFrame([r._asdict()])])
        blocks.append({"chart": {"type": "bars", "title": f"{name}: points, game by game", "y": "points",
                                 "bars": [{"x": nice_date(g.game_date).split(" ")[0][:3] + " " + str(pd.Timestamp(g.game_date).day), "v": float(g.pts), "hi": g.game_id == r.game_id} for g in last.itertuples()],
                                 "note": "The highlighted bar is this game."}})
    blocks.append({"learn": {"t": "What Game Score is", "p": [
        "Game Score (John Hollinger's) rolls a box score into one number: points + 0.4 × field goals made − 0.7 × field-goal attempts − 0.4 × missed free throws "
        "+ 0.7 × offensive rebounds + 0.3 × defensive rebounds + steals + 0.7 × assists + 0.7 × blocks − 0.4 × fouls − turnovers.",
        f"For this game: {int(r.pts)} + 0.4 × {int(r.fgm)} − 0.7 × {int(r.fga)} − 0.4 × {int(r.fta - r.ftm)} + 0.7 × {int(r.orb)} + 0.3 × {int(r.drb)} + {int(r.stl)} + 0.7 × {int(r.ast)} "
        f"+ 0.7 × {int(r.blk)} − 0.4 × {int(r.pf)} − {int(r.tov)} = {r.gmsc:.1f}. About 10 is an average starter's night; 40 happens a handful of times a season."]}})
    sid = f"perf-{sport}-{r.game_id}-{int(num(r.athlete_id))}"
    T = {"pts": [f"{name} drops {int(r.pts)}", f"{int(r.pts)} points: {name} catches fire", f"{name} goes for {int(r.pts)}"],
         "td": [f"{name}'s {int(r.pts)}-{int(r.reb)}-{int(r.ast)} triple-double", f"{name} fills every column: {int(r.pts)}, {int(r.reb)} and {int(r.ast)}"],
         "2020": [f"{name}'s {int(r.pts)} and {int(r.reb)}", f"{int(r.pts)} points, {int(r.reb)} boards: {name} owns the paint"],
         "3s": [f"{name} hits {int(r.tpm)} threes", f"{int(r.tpm)} from deep: {name} can't miss"],
         "perf": [f"{name} goes {int(r.fgm)}-for-{int(r.fga)}", f"Perfect: {name} doesn't miss in {int(r.fga)} shots"],
         "5x5": [f"{name}'s five-by-five", f"{name} does a little of everything (5x5)"],
         "gmsc": [f"{name} has the night of the season", f"{name}'s {int(r.pts)}-point, {int(r.reb)}-rebound masterpiece" if r.reb >= r.ast else f"{name}'s {int(r.pts)}-point, {int(r.ast)}-assist masterpiece"]}[k]
    dek = f"{int(r.pts)} pts, {int(r.reb)} reb, {int(r.ast)} ast vs {opp}. " + ((f"Only {cnt:,} games like it since {since}." if sport != "ncaam" else f"Only {cnt:,} like it in Division I this season.") if cnt > 1 else "Nothing else like it in the data.")
    s = story(sid, sport, "perf", pick(sid, *T), dek, blocks, player={"id": str(int(num(r.athlete_id))), "n": name, "hs": f"https://a.espncdn.com/i/headshots/{HS[sport]}/players/full/{int(num(r.athlete_id))}.png"})
    s["score"] = sc; s["day"] = str(pd.Timestamp(r.game_date).date()); return s


# ------------------------------------------------------------------------------------------------ hockey
def nhl_stories(story, now, recent_days=3):
    d0 = now.date(); y = d0.year + 1 if d0.month >= 9 else d0.year
    mins = lambda t: pd.to_numeric(t.astype(str).str.split(":").str[0], errors="coerce").fillna(0) + pd.to_numeric(t.astype(str).str.split(":").str[1], errors="coerce").fillna(0) / 60
    def load(yy):
        s = S.sdv("nhl_skater_boxscores", f"skater_box_{yy}", refresh=False); g = S.sdv("nhl_goalie_boxscores", f"goalie_box_{yy}", refresh=False)
        if s is None or g is None or s.empty: return None, None
        s = s[s.game_id.astype(str).str[4:6].isin(["02", "03"])].copy(); g = g[g.game_id.astype(str).str[4:6].isin(["02", "03"])].copy()
        for c in ("goals", "assists", "points", "shots_on_goal", "plus_minus"): s[c] = pd.to_numeric(s[c], errors="coerce").fillna(0)
        for c in ("saves", "shots_against", "goals_against"): g[c] = pd.to_numeric(g[c], errors="coerce").fillna(0)
        s["t"] = mins(s.toi); g["t"] = mins(g.toi); return s, g
    s, g = load(y)
    if s is None: return []
    hs, hg = [s[s.game_id.astype(str).str[4:6] == "02"]], [g[g.game_id.astype(str).str[4:6] == "02"]]
    for yy in range(2012, y):
        a, b = load(yy)
        if a is not None: hs.append(a[a.game_id.astype(str).str[4:6] == "02"]); hg.append(b[b.game_id.astype(str).str[4:6] == "02"])
    HS_, HG = pd.concat(hs), pd.concat(hg)
    s["day"] = pd.to_datetime(s.game_date).dt.date; g["day"] = pd.to_datetime(g.game_date).dt.date
    cut = d0 - datetime.timedelta(days=recent_days)
    ga = g.groupby(["game_id", "team_abbrev"]).goals_against.sum()
    def result(gid, tm):
        try:
            other = [t for t in ga.loc[gid].index if t != tm][0]; mine = ga.loc[(gid, other)]; theirs = ga.loc[(gid, tm)]
            return int(mine), int(theirs), other
        except Exception: return None, None, None
    try:
        from .advanced import nhl_ids
        import json
        look = nhl_ids(); F = {str(p["id"]): p for p in json.load(open(os.path.join(os.environ.get("BFS_OUT", "data"), "nhl_fantasy.json"))).get("players", [])}
    except Exception: look, F = (lambda n, t: None), {}
    def who(n, tm):
        e = look(n, tm); p = F.get(str(e)) if e else None
        return (p["n"] if p else n), ({"id": str(e), "n": p["n"], "hs": f"https://a.espncdn.com/i/headshots/nhl/players/full/{e}.png"} if p else None)
    out = []
    for r in s[s.day >= cut].itertuples():
        best = None
        for k, ok, cnt, what in (("hat", r.goals >= 3, lambda: (HS_.goals >= r.goals).sum(), f"{int(r.goals)}-goal games"),
                                 ("pts", r.points >= 5, lambda: (HS_.points >= r.points).sum(), f"{int(r.points)}-point games")):
            if not ok: continue
            c = int(cnt()); sc = -math.log10(max(c, 1) / len(HS_))
            if best is None or sc > best[0]: best = (sc, k, c, what)
        if not best: continue
        sc, k, c, what = best; mine, theirs, opp = result(r.game_id, r.team_abbrev)
        name, pl = who(r.player_name, r.team_abbrev); sid = f"perf-nhl-{r.game_id}-{r.player_id}"
        res = f", and {r.team_abbrev} {'won' if mine > theirs else 'lost'} {max(mine, theirs)}-{min(mine, theirs)} {'against' if mine > theirs else 'to'} {opp}" if mine is not None else ""
        blocks = [{"p": f"**{name}** ({r.team_abbrev}) scored {plural(int(r.goals), 'goal')} with {plural(int(r.assists), 'assist')} on {plural(int(r.shots_on_goal), 'shot')} in {r.t:.0f} minutes on {nice_date(r.game_date)}{res}."},
                  {"stats": [["Goals", str(int(r.goals)), ""], ["Assists", str(int(r.assists)), ""], ["Points", str(int(r.points)), ""], ["Shots", str(int(r.shots_on_goal)), ""],
                             ["Ice time", f"{r.t:.1f} min", ""], ["Plus-minus", f"{int(r.plus_minus):+d}", "even-strength goal margin on the ice"]]},
                  {"h": "How rare is this?"}, {"p": rarity_line(c, int((HS_.t >= 10).sum()), "2011-12", what, "skater games of 10+ minutes") + " (NHL box scores, regular season.)"}]
        sea = s[(s.player_id == r.player_id) & (s.day < r.day)]
        if len(sea) >= 3:
            blocks.append({"p": f"Before this game he had {int(sea.goals.sum())} goals and {int(sea.points.sum())} points in {plural(len(sea), 'game')} this season "
                                f"({sea.points.mean():.2f} points a game)."})
        T = {"hat": [f"Hat trick: {name} scores {int(r.goals)}", f"{name} fills the net with {int(r.goals)} goals", f"Hats on the ice for {name}"],
             "pts": [f"{name}'s {int(r.points)}-point night", f"{int(r.points)} points: {name} runs the show"]}[k]
        st = story(sid, "nhl", "perf", pick(sid, *T), f"{int(r.goals)} G, {int(r.assists)} A. {'Only ' + format(c, ',') + ' games like it since 2011-12.' if c > 1 else 'A first in the data.'}", blocks, **({"player": pl} if pl else {}))
        st["score"] = sc; st["day"] = str(r.day); out.append(st)
    # goalies: a 45-save win, or a shutout on 35+ shots
    for r in g[(g.day >= cut)].itertuples():
        mine, theirs, opp = result(r.game_id, r.team_abbrev)
        if mine is None or mine <= theirs: continue
        so = r.goals_against == 0 and r.shots_against >= 35
        if not (so or r.saves >= 45): continue
        c = int(((HG.goals_against == 0) & (HG.shots_against >= r.shots_against)).sum()) if so else int((HG.saves >= r.saves).sum())
        sc = -math.log10(max(c, 1) / len(HG)); sid = f"perf-nhl-{r.game_id}-{r.player_id}"; gname, gpl = who(r.player_name, r.team_abbrev)
        what = f"shutouts on {int(r.shots_against)}+ shots" if so else f"games with {int(r.saves)}+ saves"
        blocks = [{"p": f"**{gname}** ({r.team_abbrev}) stopped {int(r.saves)} of {int(r.shots_against)} shots on {nice_date(r.game_date)}, and {r.team_abbrev} beat {opp} {mine}-{theirs}."},
                  {"stats": [["Saves", str(int(r.saves)), ""], ["Shots faced", str(int(r.shots_against)), ""], ["Save %", f"{r.saves / max(1, r.shots_against):.3f}", ""], ["Goals against", str(int(r.goals_against)), ""]]},
                  {"h": "How rare is this?"}, {"p": rarity_line(c, int((HG.shots_against >= 20).sum()), "2011-12", what, "goalie games facing 20+ shots") + " (NHL box scores, regular season.)"}]
        st = story(sid, "nhl", "perf", pick(sid, f"{gname} stands on his head: {int(r.saves)} saves", f"{int(r.saves)} saves: {gname} steals one"),
                   f"{int(r.saves)} saves on {int(r.shots_against)} shots in a win over {opp}.", blocks, **({"player": gpl} if gpl else {}))
        st["score"] = sc; st["day"] = str(r.day); out.append(st)
    return out


# ------------------------------------------------------------------------------------------------ football (NFL)
def nfl_stories(story, now, recent_days=4):
    from .awards import nfl_week_file, nfl_espn_ids, NFL_AB
    d0 = now.date(); y = d0.year if d0.month >= 9 else d0.year - 1
    W = nfl_week_file(y)
    if W is None or W.empty: return []
    f = os.path.join(S.CACHE, f"nflv_pbp_{y}.parquet")
    if not S.OFFLINE:
        try:
            b = S.get(f"https://github.com/nflverse/nflverse-data/releases/download/pbp/play_by_play_{y}.parquet", timeout=240); open(f + ".part", "wb").write(b); os.replace(f + ".part", f)
        except Exception as e: S.STATS["fail"].append(f"nflverse pbp {y}: {e}")
    P = pd.read_parquet(f) if os.path.exists(f) else None
    if P is None or P.empty: return []
    gd = P.groupby("game_id").agg(date=("game_date", "first"), week=("week", "first"), home=("home_team", "first"), away=("away_team", "first"),
                                 hs=("home_score", "max"), as_=("away_score", "max"))
    gd["day"] = pd.to_datetime(gd.date).dt.date
    weeks = set(gd[gd.day >= d0 - datetime.timedelta(days=recent_days)].week)
    if not weeks: return []
    H = []
    for yy in range(2016, y + 1):
        fy = os.path.join(S.CACHE, f"nflv_stats_player_week_{yy}.parquet")
        if yy == y: H.append(W)
        elif os.path.exists(fy): H.append(pd.read_parquet(fy))
    H = pd.concat(H, ignore_index=True); H = H[H.season_type == "REG"]
    for c in ("completions", "attempts", "passing_yards", "passing_tds", "passing_interceptions", "rushing_yards", "rushing_tds", "receiving_yards", "receiving_tds",
              "receptions", "carries", "def_sacks", "def_interceptions", "passing_epa", "rushing_epa", "receiving_epa"):
        H[c] = pd.to_numeric(H[c], errors="coerce").fillna(0)
    H["cp"] = H.completions / H.attempts.where(H.attempts > 0)
    E = nfl_espn_ids()
    R = W[W.week.isin(weeks)].copy()
    for c in H.columns:
        if c in R.columns and H[c].dtype.kind in "if": R[c] = pd.to_numeric(R[c], errors="coerce").fillna(0)
    R["cp"] = R.completions / R.attempts.where(R.attempts > 0)
    tests = [
        ("acc", lambda r: r.attempts >= 25 and r.cp >= .85, lambda r: ((H.attempts >= 25) & (H.cp >= r.cp)).sum(), lambda r: f"games completing {100 * r.cp:.1f}% or more of 25+ passes"),
        ("ptd", lambda r: r.passing_tds >= 5, lambda r: (H.passing_tds >= r.passing_tds).sum(), lambda r: f"games with {int(r.passing_tds)}+ touchdown passes"),
        ("pyd", lambda r: r.passing_yards >= 425, lambda r: (H.passing_yards >= r.passing_yards).sum(), lambda r: f"{int(r.passing_yards)}-yard passing games"),
        ("clean", lambda r: r.passing_tds >= 4 and r.passing_interceptions == 0 and r.passing_yards >= 300, lambda r: ((H.passing_tds >= r.passing_tds) & (H.passing_interceptions == 0) & (H.passing_yards >= r.passing_yards)).sum(),
         lambda r: f"games with {int(r.passing_tds)}+ TD passes, {int(r.passing_yards)}+ yards and no interceptions"),
        ("ryd", lambda r: r.rushing_yards >= 175, lambda r: (H.rushing_yards >= r.rushing_yards).sum(), lambda r: f"{int(r.rushing_yards)}-yard rushing games"),
        ("rtd", lambda r: r.rushing_tds + r.receiving_tds >= 4, lambda r: ((H.rushing_tds + H.receiving_tds) >= r.rushing_tds + r.receiving_tds).sum(), lambda r: f"games with {int(r.rushing_tds + r.receiving_tds)}+ touchdowns from scrimmage"),
        ("recyd", lambda r: r.receiving_yards >= 175, lambda r: (H.receiving_yards >= r.receiving_yards).sum(), lambda r: f"{int(r.receiving_yards)}-yard receiving games"),
        ("rec", lambda r: r.receptions >= 14, lambda r: (H.receptions >= r.receptions).sum(), lambda r: f"games with {int(r.receptions)}+ catches"),
        ("sack", lambda r: r.def_sacks >= 3.5, lambda r: (H.def_sacks >= r.def_sacks).sum(), lambda r: f"games with {r.def_sacks:g}+ sacks"),
        ("int", lambda r: r.def_interceptions >= 2, lambda r: (H.def_interceptions >= r.def_interceptions).sum(), lambda r: f"games with {int(r.def_interceptions)}+ interceptions"),
    ]
    global TN
    try:
        import json
        TN = {k: v.get("s") or v.get("n") or k for k, v in (json.load(open(os.path.join(os.environ.get("BFS_OUT", "data"), "nfl.json"))).get("teams") or {}).items()}
    except Exception: TN = {}
    out = []
    for r in R.itertuples():
        best = None
        for k, cond, cnt, what in tests:
            try: ok = cond(r)
            except Exception: ok = False
            if not ok: continue
            c = int(cnt(r)); sc = -math.log10(max(c, 1) / len(H))
            if best is None or sc > best[0]: best = (sc, k, c, what(r))
        if not best: continue
        g = gd[(gd.week == r.week) & ((gd.home == r.team) | (gd.away == r.team))]
        if g.empty: continue
        gid = g.index[0]; gg = g.iloc[0]
        out.append(nfl_write(r, best, gid, gg, P[P.game_id == gid], E, NFL_AB, H, story))
    return out


def nfl_write(r, best, gid, gg, PP, E, NFL_AB, H, story):
    sc, k, cnt, what = best
    home = gg.home == r.team; mine, theirs = (gg.hs, gg.as_) if home else (gg.as_, gg.hs); opp = gg.away if home else gg.home
    name = r.player_display_name; pos = r.position; tm = TN.get(r.team, r.team); opp = TN.get(opp, opp)
    res = f"{'won' if mine > theirs else 'lost' if mine < theirs else 'tied'} {int(max(mine, theirs))}-{int(min(mine, theirs))}"
    blocks = []; tiles = []; perfect = []
    if pos == "QB" or r.attempts >= 15:
        pa = PP[(PP.passer_player_id == r.player_id) & (PP.pass_attempt == 1) & (PP.sack == 0) & (PP.two_point_attempt == 0)]
        blocks.append({"p": f"**{name}** went {int(r.completions)}-of-{int(r.attempts)} for {int(r.passing_yards)} yards, {plural(int(r.passing_tds), 'touchdown')} and "
                            f"{'no interceptions' if not r.passing_interceptions else plural(int(r.passing_interceptions), 'interception')} in Week {int(r.week)} against the {opp}; "
                            f"the {tm} {res}."})
        tiles = [["Comp/Att", f"{int(r.completions)}/{int(r.attempts)}", f"{100 * r.completions / max(1, r.attempts):.1f}%"], ["Yards", str(int(r.passing_yards)), f"{r.passing_yards / max(1, r.attempts):.1f} a throw"],
                 ["TD / INT", f"{int(r.passing_tds)} / {int(r.passing_interceptions)}", ""], ["EPA", f"{r.passing_epa:+.1f}", "expected points added passing"]]
        if len(pa) >= 10:
            rows = []
            for dn in (1, 2, 3, 4):
                x = pa[pa.down == dn]
                if not len(x): continue
                cm, at = int(x.complete_pass.sum()), len(x)
                fd = int(x.first_down.fillna(0).sum()) if "first_down" in x else 0
                rows.append([f"{ord_(dn)} down", f"{cm}/{at}", f"{100 * cm / at:.0f}%", str(int(x.passing_yards.fillna(0).sum())), str(int(x.pass_touchdown.fillna(0).sum())), str(int(x.interception.fillna(0).sum())), str(fd), f"{x.epa.fillna(0).sum():+.1f}"])
                if at >= 5 and cm == at: perfect.append((dn, at))
            blocks.append({"h": "Down by down"})
            blocks.append({"table": {"cols": ["Down", "Comp/Att", "Pct", "Yards", "TD", "INT", "1st downs", "EPA"], "rows": rows, "hm": [6, 7]}})
            if perfect:
                ds = " and ".join(ord_(d) for d, _ in perfect); n = sum(a for _, a in perfect)
                blocks.append({"p": f"The detail that jumps off the sheet: on {ds} down he did not throw a single incompletion, {n} of {n}. Those are the downs where defenses "
                                    "know a pass is coming and sit on the sticks, and he still never missed."})
            deep = pa[pa.air_yards >= 20]
            if len(deep):
                blocks.append({"p": f"Deep shots (20+ yards in the air): {int(deep.complete_pass.sum())} of {len(deep)} for {int(deep.passing_yards.fillna(0).sum())} yards. "
                                    f"Average depth of all his throws: {pa.air_yards.mean():.1f} yards." + (f" Completion % over expected: {pa.cpoe.mean():+.1f} (how much more often his passes were caught than an average passer's would be on the same throws)." if pa.cpoe.notna().sum() >= 10 else "")})
            t3 = pa[pa.down == 3]
            if len(t3) >= 3:
                conv = int(t3.first_down.fillna(0).sum())
                blocks.append({"p": f"On third down he moved the chains {conv} of {len(t3)} times through the air."})
    else:
        if r.rushing_yards >= 60 or k in ("ryd", "rtd"):
            ru = PP[(PP.rusher_player_id == r.player_id) & (PP.rush_attempt == 1)]
            blocks.append({"p": f"**{name}** ran {int(r.carries)} times for {int(r.rushing_yards)} yards and {plural(int(r.rushing_tds), 'touchdown')}"
                                + (f", caught {int(r.receptions)} passes for {int(r.receiving_yards)} yards" if r.receptions else "") + f" in Week {int(r.week)} against the {opp}; the {tm} {res}."})
            if len(ru): blocks.append({"p": f"{int((ru.yards_gained >= 10).sum())} of his runs went for 10+ yards; the longest went {int(ru.yards_gained.max())}. "
                                            f"His runs added {ru.epa.fillna(0).sum():+.1f} expected points in all."})
            tiles = [["Carries", str(int(r.carries)), ""], ["Rush yards", str(int(r.rushing_yards)), f"{r.rushing_yards / max(1, r.carries):.1f} a carry"], ["Touchdowns", str(int(r.rushing_tds + r.receiving_tds)), ""]]
        elif r.receptions or r.receiving_yards:
            tg = PP[(PP.receiver_player_id == r.player_id) & (PP.pass_attempt == 1)]
            blocks.append({"p": f"**{name}** caught {int(r.receptions)} of {int(r.targets)} targets for {int(r.receiving_yards)} yards and {plural(int(r.receiving_tds), 'touchdown')} "
                                f"in Week {int(r.week)} against the {opp}; the {tm} {res}."})
            if len(tg): blocks.append({"p": f"{int(r.receiving_yards_after_catch)} of those yards came after the catch. Passes thrown his way added {tg.epa.fillna(0).sum():+.1f} expected points."})
            tiles = [["Catches", f"{int(r.receptions)}/{int(r.targets)}", ""], ["Yards", str(int(r.receiving_yards)), f"{r.receiving_yards / max(1, r.receptions):.1f} a catch"], ["Touchdowns", str(int(r.receiving_tds)), ""]]
        else:
            blocks.append({"p": f"**{name}** ({pos}) had {r.def_sacks:g} sacks, {int(r.def_qb_hits)} quarterback hits, {int(r.def_tackles_for_loss)} tackles for loss and "
                                f"{plural(int(r.def_interceptions), 'interception')} in Week {int(r.week)} against the {opp}; the {tm} {res}."})
            tiles = [["Sacks", f"{r.def_sacks:g}", ""], ["QB hits", str(int(r.def_qb_hits)), ""], ["INT", str(int(r.def_interceptions)), ""], ["Passes defended", str(int(r.def_pass_defended)), ""]]
    if tiles: blocks.insert(1, {"stats": tiles})
    popn, popw = ((H.attempts >= 20).sum(), "quarterback games with 20+ passes") if k in ("acc", "ptd", "pyd", "clean") else \
        ((H.carries >= 10).sum(), "games with 10+ carries") if k == "ryd" else ((H.carries + H.targets >= 10).sum(), "games with 10+ touches or targets") if k == "rtd" else \
        ((H.targets >= 4).sum(), "games with 4+ targets") if k in ("recyd", "rec") else ((H.def_tackles_solo + H.def_tackle_assists + H.def_sacks + H.def_pass_defended >= 1).sum(), "defensive player-games")
    blocks += [{"h": "How rare is this?"}, {"p": rarity_line(cnt, int(popn), "2016", what, popw) + " (nflverse box scores, regular seasons.)"}]
    if pos == "QB":
        blocks.append({"learn": {"t": "What EPA means", "p": ["Expected points (EP) say how many points a drive is worth on average from a given down, distance and spot on the field, "
                                                               "built from every NFL play of the last two decades. EPA, expected points added, is the change a play makes: a 3rd-and-8 conversion "
                                                               "adds a lot, a 2-yard checkdown on 3rd-and-8 loses some, an interception loses a lot.",
                                                               "Adding up a quarterback's EPA tells you how much he moved his team toward points, which is why analysts trust it more than yards."]}})
    T = {"acc": [f"{name} goes {int(r.completions)}-of-{int(r.attempts)}", f"{int(r.completions)} for {int(r.attempts)}: {name} barely misses", f"Surgical: {name}'s {int(r.completions)}-of-{int(r.attempts)} day"],
         "ptd": [f"{name} throws {int(r.passing_tds)} touchdowns", f"{int(r.passing_tds)} TD passes for {name}"],
         "pyd": [f"{name} airs it out for {int(r.passing_yards)}", f"{int(r.passing_yards)} yards: {name} goes off"],
         "clean": [f"{name}: {int(r.passing_tds)} TDs, 0 picks", f"{name}'s flawless {int(r.passing_tds)}-touchdown day"],
         "ryd": [f"{name} runs for {int(r.rushing_yards)}", f"{int(r.rushing_yards)} rushing yards: {name} runs wild"],
         "rtd": [f"{name} scores {int(r.rushing_tds + r.receiving_tds)} times", f"{int(r.rushing_tds + r.receiving_tds)} touchdowns for {name}"],
         "recyd": [f"{name} goes for {int(r.receiving_yards)} receiving", f"{int(r.receiving_yards)} yards: nobody could cover {name}"],
         "rec": [f"{name} catches {int(r.receptions)}", f"{int(r.receptions)} catches: {name} is everywhere"],
         "sack": [f"{name} gets home {r.def_sacks:g} times", f"{r.def_sacks:g} sacks: {name} wrecks the pocket"],
         "int": [f"{name} picks off {int(r.def_interceptions)}", f"Ballhawk: {name}'s {int(r.def_interceptions)} interceptions"]}[k]
    if k == "acc" and perfect:
        dw = " or ".join(["first", "second", "third", "fourth"][d - 1] for d, _ in perfect)
        T = [f"{name} goes {int(r.completions)}-of-{int(r.attempts)} and never misses on {dw} down", f"{int(r.completions)} of {int(r.attempts)}, and perfect on {dw} down: {name}"]
    sid = f"perf-nfl-{gid}-{r.player_id}"; e = E.get(r.player_id)
    dek = f"Week {int(r.week)} vs {opp}. " + (f"Only {cnt:,} games like it since 2016." if cnt > 1 else "A first since at least 2016.")
    s = story(sid, "nfl", "perf", pick(sid, *T), dek, blocks, **({"player": {"id": e, "n": name, "hs": f"https://a.espncdn.com/i/headshots/nfl/players/full/{e}.png"}} if e else {}))
    s["score"] = sc; s["day"] = str(gg.day); return s


# ------------------------------------------------------------------------------------------------ soccer: hat tricks
def soccer_stories(story, now, recent_days=3):
    """hat tricks (3+ goals by one player, own goals and shootouts not counted) in the leagues BFS rates, from ESPN's
    scoreboards of the last few days"""
    if S.OFFLINE: return []
    from .soccer import LEAGUES, SITE
    out = []
    for lg, L in LEAGUES.items():
        for k in range(recent_days + 1):
            day = (now - datetime.timedelta(days=k)).strftime("%Y%m%d")
            try: js = S.get_json(f"{SITE}{L['code']}/scoreboard?dates={day}", timeout=30)
            except Exception as e:
                S.STATS["fail"].append(f"soccer perf {lg} {day}: {e}"); continue
            for ev in js.get("events", []):
                c = (ev.get("competitions") or [{}])[0]
                if ((c.get("status") or ev.get("status") or {}).get("type") or {}).get("state") != "post": continue
                teams = {str(x["team"]["id"]): x for x in c.get("competitors", [])}
                goals = {}
                for d in c.get("details") or []:
                    if not d.get("scoringPlay") or d.get("ownGoal") or d.get("shootout"): continue
                    for a in (d.get("athletesInvolved") or [])[:1]:
                        g = goals.setdefault(str(a.get("id")), {"a": a, "t": str((d.get("team") or {}).get("id")), "m": [], "pk": 0})
                        g["m"].append((d.get("clock") or {}).get("displayValue", "")); g["pk"] += 1 if d.get("penaltyKick") else 0
                for pid, g in goals.items():
                    if len(g["m"]) < 3 or g["t"] not in teams: continue
                    me = teams[g["t"]]; op = [x for x in teams.values() if x is not me]
                    if not op: continue
                    op = op[0]; ms, os_ = int(num(me.get("score"))), int(num(op.get("score")))
                    nm = g["a"].get("displayName") or g["a"].get("fullName") or "a player"
                    res = "won" if ms > os_ else "drew" if ms == os_ else "lost"
                    n = len(g["m"]); word = {3: "hat trick", 4: "four-goal game", 5: "five-goal game"}.get(n, f"{n}-goal game")
                    mins = [int(m.group(1)) for m in (re.match(r"\s*(\d+)", x or "") for x in g["m"]) if m]
                    span = (max(mins) - min(mins)) if len(mins) >= 2 else None
                    blocks = [{"p": f"**{nm}** scored {n} times for {me['team'].get('displayName')} against {op['team'].get('displayName')} on {nice_date(ev.get('date'))} "
                                    f"({', '.join(g['m'])}{', ' + plural(g['pk'], 'penalty', 'penalties') if g['pk'] else ''}), and {me['team'].get('shortDisplayName') or me['team'].get('displayName')} {res} {ms}-{os_}."},
                              {"stats": [["Goals", str(n), ""], ["Penalties", str(g["pk"]), "of his goals"], ["Final", f"{ms}-{os_}", res]]}]
                    if span is not None:
                        blocks.append({"p": f"From his first goal to his last: {span} minutes." + (" A true hat trick in a hurry." if span <= 20 else "")})
                    blocks.append({"p": ("None of them came from the penalty spot: all " + str(n) + " in open play or from set pieces." if not g["pk"] else f"{g['pk']} came from the penalty spot, {n - g['pk']} from open play or set pieces.")
                                        + f" Scoring three in one {LEAGUES[lg]['n']} match is rare enough that every one goes in the book."})
                    sid = f"perf-{lg}-{ev.get('id')}-{pid}"
                    st = story(sid, lg, "perf", pick(sid, f"{nm}'s {word} against {op['team'].get('shortDisplayName') or op['team'].get('displayName')}", f"{n} goals: {nm} runs riot", f"Hat-trick hero: {nm}" if n == 3 else f"{n} goals for {nm}"),
                               f"{n} goals ({', '.join(g['m'])}) in a {ms}-{os_} {('win' if res == 'won' else 'draw' if res == 'drew' else 'loss')}.", blocks,
                               player={"id": pid, "n": nm, "hs": f"https://a.espncdn.com/i/headshots/soccer/players/full/{pid}.png"})
                    st["score"] = 3.0 + .5 * (n - 3); st["day"] = str(pd.Timestamp(ev.get("date")).date()); out.append(st)
    return out


# ------------------------------------------------------------------------------------------------ all of them
def perf_stories(story, now):
    out = []
    for name, fn in (("nba", lambda: bb_stories("nba", story, now)), ("wnba", lambda: bb_stories("wnba", story, now)), ("ncaam", lambda: bb_stories("ncaam", story, now)),
                     ("nhl", lambda: nhl_stories(story, now)), ("nfl", lambda: nfl_stories(story, now)), ("soccer", lambda: soccer_stories(story, now))):
        try: out += fn()
        except Exception as e:
            import traceback; traceback.print_exc(); S.STATS["fail"].append(f"perf stories {name}: {e}")
    return out
