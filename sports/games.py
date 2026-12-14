"""Every game BFS needs for one sport, as one table with ESPN team ids:
history (for Elo and last season's carry-over) from the open data releases, and ESPN's own scoreboards for the most
recent days and the games coming up. Columns: id, t (days since 2000, UTC), date, season, post, home, away, hs, as_,
margin (home minus away; an NHL shootout counts as 0.25), neutral, done."""
import datetime, math
from zoneinfo import ZoneInfo
import numpy as np, pandas as pd
from . import sources as S
from .teams import NHL_ABBR, MLB_ID

T0 = pd.Timestamp("2000-01-01", tz="UTC")
ET = ZoneInfo("America/New_York")
FIRST = 2014          # history kept for Elo (it settles within two seasons; more costs time without changing ranks)


def tdays(s):
    return (pd.to_datetime(s, utc=True, errors="coerce") - T0).dt.total_seconds() / 86400.0


def now_t():
    return (pd.Timestamp.now(tz="UTC") - T0).total_seconds() / 86400.0


def current_season(sport, today=None):
    """the season being played (or the last one finished): NBA/NHL/college hoops are named for the year they end,
    MLB/NFL/college football for the year they start"""
    d = today or datetime.datetime.now(ET).date()
    if sport in ("nba", "nhl", "ncaam"): return d.year + 1 if d.month >= 8 else d.year
    if sport == "mlb": return d.year if d.month >= 3 else d.year - 1
    if sport == "wnba": return d.year if d.month >= 4 else d.year - 1          # May to October
    return d.year if d.month >= 8 else d.year - 1     # nfl, ncaaf (bowls and playoffs run into January)


def _frame(**cols):
    g = pd.DataFrame(cols)
    g["hs"] = pd.to_numeric(g.hs, errors="coerce").astype(float); g["as_"] = pd.to_numeric(g.as_, errors="coerce").astype(float)
    g["margin"] = g.hs - g.as_
    return g


def from_sdv(sport, cur):
    """history and this season's finished games from the open data releases"""
    parts = []
    for y in range(FIRST, cur + 1):
        refresh = y >= cur - (1 if sport in ("mlb",) else 0)
        if sport == "nba": d = S.sdv("espn_nba_schedules", f"nba_schedule_{y}", refresh)
        elif sport == "wnba": d = S.sdv("espn_wnba_schedules", f"wnba_schedule_{y}", refresh)
        elif sport == "ncaam": d = S.sdv("espn_mens_college_basketball_schedules", f"mbb_schedule_{y}", refresh)
        elif sport == "nhl": d = S.sdv("nhl_schedules", f"nhl_schedule_{y}", refresh)
        elif sport == "mlb": d = S.sdv("mlb_schedules", f"mlb_schedule_{y}", refresh)
        elif sport == "ncaaf": d = S.sdv("cfb_schedules", f"cfb_schedules_{y}", refresh)
        else: d = None
        if d is None or not len(d): continue
        if sport in ("nba", "ncaam", "wnba"):
            d = d[d.season_type.isin([2, 3])]
            if "type_abbreviation" in d:      # all-star exhibitions are not real games between real teams
                d = d[d.type_abbreviation.astype(str) != "ALLSTAR"]
            if sport == "wnba":       # the All-Star game's "teams" play once a year: not real teams
                n = pd.concat([d.home_id, d.away_id]).value_counts(); real = set(n[n >= 10].index) if n.max() >= 10 else set(n.index)
                d = d[d.home_id.isin(real) & d.away_id.isin(real)]
            ok = d.status_type_completed.astype(bool)
            parts.append(_frame(id=d.id.astype(str), t=tdays(d.date), season=d.season.astype(int), post=(d.season_type == 3),
                                home=d.home_id.astype(str), away=d.away_id.astype(str), hs=pd.to_numeric(d.home_score, errors="coerce"),
                                as_=pd.to_numeric(d.away_score, errors="coerce"), neutral=d.neutral_site.astype(bool), done=ok,
                                # the in-season cup finals (NBA Cup, WNBA Commissioner's Cup) count for the ratings but not the standings
                                xs=(d.type_abbreviation.astype(str) == "CC") if "type_abbreviation" in d else False))
        elif sport == "nhl":
            d = d[d.game_type.isin(["R", "P"])]
            h = d.home_team_abbr.map(NHL_ABBR); a = d.away_team_abbr.map(NHL_ABBR)
            ok = d.game_state.isin(["OFF", "FINAL"])
            f = _frame(id="nhl" + d.game_id.astype(str), t=tdays(d.game_time), season=d.season.astype(int), post=(d.game_type == "P"),
                       home=h, away=a, hs=pd.to_numeric(d.home_score, errors="coerce"), as_=pd.to_numeric(d.away_score, errors="coerce"),
                       neutral=False, done=ok)
            so = d.shootout.astype(bool).to_numpy() & (f.margin.abs() == 1).to_numpy()
            f.loc[so, "margin"] = np.sign(f.margin[so]) * 0.25
            parts.append(f[f.home.notna() & f.away.notna()])
        elif sport == "mlb":
            d = d[d.game_type.isin(["R", "F", "D", "L", "W"])]
            h = d.home_team_id.astype(str).map(MLB_ID); a = d.away_team_id.astype(str).map(MLB_ID)
            f = _frame(id="mlb" + d.game_pk.astype(str), t=tdays(d.game_datetime), season=d.season.astype(int), post=(d.game_type != "R"),
                       home=h, away=a, hs=pd.to_numeric(d.home_score, errors="coerce"), as_=pd.to_numeric(d.away_score, errors="coerce"),
                       neutral=False, done=(d.status_code == "F"))
            parts.append(f[f.home.notna() & f.away.notna()])
        elif sport == "ncaaf":
            f = _frame(id=d.game_id.astype(str), t=tdays(d.start_date), season=d.season.astype(int), post=(d.season_type == "postseason"),
                       home=d.home_id.astype(str), away=d.away_id.astype(str), hs=pd.to_numeric(d.home_points, errors="coerce"),
                       as_=pd.to_numeric(d.away_points, errors="coerce"), neutral=d.neutral_site.astype(bool),
                       done=d.completed.astype(bool) & d.home_points.notna() & d.away_points.notna())
            f["div_h"] = d.home_division.values; f["div_a"] = d.away_division.values
            f["conf_h"] = d.home_conference.values; f["conf_a"] = d.away_conference.values
            f["name_h"] = d.home_team.values; f["name_a"] = d.away_team.values
            parts.append(f)
    if not parts: return pd.DataFrame(columns=["id", "t", "season", "post", "home", "away", "hs", "as_", "margin", "neutral", "done"])
    g = pd.concat(parts, ignore_index=True)
    g["xs"] = g["xs"].fillna(False).astype(bool) if "xs" in g else False
    return g[g.t.notna() & (g.home != g.away)]


def from_nflverse(cur):
    d = S.nfl_games()
    if d is None: return None
    d = d[d.game_type.isin(["REG", "WC", "DIV", "CON", "SB"]) & (d.season >= FIRST)]
    k = pd.to_datetime(d.gameday + " " + d.gametime.fillna("13:00"), errors="coerce").dt.tz_localize(ET, ambiguous="NaT", nonexistent="NaT")
    t = (k.dt.tz_convert("UTC") - T0).dt.total_seconds() / 86400.0
    hs = pd.to_numeric(d.home_score, errors="coerce"); as_ = pd.to_numeric(d.away_score, errors="coerce")
    g = _frame(id=d.game_id.astype(str), t=t, season=d.season.astype(int), post=(d.game_type != "REG"), home=d.home_team, away=d.away_team,
               hs=hs, as_=as_, neutral=d.location.eq("Neutral"), done=hs.notna() & as_.notna())
    g["week"] = d.week.values; g["spread"] = pd.to_numeric(d.spread_line, errors="coerce").values
    return g[g.t.notna()]


def espn_window(sport, g_done_cur):
    """ESPN's scoreboards from a few days back (further if the open data is behind) to a few days ahead"""
    today = datetime.datetime.now(ET).date()
    back = 3
    if g_done_cur is not None and len(g_done_cur):
        last = (T0 + pd.Timedelta(days=float(g_done_cur.t.max()))).tz_convert(ET).date()
        gap = (today - last).days
        if 3 < gap <= 30: back = gap + 1
    ahead = 2 if sport == "ncaam" else 6 if sport in ("nfl", "ncaaf") else 3
    days = [(today + datetime.timedelta(days=k)).strftime("%Y%m%d") for k in range(-back, ahead + 1)]
    return S.espn_days(sport, days)


def merge_espn(sport, g, ev):
    """add ESPN's finished games that the open data does not have yet; return (games, upcoming/in-progress list)"""
    if not ev: return g, []
    have_id = set(g.id) if len(g) else set()
    key = {}
    if sport in ("nhl", "mlb") and len(g):
        for i, h, a, t in zip(g.id, g.home, g.away, g.t):
            key.setdefault((h, a), []).append((t, i))
    rows = []; upcoming = []; seen_up = set()
    for e in ev:
        h, a = e["home"]["id"], e["away"]["id"]
        t = float(tdays(pd.Series([e["date"]])).iloc[0])
        if e["done"] and e["home"]["score"] is not None and e["away"]["score"] is not None:
            if e["id"] in have_id: continue
            if sport in ("nhl", "mlb"):
                near = [i for (tt, i) in key.get((h, a), []) if abs(tt - t) < (0.2 if sport == "mlb" else 1.5)]
                if near: continue
            hs, as_ = e["home"]["score"], e["away"]["score"]
            m = hs - as_
            if sport == "nhl" and "SO" in (e.get("detail") or "") and abs(m) == 1: m = math.copysign(0.25, m)
            rows.append({"id": e["id"], "t": t, "season": int(e["season"] or 0), "post": e.get("stype") == 3, "home": h, "away": a,
                         "hs": hs, "as_": as_, "margin": m, "neutral": e["neutral"], "done": True, "src": "espn"})
            have_id.add(e["id"])
        elif e["state"] in ("pre", "in") and e.get("stype") in (2, 3, None) and e["id"] not in seen_up:
            seen_up.add(e["id"]); upcoming.append({**e, "t": t})    # (college football's scoreboard returns a whole week per date)
    if rows:
        g = pd.concat([g, pd.DataFrame(rows)], ignore_index=True)
    return g, upcoming
