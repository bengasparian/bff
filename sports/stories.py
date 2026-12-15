"""BFS Stories: articles written from the numbers, with their own charts, for every sport.

Every number in a story is computed here from the same data the rankings use (data/{sport}.json, the open box scores,
data/{sport}_fantasy.json, data/mma.json, data/boxing.json); the words are chosen from those numbers, never invented.
Kinds: power rankings, streak checks (is a hot or cold run real, or luck?), the luck report (point differential vs
record), upsets, game previews, player form (hot and cold), BFS vs the polls (college), fight previews and recaps (UFC),
belt tracker (boxing).
    python -m sports.stories        -> data/stories.json (newest first; older stories kept 45 days)
"""
import os, sys, json, math, datetime
import numpy as np, pandas as pd
from . import sources as S
from .games import T0, ET
from .teams import NHL_ABBR
from . import stories_more as X
from .stories_more import pick

OUT = os.environ.get("BFS_OUT", "data")
NOW = datetime.datetime.now(datetime.timezone.utc)
KEEP_DAYS = 45
PERF_DAY = 15                                       # new big-game stories a day, at most
STREAK = {"nba": 5, "wnba": 5, "nhl": 5, "mlb": 6, "ncaam": 7, "ncaaf": 5, "nfl": 4}
SLUMP = {"nba": 5, "wnba": 5, "nhl": 5, "mlb": 6, "ncaam": 5, "ncaaf": 4, "nfl": 4}
CLOSE = {"nba": 5, "wnba": 5, "nhl": 1, "mlb": 1, "ncaam": 5, "ncaaf": 8, "nfl": 8}
UNIT = {"nba": "points", "wnba": "points", "nhl": "goals", "mlb": "runs", "ncaam": "points", "ncaaf": "points", "nfl": "points"}
LEAGUE = {"nba": "NBA", "wnba": "WNBA", "nhl": "NHL", "mlb": "MLB", "ncaam": "college basketball", "ncaaf": "college football", "nfl": "NFL"}
HEAD = {"nba": "nba", "wnba": "wnba", "nhl": "nhl", "mlb": "mlb", "ncaam": "mens-college-basketball", "ncaaf": "college-football", "nfl": "nfl"}


def rnd(x, n=1):
    """round half away from zero (the page rounds the same way, so stories, tables and charts show the same digits)"""
    k = 10 ** n
    return math.copysign(math.floor(abs(x) * k + 0.5 + 1e-9) / k, x)


def f1(x, n=1):
    if x is None: return "n/a"
    r = rnd(x, n)
    return f"{r:+.{n}f}" if r != 0 else f"{0:.{n}f}"


def pct(x, n=1):
    return f"{rnd(100 * x, n):.{n}f}%"


def day(t):
    return (T0 + pd.Timedelta(days=float(t))).tz_convert(ET)


def nm(D, t, short=True):
    m = D["teams"].get(t) or {}
    return (m.get("s") if short else m.get("n")) or m.get("n") or m.get("ab") or str(t)


def ordinal(n):
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def poss(name):
    return name + ("'" if name.endswith("s") else "'s")


def the(sport):
    return "" if sport in ("ncaam", "ncaaf") else "the "


def by(m, u):
    """'winning by 8.7 points a game' / 'losing by 3.1 goals a game'"""
    return f"{'winning' if m >= 0 else 'losing'} by {abs(m):.1f} {u} a game"


START = {"nba": "tip-off", "wnba": "tip-off", "ncaam": "tip-off", "nhl": "puck drop", "mlb": "first pitch", "nfl": "kickoff", "ncaaf": "kickoff"}


def story(sid, sport, kind, title, dek, blocks, **kw):
    return {"id": sid, "sport": sport, "kind": kind, "at": NOW.isoformat(timespec="minutes"), "title": title, "dek": dek, "blocks": blocks, **kw}


def team_games(D, t):
    """this season's finished games for one team, oldest first: (t, opp, home?, my score, their score, margin, my pre-game win chance)"""
    out = []
    for gid, tt, h, a, hs, as_, p, post, neu in D["games"]:
        if t not in (h, a) or hs is None or as_ is None: continue
        mine = h == t
        ms, ts = (hs, as_) if mine else (as_, hs)
        out.append({"id": gid, "t": tt, "opp": a if mine else h, "home": mine and not neu, "ms": ms, "ts": ts, "m": ms - ts,
                    "p": (p if mine else 1 - p) if p is not None else None, "post": post})
    return out


# ------------------------------------------------------------------------------------------------ box-score factors
def box(sport, season):
    """per team-game shooting/possession numbers from the open team box scores (NBA, college hoops, NHL)"""
    try:
        if sport in ("nba", "ncaam", "wnba"):
            rel = {"nba": "espn_nba_team_boxscores", "wnba": "espn_wnba_team_boxscores"}.get(sport, "espn_mens_college_basketball_team_boxscores")
            d = S.sdv(rel, f"team_box_{season}", refresh=True)
            if d is None: return None
            d = d[d.season_type.isin([2, 3])] if "season_type" in d else d
            b = pd.DataFrame({"gid": d.game_id.astype("int64").astype(str), "team": d.team_id.astype("int64").astype(str),
                              "fgm": d.field_goals_made, "fga": d.field_goals_attempted, "tpm": d.three_point_field_goals_made,
                              "tpa": d.three_point_field_goals_attempted, "ftm": d.free_throws_made, "fta": d.free_throws_attempted,
                              "orb": d.offensive_rebounds, "drb": d.defensive_rebounds, "tov": d.get("total_turnovers", d.get("turnovers"))})
            for c in ("fgm", "fga", "tpm", "tpa", "ftm", "fta", "orb", "drb", "tov"): b[c] = pd.to_numeric(b[c], errors="coerce")
            o = b.rename(columns={c: "o_" + c for c in b.columns if c not in ("gid",)})
            b = b.merge(o, on="gid"); b = b[b.team != b.o_team]
            return b
        if sport == "nhl":
            d = S.sdv("nhl_team_boxscores", f"team_box_{season}", refresh=True)
            if d is None: return None
            d = d[d.game_id.astype(str).str[4:6].isin(["02", "03"])]
            b = pd.DataFrame({"gid": d.game_id.astype(str), "team": d.team_abbrev.map(NHL_ABBR), "g": d.goals, "sog": d.shots_on_goal,
                              "sv": d.saves, "ga": d.goals_against, "date": d.game_date})
            o = b.rename(columns={c: "o_" + c for c in b.columns if c not in ("gid", "date")})
            b = b.merge(o.drop(columns=["date"], errors="ignore"), on="gid"); b = b[b.team != b.o_team]
            return b
    except Exception as e:
        S.STATS["fail"].append(f"box {sport}: {e}")
    return None


def four(b):
    """Dean Oliver's four factors from summed box numbers (and the opponent's three-point percentage)"""
    s = b.sum(numeric_only=True)
    poss_t = s.fga + 0.44 * s.fta + s.tov
    return {"eFG%": (s.fgm + 0.5 * s.tpm) / s.fga, "TOV%": s.tov / poss_t, "ORB%": s.orb / (s.orb + s.o_drb), "FT/FGA": s.ftm / s.fga,
            "Opp eFG%": (s.o_fgm + 0.5 * s.o_tpm) / s.o_fga, "Opp 3P%": s.o_tpm / s.o_tpa if s.o_tpa else float("nan"), "3P%": s.tpm / s.tpa if s.tpa else float("nan")}


def pdo(b):
    s = b.sum(numeric_only=True)
    # goals on shots = shots minus the other goalie's saves (shootout goals left out), so the league adds up to exactly 100
    sh = (s.sog - s.o_sv) / s.sog if s.sog else float("nan"); sv = s.sv / s.o_sog if s.o_sog else float("nan")
    return {"SH%": sh, "SV%": sv, "PDO": 100 * (sh + sv), "Shot share": s.sog / (s.sog + s.o_sog)}


# ------------------------------------------------------------------------------------------------ team-sport stories
def power_story(sport, D):
    order = D["order"]; T = D["teams"]
    if len(order) < 8: return None
    n = 25 if sport in ("ncaam", "ncaaf") else 10
    top = order[:n]
    moves = [(t, T[t]["rk7"] - T[t]["rk"]) for t in order[: max(n * 2, 30)] if T[t].get("rk7")]
    riser = max(moves, key=lambda x: x[1]) if moves else None
    faller = min(moves, key=lambda x: x[1]) if moves else None
    wk = datetime.datetime.now(ET).isocalendar()
    sid = f"{sport}-power-{D['season']}-w{wk[1]}"
    t1 = top[0]; m1 = T[t1]
    u = D["unit"]
    lead = T[top[0]]["P"] - T[top[1]]["P"]
    stay = m1.get("rk7") == 1
    title = (f"BFS {D['label']} Power Rankings: {nm(D, t1)} " + (pick(sid + "t", "stay on top", "hold No. 1", "still set the pace", "keep the top spot") if stay else
             pick(sid + "t", "take over No. 1", "climb to No. 1", "move to the top") if m1.get("rk7") else "start at No. 1"))
    blocks = [{"p": f"BFS Power measures how many {u} better than an average {LEAGUE[sport]} team each team is on a neutral field, from every game "
                    f"this season (recent games count more) plus a carry-over from last season. {the(sport).capitalize()}**{nm(D, t1, False)}** ({m1['rec']}) lead{'s' if sport in ('ncaam', 'ncaaf') else ''} at "
                    f"**{f1(m1['P'])}**, {lead:.1f} {u} clear of {the(sport)}**{nm(D, top[1], False)}** ({T[top[1]]['rec']})."}]
    # chart: the season so far for the top five and the week's biggest mover
    show = list(dict.fromkeys(top[:5] + ([riser[0]] if riser and riser[1] > 0 else []) + ([faller[0]] if faller and faller[1] < 0 else [])))
    series = [{"name": nm(D, t), "color": "#" + (T[t].get("c") or "888888"), "pts": [[d, v] for d, v in T[t].get("hist", [])]} for t in show]
    if all(len(s["pts"]) >= 2 for s in series):
        blocks.append({"chart": {"type": "line", "title": f"BFS Power through the {D['slabel']} season", "y": f"{u} vs average", "series": series,
                                 "note": "Each point is the team's BFS Power on that date, using only the games played by then."}})
    rows = []
    for t in top:
        m = T[t]; ch = (m["rk7"] - m["rk"]) if m.get("rk7") else None
        rows.append([m["rk"], ("▲" + str(ch)) if ch and ch > 0 else ("▼" + str(-ch)) if ch and ch < 0 else "–", nm(D, t, False), m["rec"], f1(m["P"]),
                     f1(m.get("off")), f1(m.get("def"))])
    blocks.append({"table": {"cols": ["Rank", "Week", "Team", "Record", "Power", "Offense", "Defense"], "rows": rows, "teams": top}})
    for label, mv in (("Biggest riser", riser), ("Biggest drop", faller)):
        if not mv or mv[1] == 0: continue
        t = mv[0]; m = T[t]; G = team_games(D, t)
        last = [g for g in G if g["t"] >= D["asof"] - 7]
        if not last: continue
        w = sum(g["m"] > 0 for g in last); l = sum(g["m"] < 0 for g in last)
        mg = np.mean([g["m"] for g in last]); sos = np.mean([T.get(g["opp"], {}).get("P", 0.0) for g in last])
        exp = sum(g["p"] for g in last if g["p"] is not None)
        blocks.append({"p": f"**{label}: {nm(D, t, False)}** ({ordinal(m['rk7'])} → {ordinal(m['rk'])}). They went {w}-{l} in the last week, "
                            f"{by(mg, u)} against opponents averaging {f1(sos)} in BFS Power. Before those games BFS expected "
                            f"{exp:.1f} wins; they got {w}. " + ("Beating good teams moves a rating more than beating weak ones." if sos > 0 and mv[1] > 0 else
                            "Losing to weaker teams costs more than losing to strong ones." if sos < 0 and mv[1] < 0 else "")})
    ph = X.phase(sport, D)
    if ph < 0.15:
        blocks.insert(1, {"p": pick(sid + "e", "A word on timing: it is early. With only a handful of games played, BFS still leans on last season (it carries part of each team's old rating over), and every result moves the numbers a lot.",
                                    "Early-season caution: a few games is a small sample, so BFS blends in last season and the ratings will move quickly as results come in.")})
    elif ph > 0.75:
        blocks.append({"p": pick(sid + "z", "This late in the season the ratings rest on a big sample, so moves now mean more than they did in the first weeks.", "With most of the season played, these numbers are about as settled as they get.")})
    acc = D.get("acc", {}).get("all", {})
    if acc.get("n"):
        blocks.append({"p": f"BFS has picked {acc['right']} of {acc['n']} {LEAGUE[sport]} games right this season ({acc['pct']}%), each pick made "
                            f"before the game from earlier results only."})
    return story(sid, sport, "power", title, f"Who is really the best in {'the ' + D['label'] if sport not in ('ncaam', 'ncaaf') else LEAGUE[sport]} right now, by the numbers.",
                 blocks, team=t1, teams=top[:5])


def streak_story(sport, D, BX, t, hot):
    T = D["teams"]; m = T[t]; G = [g for g in team_games(D, t) if not (sport == "nfl" and g["post"] and False)]
    if not G: return None
    k = 0
    while k < len(G) and ((G[-1 - k]["m"] > 0) if hot else (G[-1 - k]["m"] < 0)): k += 1
    if k < (STREAK if hot else SLUMP)[sport]: return None
    run = G[-k:]; before = G[:-k]; u = UNIT[sport]
    mg = np.mean([g["m"] for g in run]); mg0 = np.mean([g["m"] for g in before]) if before else None
    opp = np.mean([T.get(g["opp"], {}).get("P", 0.0) for g in run])
    ps = [g["p"] for g in run if g["p"] is not None]
    exp = sum(ps) if hot else sum(1 - p for p in ps)
    chance = float(np.prod(ps if hot else [1 - p for p in ps])) if ps else None
    close = sum(abs(g["m"]) <= CLOSE[sport] for g in run)
    home = sum(g["home"] for g in run)
    word = "win" if hot else "losing"
    sid0 = f"{sport}-{'streak' if hot else 'skid'}-{t}-{day(run[0]['t']).strftime('%Y%m%d')}"
    title = (pick(sid0 + "t", f"Is {poss(nm(D, t, False))} {k}-game win streak real?", f"{k} straight for {the(sport)}{nm(D, t, False)}: real, or a mirage?", f"{nm(D, t, False)} have won {k} in a row. Should you buy it?")
             if hot else pick(sid0 + "t", f"What is behind {poss(nm(D, t, False))} {k}-game skid?", f"{nm(D, t, False)} have lost {k} straight. How worried should they be?", f"{k} losses in a row for {the(sport)}{nm(D, t, False)}: bad luck or a bad team?"))
    blocks = [{"p": f"{the(sport).capitalize()}**{nm(D, t, False)}** ({m['rec']}) {'have' if sport not in ('ncaam', 'ncaaf') else 'has'} {'won' if hot else 'lost'} {k} straight. During the run they "
                    f"{'outscored' if mg > 0 else 'were outscored by'} opponents by **{abs(mg):.1f} {u} a game**"
                    + (f" (before it: {mg0:+.1f})" if mg0 is not None else "") + f", {home} of the {k} games {'was' if home == 1 else 'were'} at home, and the opponents averaged "
                    f"**{f1(opp)}** in BFS Power" + (" (better than average)." if opp > 0 else " (worse than average).")}]
    if ps:
        blocks.append({"p": f"Before each game BFS gave its own win chance. Added up, it expected **{exp:.1f} {'wins' if hot else 'losses'}** in these {k} games. "
                            f"The chance of {'winning' if hot else 'losing'} all {k}, from those numbers, was **{pct(chance, 1 if chance >= .01 else 2)}**. "
                            + (f"{close} of the {k} {'was' if close == 1 else 'were'} decided by {CLOSE[sport]} {u if CLOSE[sport] > 1 else u[:-1]} or fewer: close games swing on bounces, "
                               f"so a run full of them says less about a team than a run of blowouts." if close else
                               f"Not one was close ({CLOSE[sport]} {u if CLOSE[sport] > 1 else u[:-1]} or fewer), which points to a real {'edge' if hot else 'problem'}.")})
    # chart: every game's margin this season, the streak highlighted
    blocks.append({"chart": {"type": "bars", "title": f"{nm(D, t)}: margin in every game this season", "y": f"{u} (won by +, lost by −)",
                             "bars": [{"x": day(g["t"]).strftime("%b %-d"), "v": g["m"], "hi": i >= len(G) - k, "tip": f"{'vs' if g['home'] else 'at'} {nm(D, g['opp'])} {int(g['ms'])}-{int(g['ts'])}"} for i, g in enumerate(G)],
                             "note": f"Highlighted: the {k}-game {'streak' if hot else 'skid'}."}})
    verdict = None
    if BX is not None and sport in ("nba", "ncaam", "wnba"):
        mine = BX[BX.team == str(t)]
        ids_run = {str(g["id"]) for g in run}; ids_bef = {str(g["id"]) for g in before}
        a, b_ = mine[mine.gid.isin(ids_run)], mine[mine.gid.isin(ids_bef)]
        if len(a) >= max(3, k - 2) and len(b_) >= 3:
            fa, fb = four(a), four(b_); lg = four(BX)
            rows = [[k_, pct(fb[k_]), pct(fa[k_]), pct(lg[k_])] for k_ in ("eFG%", "TOV%", "ORB%", "FT/FGA", "Opp eFG%", "Opp 3P%")]
            blocks.append({"chart": {"type": "dumbbell", "title": "Dean Oliver's four factors: before vs during the run", "unit": "%",
                                     "rows": [{"k": r_[0], "a": round(100 * fb[r_[0]], 1), "b": round(100 * fa[r_[0]], 1), "lg": round(100 * lg[r_[0]], 1),
                                               "good": "low" if r_[0] in ("TOV%", "Opp eFG%", "Opp 3P%") else "high"} for r_ in rows],
                                     "legend": ["Before", "During", "League"],
                                     "note": f"Box scores through {len(a)} of the {k} games. eFG% counts a three as 1.5 makes; TOV% is turnovers per possession; ORB% is the share of their own misses they rebound; FT/FGA is free throws made per shot."}})
            dshoot = fa["eFG%"] - fb["eFG%"]; ddef = fa["Opp eFG%"] - fb["Opp eFG%"]
            parts = []
            if abs(dshoot) >= .02: parts.append(f"their own shooting {'jumped' if dshoot > 0 else 'fell'} from {pct(fb['eFG%'])} to {pct(fa['eFG%'])} eFG%")
            if abs(ddef) >= .02: parts.append(f"opponents' eFG% {'dropped' if ddef < 0 else 'rose'} from {pct(fb['Opp eFG%'])} to {pct(fa['Opp eFG%'])}")
            if abs(fa["TOV%"] - fb["TOV%"]) >= .015: parts.append(f"turnovers {'fell' if fa['TOV%'] < fb['TOV%'] else 'rose'} to {pct(fa['TOV%'])} of possessions")
            # how many points a game the opponents' three-point luck was worth: (league 3P% - their 3P%) x their attempts x 3
            o3pa = float(a.o_tpa.sum()) / len(a)
            lp = (lg["Opp 3P%"] - fa["Opp 3P%"]) * o3pa * 3 * (1 if hot else -1)     # + = it helped this run
            share = lp / max(abs(mg), 1e-9)
            txt = ("What changed: " + "; ".join(parts) + ". ") if parts else "Their four factors barely moved, so the record changed more than the play did. "
            txt += (f"Opponents shot {pct(fa['Opp 3P%'])} from three during the run (league average {pct(lg['Opp 3P%'])}) on {o3pa:.0f} attempts a game. "
                    f"Opponents' three-point shooting jumps around from game to game and drifts back toward average, and here it was worth about "
                    f"**{abs(lp):.1f} points a game** {'in their favor' if (lp > 0) == hot else 'against them'}"
                    + (f", {'most' if share >= .6 else 'a real part' if share >= .25 else 'only a small part'} of their {abs(mg):.1f}-point {'margin' if hot else 'deficit'}." if lp > 0 else "."))
            blocks.append({"p": txt})
            verdict = "luck" if share >= .6 else "mixed" if share >= .25 else "real" if (mg if hot else -mg) >= 5 else "mixed"
    elif BX is not None and sport == "nhl":
        mine = BX[BX.team == str(t)]
        ids_run = {g["id"] for g in run}; ids_bef = {g["id"] for g in before}
        # NHL ids differ between files: match by opponent and date
        def pick_g(gs):
            keys = {(g["opp"], day(g["t"]).strftime("%Y-%m-%d")) for g in gs}
            return mine[[(o, str(d)[:10]) in keys for o, d in zip(mine.o_team, mine.date)]]
        a, b_ = pick_g(run), pick_g(before)
        if len(a) >= max(3, k - 2) and len(b_) >= 3:
            fa, fb = pdo(a), pdo(b_); lg = pdo(BX)
            blocks.append({"chart": {"type": "dumbbell", "title": "Shooting, goaltending and shots: before vs during", "unit": "",
                                     "rows": [{"k": "Shooting %", "a": round(100 * fb["SH%"], 1), "b": round(100 * fa["SH%"], 1), "lg": round(100 * lg["SH%"], 1), "good": "high"},
                                              {"k": "Save %", "a": round(100 * fb["SV%"], 1), "b": round(100 * fa["SV%"], 1), "lg": round(100 * lg["SV%"], 1), "good": "high"},
                                              {"k": "PDO", "a": round(fb["PDO"], 1), "b": round(fa["PDO"], 1), "lg": 100.0, "good": "high"},
                                              {"k": "Shot share %", "a": round(100 * fb["Shot share"], 1), "b": round(100 * fa["Shot share"], 1), "lg": 50.0, "good": "high"}],
                                     "legend": ["Before", "During", "League"],
                                     "note": f"All situations, from box scores for {len(a)} of the {k} games. PDO = shooting % + save %; over a full season nearly every team ends close to 100."}})
            bounce = fa["PDO"] >= 103 if hot else fa["PDO"] <= 97          # shooting % + save % far from 100: mostly luck
            process = fa["Shot share"] >= .5 if hot else fa["Shot share"] < .5   # out-shooting (or being out-shot): mostly real
            txt = (f"During the run they shot {pct(fa['SH%'])} and their goalies stopped {pct(fa['SV%'])}: a PDO of **{fa['PDO']:.1f}**. "
                   f"They took **{pct(fa['Shot share'])}** of the shots (before the run: {pct(fb['Shot share'])}). ")
            if bounce and not process: txt += (f"A PDO that far from 100 rarely lasts, and the shot share says they were not really {'controlling' if hot else 'losing'} games, "
                                               f"so expect this to {'cool off' if hot else 'turn around'}.")
            elif bounce and process: txt += (f"Both things are true: the PDO is far from 100 and will drift back, but they also {'out-shot' if hot else 'were out-shot by'} "
                                             f"their opponents, which is the part that tends to last.")
            elif process: txt += ("Out-shooting opponents is the sustainable part of winning, and the PDO is not extreme, so this run has a solid base." if hot else
                                  "Getting out-shot is the part that has to change; the bounces are not the main cause.")
            else: txt += ("The shots were not in their favor, so the results came from finishing and goaltending, which are harder to keep up." if hot else
                          "They held their own on shots, so the results should improve as the bounces even out.")
            blocks.append({"p": txt})
            verdict = "luck" if bounce and not process else "real" if process and not bounce else "mixed"
    if verdict is None and ps:
        verdict = "real" if ((mg if hot else -mg) >= (8 if sport in ("nba", "ncaam", "wnba") else 1.5 if sport == "nhl" else 2 if sport == "mlb" else 10)) and close <= k // 2 else "mixed"
    sched = ("against an above-average schedule" if opp > 0.5 else "against a below-average schedule, so the matchups helped" if opp < -0.5 else "against a roughly average schedule") if hot else \
            ("against an above-average schedule, which explains part of it" if opp > 0.5 else "against a below-average schedule, which makes it worse" if opp < -0.5 else "against a roughly average schedule")
    rk_txt = f"BFS Power has them {ordinal(m['rk'])} ({f1(m['P'])}), and their win chances from here use that number, not the {'streak' if hot else 'skid'}."
    head = {"real": "mostly real" if hot else "a real problem", "luck": "a lot of luck" if hot else "a lot of bad luck", "mixed": "part real, part bounces"}[verdict or "mixed"]
    v_txt = f"**Verdict: {head}.** They were {by(mg, u)} {sched}. {rk_txt}"
    blocks.append({"p": v_txt})
    sid = f"{sport}-{'streak' if hot else 'skid'}-{t}-{day(run[0]['t']).strftime('%Y%m%d')}"
    return story(sid, sport, "streak" if hot else "skid", title,
                 f"{k} straight {'wins' if hot else 'losses'}: what the margins, the schedule and the box scores say.", blocks, team=t)


def luck_story(sport, D):
    T = D["teams"]; ts = [t for t in D["order"] if T[t].get("gp", 0) >= {"nfl": 4, "ncaaf": 5, "ncaam": 6}.get(sport, 10)]
    if len(ts) < 8: return None
    x = np.array([T[t]["mov"] for t in ts]); y = np.array([(T[t]["w"] + T[t].get("t", 0) / 2) / T[t]["gp"] for t in ts])
    r = float(np.corrcoef(x, y)[0, 1]); b1, b0 = np.polyfit(x, y, 1)
    resid = {t: (T[t]["w"] + T[t].get("t", 0) / 2) - (b0 + b1 * T[t]["mov"]) * T[t]["gp"] for t in ts}
    lucky = sorted(ts, key=lambda t: -resid[t])[:3]; unlucky = sorted(ts, key=lambda t: resid[t])[:3]
    u = UNIT[sport]
    wk = datetime.datetime.now(ET).isocalendar()[1]
    pts = [{"x": round(float(T[t]["mov"]), 2), "y": round(float(y_), 3), "label": T[t].get("ab") or nm(D, t), "hi": t in lucky + unlucky, "id": t} for t, y_ in zip(ts, y)]
    blocks = [{"p": f"A team's scoring margin is the best simple sign of how good it is; its win-loss record adds luck from close games. Across "
                    f"{len(ts)} {LEAGUE[sport]} teams this season, margin per game and winning percentage have a correlation of **r = {r:.2f}** "
                    f"(1.00 would be a perfect straight line), so margin explains **{100 * r * r:.0f}%** of the differences in records. "
                    f"Each extra {u[:-1] if u.endswith('s') else u} of margin per game is worth about **{100 * b1:.1f} percentage points** of winning percentage."},
              {"chart": {"type": "scatter", "title": f"Margin per game vs winning percentage, {D['slabel']}", "x": f"{u} per game", "y": "win %", "ypct": True,
                         "pts": pts, "fit": [round(float(b0), 4), round(float(b1), 4)], "r": round(r, 3),
                         "note": "Above the line: more wins than the margin explains (good luck, or clutch). Below: fewer."}}]
    def line(t):
        m = T[t]; return f"**{nm(D, t, False)}** ({m['rec']}, {f1(m['mov'])} a game): {resid[t]:+.1f} wins vs their margin"
    blocks.append({"p": "Luckiest so far: " + "; ".join(line(t) for t in lucky) + "."})
    blocks.append({"p": "Unluckiest so far: " + "; ".join(line(t) for t in unlucky) + ". Luck in close games does not carry forward much, "
                        "which is why BFS Power is built on margins (with blowouts capped), not wins."})
    return story(f"{sport}-luck-{D['season']}-w{wk}", sport, "luck", f"{LEAGUE[sport].capitalize() if sport in ('ncaam', 'ncaaf') else D['label']} luck report: who has won more than they should?",
                 "Scoring margin vs record for every team, and what the gap means.", blocks, teams=lucky + unlucky)


def upset_story(sport, D):
    T = D["teams"]; recent = [g for g in D["games"] if g[1] >= D["asof"] - 3 and g[6] is not None and g[4] is not None and g[4] != g[5]]
    if not recent: return None
    def winp(g): return g[6] if g[4] > g[5] else 1 - g[6]
    g = min(recent, key=winp)
    pw = winp(g)
    if pw > .3: return None
    gid, tt, h, a, hs, as_, p, post, neu = g
    w, l = (h, a) if hs > as_ else (a, h); sw, sl = max(hs, as_), min(hs, as_)
    th = the(sport)
    blocks = [{"p": f"Before {START[sport]}, BFS gave {th}**{nm(D, w, False)}** a **{pct(pw, 0)}** chance against {th}"
                    f"**{nm(D, l, False)}**. They won {int(sw)}-{int(sl)}. In BFS Power, {th}{nm(D, l)} rank {ordinal(T[l]['rk']) if l in T else 'outside the ranked teams'}"
                    + (f" and {th}{nm(D, w)} {ordinal(T[w]['rk'])}" if w in T else "") + "."},
              {"chart": {"type": "odds", "title": "BFS win chances before the game", "rows": [{"k": nm(D, w), "v": round(pw, 3), "c": "#" + (T.get(w, {}).get("c") or "888888")},
                                                                                             {"k": nm(D, l), "v": round(1 - pw, 3), "c": "#" + (T.get(l, {}).get("c") or "888888")}]}},
              {"p": f"A {pct(pw, 0)} underdog should win about {round(100 * pw)} times in 100 tries, so upsets like this are expected now and then; "
                    f"what matters is whether they happen as often as the odds say. This season, games BFS gave 30% or less to the eventual winner: "
                    + _calib(D) + "."}]
    sid_u = f"{sport}-upset-{gid}"
    return story(sid_u, sport, "upset", pick(sid_u + "t", f"Upset alert: {nm(D, w, False)} beat {nm(D, l, False)} as a {pct(pw, 0)} underdog",
                                              f"Stunner: {nm(D, w, False)} take down {nm(D, l, False)} at {pct(pw, 0)} odds", f"{nm(D, w, False)} shock {nm(D, l, False)}: a {pct(pw, 0)} long shot comes in"),
                 f"{int(sw)}-{int(sl)}, and how often BFS's long shots really come in.", blocks, teams=[w, l])


def _calib(D):
    ps = [(g[6], g[4] > g[5]) for g in D["games"] if g[6] is not None and g[4] is not None and g[4] != g[5]]
    dogs = [(1 - p if p > .5 else p, (hw if p <= .5 else not hw)) for p, hw in ps if min(p, 1 - p) <= .3]
    if not dogs: return "none yet"
    exp = sum(p for p, _ in dogs); got = sum(1 for _, w in dogs if w)
    return f"BFS expected the underdog to win {exp:.0f} of {len(dogs)} and they won {got}"


def preview_story(sport, D):
    T = D["teams"]; nx = [g for g in D["next"] if g.get("p") is not None and g["h"] in T and g["a"] in T and g.get("state", "pre") == "pre"
                          and g["t"] <= D["asof"] + (7 if sport in ("nfl", "ncaaf") else 1.2)]
    if not nx: return None
    def quality(g): return (T[g["h"]]["P"] + T[g["a"]]["P"]) - 3 * abs(g["p"] - .5) * 10
    g = max(nx, key=quality); h, a = g["h"], g["a"]; u = UNIT[sport]
    when = (pd.Timestamp(g["date"]).tz_convert(ET) if g.get("date") else day(g["t"]).round("min")).strftime("%A, %B %-d, %-I:%M %p ET")
    th = the(sport)
    fav, dog = (h, a) if g["p"] >= .5 else (a, h); pf = max(g["p"], 1 - g["p"])
    rows = []
    for k, lab in (("P", "BFS Power"), ("off", "Offense"), ("def", "Defense"), ("sos", "Schedule faced")):
        if T[h].get(k) is not None and T[a].get(k) is not None: rows.append({"k": lab, "a": T[a][k], "b": T[h][k]})
    blocks = [{"p": f"**{nm(D, a, False)}** ({T[a]['rec']}, {ordinal(T[a]['rk'])} in BFS Power) {'vs' if g.get('neu') else 'at'} **{nm(D, h, False)}** "
                    f"({T[h]['rec']}, {ordinal(T[h]['rk'])}), {when}" + (f", {g['tv']}" if g.get("tv") else "") + ". "
                    f"BFS makes {th}**{nm(D, fav)}** a **{pct(pf, 0)}** favorite" + (" (home edge included)" if not g.get("neu") else " (neutral site)") + "."},
              {"chart": {"type": "versus", "title": "How they compare (BFS numbers, in " + u + " vs an average team)", "rows": rows,
                         "left": nm(D, a), "right": nm(D, h), "lc": "#" + (T[a].get("c") or "888888"), "rc": "#" + (T[h].get("c") or "888888")}},
              {"p": f"Form: {th}{nm(D, a)} {'are' if th else 'is'} {T[a].get('l10', '-')} in their last ten ({T[a].get('strk', '')}), {th}{nm(D, h)} {T[h].get('l10', '-')} ({T[h].get('strk', '')})."
                    + (f" The betting line on ESPN: {g['line']}." if g.get("line") else "")}]
    sid_p = f"{sport}-preview-{g['id']}"
    return story(sid_p, sport, "preview", pick(sid_p + "t", f"Game to watch: {nm(D, a)} {'vs' if g.get('neu') else 'at'} {nm(D, h)}", f"Circle this one: {nm(D, a)} {'vs' if g.get('neu') else 'at'} {nm(D, h)}",
                                                f"The matchup of the day: {nm(D, a)} {'vs' if g.get('neu') else 'at'} {nm(D, h)}"),
                 f"BFS: {nm(D, fav)} {pct(pf, 0)}. The matchup in numbers.", blocks, teams=[a, h], game=g["id"])


def poll_story(sport, D):
    polls = D.get("polls") or {}
    ap = polls.get("AP Top 25") or next(iter(polls.values()), None)
    if not ap: return None
    T = D["teams"]; rk = {t: T[t]["rk"] for t in T}
    pts = [{"x": int(r), "y": int(rk[t]), "label": T[t].get("ab") or nm(D, t), "id": t, "hi": abs(rk[t] - r) >= 8} for t, r in ap.items() if t in rk and r]
    if len(pts) < 15: return None
    over = sorted(pts, key=lambda p: p["x"] - p["y"])[:3]; under = sorted(pts, key=lambda p: p["y"] - p["x"])[:3]
    rho = float(pd.Series([p["x"] for p in pts]).corr(pd.Series([p["y"] for p in pts]), method="spearman"))
    blocks = [{"p": f"The AP poll is a vote of sportswriters; BFS Power is a formula that only looks at results and opponents. They agree more than they "
                    f"disagree (rank correlation **{rho:.2f}**), but the gaps are where the interesting teams are." if rho >= .7 else
                    f"The AP poll is a vote of sportswriters; BFS Power is a formula that only looks at results and opponents. Right now they agree only "
                    f"partly (rank correlation **{rho:.2f}**, where 1 would be the same order), so the gaps say a lot about who is over- or underrated."},
              {"chart": {"type": "scatter", "title": "AP rank vs BFS rank", "x": "AP poll rank", "y": "BFS Power rank", "pts": pts, "diag": True, "inv": True,
                         "note": "On the diagonal: BFS and the voters agree. Far above or below it: they disagree."}},
              {"p": "Voters like them more than BFS does: " + "; ".join(f"**{nm(D, p['id'], False)}** (AP {p['x']}, BFS {p['y']}: {T[p['id']]['rec']}, schedule faced {f1(T[p['id']].get('sos'))})" for p in over) + "."},
              {"p": "BFS likes them more than the voters do: " + "; ".join(f"**{nm(D, p['id'], False)}** (AP {p['x']}, BFS {p['y']}: margin {f1(T[p['id']].get('mov'))} a game)" for p in under) + "."}]
    wk = datetime.datetime.now(ET).isocalendar()[1]
    return story(f"{sport}-poll-{D['season']}-w{wk}", sport, "poll", f"BFS vs the AP poll: where the formula and the voters disagree",
                 "The ranked teams the numbers like more, and less, than the poll.", blocks, teams=[p["id"] for p in over + under])


# ------------------------------------------------------------------------------------------------ player form
def player_stories(sport, F):
    if not F or F.get("mode") != "in": return []
    out = []
    ps = [p for p in F["players"] if (p.get("own") or 0) >= 40 and p.get("fp_s") and p.get("fp_l15") is not None and (p.get("gp") or 0) >= 8]
    if len(ps) < 10: return []
    sd = np.std([p["fp_l15"] - p["fp_s"] for p in ps]) or 1.0
    hot = max(ps, key=lambda p: (p["fp_l15"] - p["fp_s"]) / max(p["fp_s"], 5) ** .5)
    cold = min(ps, key=lambda p: (p["fp_l15"] - p["fp_s"]) / max(p["fp_s"], 5) ** .5)
    head = HEAD[sport]
    for p, isHot in ((hot, True), (cold, False)):
        d = p["fp_l15"] - p["fp_s"]
        if (d > 0) != isHot: continue
        z = d / sd
        k, r = F["model"].get("k"), F["model"].get("r")
        blocks = [{"p": f"**{p['n']}** ({p.get('tm') or ''} {p['pos']}) is averaging **{p['fp_l15']:.1f}** fantasy points a game over the last 15 days "
                        f"(ESPN's default points scoring), against **{p['fp_s']:.1f}** for the season: {d:+.1f}, about {abs(z):.1f} times the usual two-week swing "
                        f"(one standard deviation) among rostered players."},
                  {"chart": {"type": "odds2", "title": "Fantasy points per game", "rows": [{"k": "Season", "v": p["fp_s"]}, {"k": "Last 15 days", "v": p["fp_l15"]},
                                                                                         {"k": "ESPN projection", "v": p.get("fp_e")}, {"k": "BFS projection", "v": p["fp"]}],
                             "note": "BFS projection = rest of season, per game."}},
                  {"p": f"Should you trust it? Short hot and cold spells mostly fade: in BFS's tests on past seasons, the last 15 days deserved only about "
                        f"{round(100 * r)}% of the weight, and the season so far was blended with ESPN's projection as if that projection were worth "
                        f"{k:.0f} more games. That gives **{p['fp']:.1f}** a game from here" + (f", or about **{p['ros']:.0f}** points over his team's {p['left']} remaining games "
                        f"(adjusted for how often he has played)" if p.get("ros") else "") + "."
                        + (f" Status: {p['inj'].replace('_', ' ').lower()}." if p.get("inj") else "")}]
        pool = [q for q in F["players"] if (q.get("own") or 0) >= 40 and q.get("grp") == p.get("grp")]
        zs = {k: v for k, v in (p.get("z") or {}).items() if v is not None}
        if zs and len(pool) >= 30:
            rows = [{"k": k, "v": 100.0 * sum(1 for q in pool if (q.get("z") or {}).get(k) is not None and q["z"][k] < v) / max(1, sum(1 for q in pool if (q.get("z") or {}).get(k) is not None))} for k, v in zs.items()]
            blocks.append({"chart": {"type": "pctl", "title": f"{p['n']}: category profile (percentile among rostered players)", "rows": rows,
                                     "note": "100 = best among players rostered in at least 40% of ESPN leagues; 50 = the middle. Rest-of-season projections."}})
            CN = {"PTS": "scoring", "REB": "rebounds", "AST": "assists", "STL": "steals", "BLK": "blocks", "3PM": "threes", "FG%": "field-goal percentage", "FT%": "free-throw percentage",
                  "TO": "avoiding turnovers", "G": "goals", "A": "assists", "+/-": "plus-minus", "PIM": "penalty minutes", "PPP": "power-play points", "SOG": "shots on goal",
                  "ATOI": "ice time", "W": "wins", "GAA": "goals-against average", "SV%": "save percentage", "R": "runs", "HR": "home runs", "RBI": "RBIs", "SB": "steals",
                  "AVG": "batting average", "SV": "saves", "K": "strikeouts", "ERA": "ERA", "WHIP": "WHIP"}
            good = [r for r in rows if r["k"] != "TO"] or rows
            hi_ = max(good, key=lambda r: r["v"]); lo_ = min(rows, key=lambda r: r["v"])
            blocks.append({"p": f"In category leagues his calling card is **{CN.get(hi_['k'], hi_['k'])}** ({ordinal(round(hi_['v']))} percentile); the weak spot is {CN.get(lo_['k'], lo_['k'])} ({ordinal(round(lo_['v']))})."})
        sid = f"{sport}-form-{'hot' if isHot else 'cold'}-{p['id']}-{NOW.strftime('%Y%W')}"
        out.append(story(sid, sport, "player", pick(sid + "t", f"{'Heating up' if isHot else 'Cooling off'}: {p['n']}", f"{p['n']} is {'on fire' if isHot else 'in a slump'}. Should fantasy managers {'buy' if isHot else 'worry'}?",
                                                     f"{'Hot' if isHot else 'Cold'} streak check: {p['n']}") , f"{d:+.1f} fantasy points a game over two weeks. Is it real?",
                         blocks, player={"id": p["id"], "n": p["n"], "hs": f"https://a.espncdn.com/i/headshots/{head}/players/full/{p['id']}.png"}))
    return out


# ------------------------------------------------------------------------------------------------ MMA and boxing
def mma_stories(M):
    out = []; Fi = M["fighters"]
    for e in M.get("upcoming", [])[:1]:
        bs = [b for b in e["bouts"] if b.get("p") is not None][:12]
        if not bs: continue
        main = bs[0]; A, B = Fi.get(main["a"], {}), Fi.get(main["b"], {})
        fav = max(bs, key=lambda b: abs(b["p"] - .5))
        tight = min(bs, key=lambda b: abs(b["p"] - .5))
        nmf = lambda i: Fi.get(i, {}).get("n", "?")
        rows = [{"k": f"{nmf(b['a'])} vs {nmf(b['b'])}", "v": b["p"], "wc": b.get("wc")} for b in bs]
        blocks = [{"p": f"**{e['name']}**{', ' + e['venue'] if e.get('venue') else ''}. The main event: **{A.get('n')}** ({A.get('rec') or 'record n/a'}, BFS rating "
                        f"{A.get('elo', 1500):.0f}) vs **{B.get('n')}** ({B.get('rec') or 'record n/a'}, {B.get('elo', 1500):.0f}). BFS gives {A.get('n')} a **{pct(main['p'], 0)}** chance."},
                  {"chart": {"type": "fight", "title": "BFS win chance for the first-named fighter, every bout", "rows": rows}},
                  {"p": f"Biggest favorite on the card: {nmf(fav['a']) if fav['p'] >= .5 else nmf(fav['b'])} at {pct(max(fav['p'], 1 - fav['p']), 0)}. "
                        f"Closest call: {nmf(tight['a'])} vs {nmf(tight['b'])}, {pct(tight['p'], 0)}-{pct(1 - tight['p'], 0)}. "
                        f"The ratings are built only from UFC results, so a fighter new to the UFC starts at an average 1500 and moves quickly with each bout."}]
        out.append(story(f"mma-preview-{e['id']}", "mma", "preview", f"{e['name']}: BFS picks for every fight", "Win chances from BFS's UFC ratings.", blocks, event=e["id"]))
    for e in M.get("recent", [])[:1]:
        bs = [b for b in e["bouts"] if b.get("p") is not None and b.get("res") in (0.0, 1.0)]
        if len(bs) < 4: continue
        right = sum((b["p"] > .5) == (b["res"] == 1.0) for b in bs)
        ups = sorted(bs, key=lambda b: b["p"] if b["res"] == 1.0 else 1 - b["p"])[:3]
        nmf = lambda i: Fi.get(i, {}).get("n", "?")
        def W(b): return (nmf(b["a"]), nmf(b["b"]), b["p"]) if b["res"] == 1.0 else (nmf(b["b"]), nmf(b["a"]), 1 - b["p"])
        txt = "; ".join(f"**{w}** beat {l} as a {pct(p, 0)} pick" + (" (finish)" if b["m"] == "FIN" else " (decision)") for b in ups for (w, l, p) in [W(b)] if p < .5)
        blocks = [{"p": f"BFS picked **{right} of {len(bs)}** bouts right at {e['name']}, each pick made before the event from earlier UFC results only."
                        + (f" The upsets: {txt}." if txt else " No underdog won.")},
                  {"chart": {"type": "fight", "title": "Pre-fight BFS chance for the winner", "rows": [{"k": f"{W(b)[0]} def. {W(b)[1]}", "v": W(b)[2]} for b in bs]}}]
        out.append(story(f"mma-recap-{e['id']}", "mma", "recap", f"{e['name']} recap: how the BFS picks did", f"{right} of {len(bs)} right.", blocks, event=e["id"]))
    return out


def boxing_stories(B):
    if not B or not B.get("men"): return []
    out = []
    und = [d for d in B["men"] + B.get("women", []) if d["status"] == "undisputed"]
    uni = [d for d in B["men"] + B.get("women", []) if d["status"] == "unified"]
    if und or uni:
        blocks = [{"p": f"There are four major sanctioning bodies (WBA, WBC, IBF, WBO). A fighter who holds all four belts in a division is **undisputed**; two or "
                        f"three make him or her **unified**. Right now: {len(und)} undisputed and {len(uni)} unified divisions, men's and women's."},
                  {"table": {"cols": ["Division", "Champion", "Belts"], "rows": [[d["div"] + (" (W)" if d in B.get("women", []) else ""), d["top"], ", ".join(d["belts"])] for d in und + uni]}},
                  {"p": "Source: Wikipedia's lists of current world champions (CC BY-SA 4.0), refreshed every few hours."}]
        out.append(story(f"boxing-belts-{NOW.strftime('%Y%m')}", "boxing", "belts", "Boxing's belt tracker: who is undisputed right now", "Every division where one fighter holds two or more of the four major belts.", blocks))
    return out


# ------------------------------------------------------------------------------------------------ run
# how often each kind may run (days): event stories (upsets, streaks, previews, recaps) publish when the event happens;
# analysis kinds wait their turn so the feed stays varied, and come sooner when a sport has had a quiet week
COOL = {"sim": 6, "calib": 20, "quad": 13, "home": 27, "sched": 13, "conf": 13, "corr": 27, "luck": 13, "poll": 6, "market": 5}
PER_RUN = 2                    # new analysis pieces per sport per run, at most


def build():
    old = []
    try: old = json.load(open(os.path.join(OUT, "stories.json"))).get("stories", [])
    except Exception: pass
    X.story = story
    first_of = {s["id"]: s.get("first", s["at"]) for s in old}
    def last(sport, kind, team=None):
        ts = [s.get("first", s["at"]) for s in old if s["sport"] == sport and s["kind"] == kind and (team is None or s.get("team") == team)]
        return max(ts) if ts else None
    def age_days(iso): return (NOW - datetime.datetime.fromisoformat(iso)).total_seconds() / 86400 if iso else 1e9
    def recent_count(sport, days=7): return sum(1 for s in old if s["sport"] == sport and age_days(s.get("first", s["at"])) <= days)
    new = []
    vegas = None
    try: vegas = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "params.json")))["nfl"]["market"].get("vegas")
    except Exception: pass
    for sport in ("nba", "nhl", "mlb", "ncaam", "ncaaf", "nfl", "wnba"):
        try: D = json.load(open(os.path.join(OUT, f"{sport}.json")))
        except Exception: continue
        if D.get("state") != "in": continue
        BX = box(sport, D["season"]) if sport in ("nba", "ncaam", "nhl", "wnba") else None
        quiet = recent_count(sport) < 4                  # a quiet week: analysis comes around sooner
        # event stories: written whenever the event is there (an existing id is just updated)
        gens = [lambda: power_story(sport, D), lambda: upset_story(sport, D), lambda: preview_story(sport, D)]
        for gfn in gens:
            try:
                s = gfn()
                if s: new.append(s)
            except Exception as e:
                import traceback; traceback.print_exc(); S.STATS["fail"].append(f"story {sport}: {e}")
        cands = sorted(D["order"], key=lambda t: D["teams"][t]["rk"])[: (60 if sport in ("ncaam", "ncaaf") else 40)]
        for hot in (True, False):
            n = 0
            for t in cands:
                try: s = streak_story(sport, D, BX, t, hot)
                except Exception as e:
                    import traceback; traceback.print_exc(); s = None
                if s: new.append(s); n += 1
                if n >= 2: break
        try:
            F = json.load(open(os.path.join(OUT, f"{sport}_fantasy.json"))) if sport in ("nba", "nhl", "mlb") else None
            new += player_stories(sport, F)
        except Exception as e:
            S.STATS["fail"].append(f"player stories {sport}: {e}")
        # analysis: each kind when it is due (or to keep this week's piece current), the most newsworthy first
        recent_turn = {s.get("team") for s in old if s["sport"] == sport and s["kind"] == "turn" and age_days(s.get("first", s["at"])) < 21}
        ana = [("luck", lambda: luck_story(sport, D)), ("sim", lambda: X.sim_story(sport, D, story, NOW)), ("calib", lambda: X.calib_story(sport, D, story, NOW)),
               ("quad", lambda: X.quad_story(sport, D, story, NOW)), ("home", lambda: X.home_story(sport, D, story, NOW)),
               ("sched", lambda: X.sched_story(sport, D, story, NOW)), ("market", lambda: X.market_story(sport, D, story, NOW, vegas)),
               ("conf", lambda: X.conf_story(sport, D, story, NOW)), ("corr", lambda: X.corr_story(sport, D, story, NOW, BX, four, pdo)),
               ("turn", lambda: X.turn_story(sport, D, story, NOW, BX, four, pdo, recent_turn))]
        if sport in ("ncaam", "ncaaf"): ana.append(("poll", lambda: poll_story(sport, D)))
        fresh = []
        for kind, fn in ana:
            try: s = fn()
            except Exception as e:
                import traceback; traceback.print_exc(); S.STATS["fail"].append(f"story {sport} {kind}: {e}"); s = None
            if not s: continue
            if s["id"] in first_of: new.append(s); continue           # this week's piece already ran: keep its numbers current
            cd = COOL.get(kind, 0) * (0.5 if quiet else 1.0)
            if kind != "turn" and age_days(last(sport, kind)) < cd: continue
            fresh.append(s)
        took = []
        for _ in range(PER_RUN):
            if not fresh: break
            kinds_now = [x["kind"] for x in new if x["id"] not in first_of]
            b = max(fresh, key=lambda s: s.get("score", 0.3) - 0.15 * kinds_now.count(s["kind"]))
            fresh.remove(b); new.append(b)
    try:
        from .stories_soccer import soccer_stories
        def load_lg(lg):
            try: return json.load(open(os.path.join(OUT, f"{lg}.json")))
            except Exception: return None
        new += soccer_stories(load_lg, story, NOW, ET, last, age_days)
    except Exception as e: S.STATS["fail"].append(f"soccer stories: {e}")
    for f, fn in (("mma.json", mma_stories), ("boxing.json", boxing_stories)):
        try: new += fn(json.load(open(os.path.join(OUT, f))))
        except Exception as e: S.STATS["fail"].append(f"stories {f}: {e}")
    # the night's insane individual games (sports/stories_perf.py): every one that clears the bar, at most PERF_DAY new a day, rarest first
    try:
        from .stories_perf import perf_stories
        P = perf_stories(story, NOW)
        today = NOW.astimezone(ET).date().isoformat()
        done_today = sum(1 for s in old if s.get("kind") == "perf" and datetime.datetime.fromisoformat(s.get("first", s["at"])).astimezone(ET).date().isoformat() == today)
        room = max(0, PERF_DAY - done_today)
        for s in sorted(P, key=lambda s: -s.get("score", 0)):
            if s["id"] in first_of: new.append(s)
            elif room > 0: new.append(s); room -= 1
    except Exception as e:
        import traceback; traceback.print_exc(); S.STATS["fail"].append(f"perf stories: {e}")
    seen = set(); new = [s for s in new if not (s["id"] in seen or seen.add(s["id"]))]
    ids = {s["id"] for s in new}
    cut = (NOW - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    # a story keeps its first publish time; its numbers update while its subject is current
    for s in new: s["first"] = first_of.get(s["id"], s["at"]); s.pop("score", None)
    kept = [s for s in old if s["id"] not in ids and s.get("first", s["at"]) >= cut]
    allst = sorted(new + kept, key=lambda s: s["first"], reverse=True)[:400]
    # every story teaches: how to read each chart (worked through with its own numbers), the idea behind it, and the terms it uses
    from .explain import enrich
    DS = {}
    for s in allst:
        sp = s.get("sport")
        if sp not in DS:
            try: DS[sp] = json.load(open(os.path.join(OUT, f"{sp}.json")))
            except Exception: DS[sp] = None
        enrich(s, DS[sp])
    out = {"at": NOW.isoformat(timespec="minutes"), "stories": allst}
    os.makedirs(OUT, exist_ok=True)
    S.dump(out, os.path.join(OUT, "stories.json"))
    from collections import Counter
    print(f"stories: {len(new)} written or updated this run ({sum(1 for s in new if s['id'] not in first_of)} new), {len(allst)} kept;",
          dict(Counter((s['sport'], s['kind']) for s in new)), flush=True)
    return out


if __name__ == "__main__":
    build()
