"""Teaching notes for every BFS story.

A reader who has never seen a dumbbell chart, a standard error or a power rating should still come away understanding the
story. So after every chart this adds "How to read this chart", worked through with that chart's own numbers, and at the
end of every story "The idea behind it" (the concept the story rests on, taught from scratch, with this sport's numbers)
and a short glossary. Everything is generated from the story's own data and the sport's data file, so every number in a
note is the same number the chart draws.

enrich(story, D) is idempotent: blocks it added before (marked "x") are removed and written again.
"""
import math

SOC = {"epl", "laliga", "bund", "seriea", "ligue1", "mls", "ucl"}
UNIT = {"nba": "points", "wnba": "points", "ncaam": "points", "nfl": "points", "ncaaf": "points", "nhl": "goals", "mlb": "runs"}
EDGE = {"nba": "home-court", "wnba": "home-court", "ncaam": "home-court", "nhl": "home-ice", "nfl": "home-field", "ncaaf": "home-field", "mlb": "home-field"}


def unit(sp):
    return "goals" if sp in SOC else UNIT.get(sp, "points")


def one(sp):
    return {"points": "point", "goals": "goal", "runs": "run"}[unit(sp)]


def game(sp):
    return "match" if sp in SOC else "game"


def lg(sp, D):
    return (D or {}).get("label") or {"nba": "NBA", "wnba": "WNBA", "nhl": "NHL", "mlb": "MLB", "nfl": "NFL", "ncaaf": "college football", "ncaam": "college basketball"}.get(sp, "league")


def rh(x, n=1):
    """round half away from zero (0.15 -> 0.2), the way the stories round, so a note and its story never disagree by a tenth"""
    m = 10 ** n; v = math.floor(abs(x) * m + 0.5 + 1e-9) / m
    return -v if x < 0 else v


def sg(x, n=1):
    v = rh(x, n); return f"{v:+.{n}f}".replace("-", "−") if v != 0 else f"{0:.{n}f}"


def pc(x, n=0):
    return f"{rh(100 * x, n):.{n}f}%"


def plain(x, n=1):
    return f"{rh(x, n):.{n}f}".replace("-", "−")


def draws(D):
    """the share of this season's matches that ended level (soccer), from the league's own results"""
    G = [g for g in (D or {}).get("games") or [] if g[4] is not None and g[5] is not None]
    if len(G) < 30: return ""
    d = sum(g[4] == g[5] for g in G) / len(G)
    return f" This season {pc(d)} of {(D or {}).get('label') or 'league'} matches have been draws ({len(G)} played), so a favorite at 55% to win is a clear favorite."


def model_test(D):
    """BFS Power's record on past seasons it never saw, against simply picking the better record"""
    t = ((D or {}).get("model") or {}).get("test") or {}
    M = t.get("methods") or {}
    b = M.get("BFS Power (final)") or M.get("BFS Power (rating + Elo)") or M.get("BFS rating")
    r = M.get("Record")
    if not b or not t.get("seasons"): return None
    return {"bfs": b.get("picked"), "rec": (r or {}).get("picked"), "games": b.get("games"), "a": t["seasons"][0], "b": t["seasons"][1]}


# ------------------------------------------------------------------------------------------------ how to read a chart
def how_line(c, s, D):
    S = [x for x in c.get("series") or [] if x.get("pts")]
    if not S: return []
    u = unit(s["sport"]); first = S[0]; d0, v0 = first["pts"][0]; d1, v1 = first["pts"][-1]
    out = [f"Each line is one team, in its own color (the key names them). Left to right is the calendar; up and down is BFS Power, in {u} better (+) or worse (−) "
           f"than an average {lg(s['sport'], D)} team. The 0 line is exactly average: a team on it would be expected to play an average team to a tie on a neutral field.",
           f"Worked example: the {first['name']} line starts at {sg(v0)} and ends at {sg(v1)}. Today BFS expects them to {'lose to' if v1 < 0 else 'beat'} an average team by about "
           f"{plain(abs(v1))} {u} on a neutral field."
           + (f" The line has risen {plain(v1 - v0)} {u} since the first point: their results have been better than their rating expected, so the rating went up." if v1 - v0 > .05 * max(1, abs(v0)) + .1
              else f" The line has fallen {plain(v0 - v1)} {u} since the first point: their results have been worse than their rating expected." if v0 - v1 > .05 * max(1, abs(v0)) + .1
              else " The line is close to flat: their results have matched what BFS expected.")]
    if c.get("mark"):
        out.append(f"The marked date ({c['mark'].get('label', '')}) is where this story says the team changed. Compare the slope of the line before and after it.")
    if len(S) > 1:
        out.append("Where two lines cross, the teams swapped places in BFS Power on that date. The gap between two lines on the right edge is roughly how many "
                   f"{u} BFS would make one a favorite over the other on a neutral field.")
    return out


def how_bars(c, s, D):
    B = c.get("bars") or []
    if not B: return []
    if s["kind"] in ("race", "sim") or "%" in str(c.get("y") or ""):
        top = max(B, key=lambda b: b["v"])
        return ["Each bar is one team, and its height is the share of BFS's 10,000 simulated seasons in which that team finished first. Taller is likelier.",
                f"Worked example: {top['x']} at {plain(top['v'])}% finished first in about {round(top['v'] * 100):,} of the 10,000 seasons. The bars of all teams add up to 100%, "
                "because exactly one team wins each simulated season."]
    u = unit(s["sport"]); w = max(B, key=lambda b: b["v"]); l = min(B, key=lambda b: b["v"])
    out = [f"Each bar is one {game(s['sport'])}, in date order from left to right. A bar above the middle line is a win, and its height is how many {u} they won by; "
           f"a bar below the line is a loss, and its depth is how many {u} they lost by. Tall bars are blowouts; short bars are close {game(s['sport'])}s. "
           + ("The highlighted bars are the stretch this story is about." if any(b.get("hi") for b in B) else "")]
    if w["v"] > 0 and l["v"] < 0:
        out.append(f"Worked example: the tallest bar, {w['x']} ({w.get('tip', '')}), is a {plain(w['v'], 0)}-{one(s['sport'])} win; "
                   f"the deepest, {l['x']} ({l.get('tip', '')}), is a {plain(abs(l['v']), 0)}-{one(s['sport'])} loss. "
                   "Hover or tap a bar to see the opponent and the score.")
    out.append("What to look for: a run of bars all on one side is a streak; bars getting taller over time mean a team is winning (or losing) more convincingly than before.")
    return out


def how_dumbbell(c, s, D):
    R = c.get("rows") or []; L = c.get("legend") or ["first", "second", ""]
    if not R: return []
    r = R[0]; a, b = r.get("a"), r.get("b"); un = c.get("unit") or ""; lab = lambda v: f"{plain(v)}{un}" if un == "%" else plain(v)
    out = [f"Each row compares two numbers for the same {'team' if s['kind'] in ('home', 'market') else 'measure'}: the {L[0]} value and the {L[1]} value, as two dots joined by a line "
           f"(the key above the chart shows which dot is which). The longer the line, the bigger the difference."
           + (" The small tick on each row is the league average, so you can see whether a number is good or bad, not just whether it moved." if any("lg" in x for x in R) else "")]
    if a is not None and b is not None:
        if s["kind"] == "home":
            u = unit(s["sport"])
            out.append(f"Worked example: the {r['k']} row. The {L[0].lower()} dot sits at {sg(a)}: on the road they {'win' if a > 0 else 'lose'} by {plain(abs(a))} {u} a {game(s['sport'])} on average. "
                       f"The {L[1].lower()} dot sits at {sg(b)}: at home they {'win' if b > 0 else 'lose'} by {plain(abs(b))}. The distance between the dots, {plain(abs(b - a))} {u}, "
                       "is their home-road gap. A row where the home dot is to the left of the road dot is a team that has played better away from home.")
        elif s["kind"] == "market":
            out.append(f"Worked example: {r['k']}. BFS Power gives the home team {plain(a)}%, and the betting line implies {plain(b)}%. The line between the dots is the disagreement: "
                       f"{plain(abs(b - a))} percentage points.")
        else:
            gd = r.get("good"); better = (b > a) == (gd != "low")
            out.append(f"Worked example: {r['k']} went from {lab(a)} ({L[0].lower()}) to {lab(b)} ({L[1].lower()})"
                       + (f", against a league average of {lab(r['lg'])}" if r.get("lg") is not None else "") + ". "
                       + (f"For {r['k']}, {'lower' if gd == 'low' else 'higher'} is better, so this move is {'an improvement' if better else 'a step back'}." if gd in ("high", "low") and a != b else ""))
    return out


def how_cbar(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    r = max(R, key=lambda x: abs(x["v"]))
    if s["kind"] == "corr":
        return ["Each bar is one part of the game. Bars grow out from the center line: to the right means 'the better a team is at this, the bigger its scoring margin tends to be'; "
                "to the left means the opposite (for example, allowing a high shooting percentage goes with losing). The length is the correlation, from 0 (no link) to 1 (a perfect link).",
                f"Worked example: {r['k']} has a correlation of {plain(r['v'], 2)}. Square it and you get {plain(r['v'] ** 2, 2)}: on its own, this one number lines up with about "
                f"roughly {int(round(r['v'] ** 2 * 20) * 5)}% of the team-to-team differences in margin. The rest comes from everything else."]
    if s["kind"] == "sched":
        u = "wins"
        return ["Each bar is one team's remaining schedule, measured in wins. Zero (the center line) is an average schedule. A bar to the right means the games left are easier "
                f"than average and should add wins; a bar to the left means harder games that should cost wins.",
                f"Worked example: {r['k']} {sg(r['v'])}. If they keep playing exactly as well as BFS rates them now, the opponents left on their schedule are worth about "
                f"{plain(abs(r['v']))} {'more' if r['v'] > 0 else 'fewer'} {u} than the same number of games against average teams would be."]
    return ["Each bar starts at the center line (zero) and grows right for a positive number or left for a negative one. Longer bars are bigger effects.",
            f"Worked example: {r['k']} is {sg(r['v'], 2)}."]


def how_scatter(c, s, D):
    R = [dict(r) for r in (c.get("pts") or c.get("rows") or [])]
    if not R: return []
    u = unit(s["sport"]); T = (D or {}).get("teams") or {}
    for r in R: r["label"] = (T.get(str(r.get("id"))) or {}).get("n") or r.get("label") or ""
    the = "the " if s["sport"] not in ("ncaam", "ncaaf") and s["sport"] not in SOC else ""
    if s["kind"] == "luck" and c.get("fit"):
        a, b = c["fit"]; r = max(R, key=lambda p: abs(p["y"] - (a + b * p["x"])))
        exp = a + b * r["x"]
        return [f"Each dot is one team. Left to right is its scoring margin (how many {u} a {game(s['sport'])} it outscores opponents by); up and down is its winning percentage. "
                "The straight line is the league-wide pattern: the winning percentage a team with that margin usually has.",
                f"How steep is the line? Each extra {one(s['sport'])} of margin a {game(s['sport'])} is worth about {plain(100 * b)} percentage points of winning percentage, "
                f"and a team with a margin of 0 sits at about {pc(a)}. The correlation r = {plain(c.get('r', 0), 2)} says the dots hug the line tightly: margin explains most of the record.",
                f"Worked example: {the}{r['label']} outscore opponents by {sg(r['x'])} a {game(s['sport'])}. The line says that margin usually comes with a {pc(exp)} winning percentage; "
                f"they are at {pc(r['y'])}. That gap ({sg(100 * (r['y'] - exp), 0)} percentage points) is the part of their record the margin does not explain: close-{game(s['sport'])} results, mostly. "
                "Dots above the line have won more than their margin suggests; dots below have won fewer."]
    if s["kind"] == "quad":
        r = R[0]
        return [f"Each dot is one team. Left to right is offense: {u} scored per {game(s['sport'])} compared with an average team (right = scores more). Down to up is defense: "
                f"{u} kept off the board compared with an average team (up = allows fewer). The cross in the middle is the league average on both.",
                "That splits the chart into four corners: top right is good at both, top left wins with defense, bottom right wins with offense, bottom left struggles at both. "
                "Teams the same distance from the center but in different corners can be equally good, just built differently.",
                f"Worked example: {the}{r['label']} sit at {sg(r['x'])} on offense and {sg(r['y'])} on defense: they score about {plain(abs(r['x']))} {u} a {game(s['sport'])} "
                f"{'more' if r['x'] >= 0 else 'fewer'} than average and allow about {plain(abs(r['y']))} {'fewer' if r['y'] >= 0 else 'more'}."]
    if s["kind"] == "poll":
        r = max(R, key=lambda p: abs(p["x"] - p["y"]))
        return ["Each dot is one ranked team. Left to right is its spot in the AP poll, with No. 1 at the far right; up and down is its spot in BFS Power, with No. 1 at the top, "
                "so the best teams by both sit in the top-right corner. The diagonal line is perfect agreement: a dot on it is ranked the same by the voters and by the formula. "
                "A dot below the line is a team the voters rank higher than BFS does; above the line, BFS ranks it higher." if c.get("inv") else
                "Each dot is one ranked team, placed by its AP poll rank and its BFS Power rank. The diagonal line is perfect agreement.",
                f"Worked example: {r['label']} are No. {r['x']} in the AP poll and No. {r['y']} in BFS Power, the biggest disagreement on the chart. "
                + ("The voters like them much more than the results-and-opponents formula does." if r["y"] > r["x"] else "The formula likes them much more than the voters do.")]
    r = R[0]
    return [f"Each dot is one team, placed by two numbers: {c.get('x', 'the first')} (left to right) and {c.get('y', 'the second')} (down to up).",
            f"Worked example: {r.get('label', '')} is at {plain(r['x'])} and {plain(r['y'])}."]


def how_calib(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    r = max(R, key=lambda x: x["n"])
    return ["This chart answers one question: when BFS says a team has, say, a 70% chance, does that team really win about 70% of the time? "
            "Every game is sorted into groups by the chance BFS gave the favorite before kickoff. Each dot is one group.",
            "Left to right: the chance BFS gave (on average, within the group). Down to up: how often the favorite actually won. The dashed diagonal is perfection: "
            "a dot on it means the chance and the real result matched exactly. Bigger dots stand for more games, so they are more trustworthy.",
            f"Worked example: the biggest group has {r['n']} games in which BFS gave the favorite about {pc(r['p'])}. The favorites won {pc(r['y'])} of them, "
            f"{'almost exactly on the line' if abs(r['y'] - r['p']) < .02 else 'above the line (BFS was a little too cautious)' if r['y'] > r['p'] else 'below the line (BFS was a little too confident)'}. "
            "Small misses are expected: a group of 100 games can land a few points off the line by luck alone."]


def how_range(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    r = R[0]
    if s["kind"] in ("sim", "race"):
        return ["Each row is one team. The bar shows where its final win total landed in the middle 80% of BFS's 10,000 simulated seasons: in 1 simulation out of 10 it did worse "
                "than the left end, and in 1 out of 10 it did better than the right end. The dot is the middle result (half the simulations above, half below)."
                + (" The black tick is the wins they already have." if any("cur" in x for x in R) else ""),
                f"Worked example: {r['k']}: middle projection {plain(r['mid'], 0)} wins, with 80% of simulations between {plain(r['lo'], 0)} and {plain(r['hi'], 0)}"
                + (f" (they have {plain(r['cur'], 0)} now)." if r.get("cur") is not None else ".")
                + " A wide bar means a lot of season is left or the team plays many coin-flip games; a narrow bar means the outcome is close to settled."]
    if s["kind"] == "conf":
        return [f"Each row is one conference. The dot is the average BFS Power of its teams ({unit(s['sport'])} better or worse than an average team in the country); "
                "the bar runs from its weakest team to its strongest.",
                f"Worked example: the {r['k']} average is {sg(r['mid'])}, and its teams range from {sg(r['lo'])} to {sg(r['hi'])}. Two conferences with the same dot can feel very "
                "different: a long bar means a few powers and a long tail; a short bar means a lot of similar teams."]
    return [f"Each row is one item: the bar is its range and the dot its middle. Worked example: {r['k']} runs from {plain(r['lo'])} to {plain(r['hi'])}, middle {plain(r['mid'])}."]


def how_odds(c, s, D):
    R = c.get("rows") or []
    if len(R) < 2: return []
    if len(R) == 3:
        return ["The bar is split into three parts that add up to 100%: the home win, the draw and the away win. The wider a part, the likelier that result.",
                f"Here: {R[0]['k']} {pc(R[0]['v'])}, draw {pc(R[1]['v'])}, {R[2]['k']} {pc(R[2]['v'])}. Because a draw is a real third outcome, a favorite's chance to win "
                "is lower than it would be in a sport without draws, and a draw counts as a point for each side."]
    a, b = R[0], R[1]
    return ["The bar is split into two parts that add up to 100%, one for each side. The wider a side's part, the bigger its chance.",
            f"Here: {a['k']} {pc(a['v'])} and {b['k']} {pc(b['v'])}. {pc(min(a['v'], b['v']))} is not 'no chance': it means about {round(100 * min(a['v'], b['v']))} wins "
            f"in every 100 meetings like this one."]


def how_hbar(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    return ["Each bar is one way of measuring the same player's fantasy points per game: longer bars are more points. Comparing them shows whether a hot or cold stretch "
            "is far from the player's usual level.",
            "Worked example: " + "; ".join(f"{r['k']}: {plain(r['v'])}" for r in R) + ". BFS's projection blends these, and leans on the longer record (see 'The idea behind it')."]


def how_versus(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    r = R[0]; L, Rt = c.get("left", "left"), c.get("right", "right")
    return [f"Each row is one measure, with {L} on the left and {Rt} on the right. The longer bar is the better number in that row (on BFS's scales, + is better than average and − worse).",
            f"Worked example: {r['k']}: {L} {sg(r['a'], 2)}, {Rt} {sg(r['b'], 2)}. "
            + (f"{L if r['a'] > r['b'] else Rt} have the edge by {plain(abs(r['a'] - r['b']), 2)} {unit(s['sport'])} a {game(s['sport'])}." if r['a'] != r['b'] else "They are level.")]


def how_fight(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    if s["kind"] == "preview":
        r = max(R, key=lambda x: abs(x["v"] - .5))
        return ["Each row is one bout on the card. The bar shows BFS's chance for the first-named fighter, measured from the 50% line in the middle: a bar reaching right means "
                "BFS favors the first-named fighter; a bar reaching left means BFS favors the opponent. The further from the middle, the clearer the favorite.",
                f"Worked example: {r['k']}: BFS gives the first-named fighter {pc(r['v'])}, so the opponent gets {pc(1 - r['v'])}. Bars close to the middle are close to coin flips."]
    r = min(R, key=lambda x: x["v"])
    return ["Each row is one bout, named winner first. The bar shows the chance BFS gave that winner before the fight, measured from the 50% line in the middle: "
            "a bar to the right of the middle means BFS picked the winner; a bar to the left means the winner was BFS's underdog (an upset by BFS's numbers).",
            f"Worked example: {r['k']}: BFS gave the winner {pc(r['v'])} before the fight."]


def how_pctl(c, s, D):
    R = c.get("rows") or []
    if not R: return []
    hi = max(R, key=lambda x: x["v"]); lo = min(R, key=lambda x: x["v"])
    return ["Each bar is one stat category, scored as a percentile: the share of fantasy-relevant players this player beats in it. 50 is the middle; 90 means better than 90 out of 100 "
            "such players; 10 means better than only 10.",
            f"Worked example: {hi['k']} at {plain(hi['v'], 0)} is the strength; {lo['k']} at {plain(lo['v'], 0)} the weakness. In category leagues you can build around a strength and "
            "cover a weakness with another player."]


HOW = {"line": how_line, "bars": how_bars, "dumbbell": how_dumbbell, "cbar": how_cbar, "scatter": how_scatter, "calib": how_calib, "range": how_range,
       "odds": how_odds, "odds2": how_hbar, "hbar": how_hbar, "versus": how_versus, "fight": how_fight, "pctl": how_pctl}


def how_table(t, s, D):
    cols = [str(x) for x in t.get("cols") or []]
    if s["kind"] == "power" and "Power" in cols:
        u = unit(s["sport"])
        return [f"Each row is one team, best first. Week: where the team ranked a week ago (– means no change, or no ranking yet). Power: BFS Power, {u} better (+) or worse (−) than an "
                f"average team on a neutral field. Offense: {u} scored per {game(s['sport'])} compared with average, after adjusting for opponents. Defense: {u} kept off the "
                "board compared with average (+ is good: fewer allowed).",
                "To compare two teams, subtract their Power numbers: that difference is roughly how many "
                f"{u} BFS would favor the better team by on a neutral field (the home team gets a little extra; see 'The idea behind it')."]
    if "Title" in cols and "Down" in cols:
        return ["Each row is one team, in order of projected final points. Now: its place in the table today. Pts: its points so far (3 for a win, 1 for a draw). "
                "Proj.: its average final points over BFS's 10,000 simulated seasons. Title, Top 4 and Down: the share of those seasons in which it won the league, "
                "finished in the Champions League places, or was relegated."]
    if s["kind"] in ("sim", "race") and any("range" in c.lower() for c in cols):
        return ["Each row is one team. Now: its record today. Proj.: the middle of its final totals over 10,000 simulated seasons. 80% range: where the total landed in the middle "
                "8 of every 10 simulations. The last column: in what share of the simulations the team finished first."]
    if s["kind"] == "belts":
        return ["Each row is one weight class: who holds which of the four major belts (WBA, WBC, IBF, WBO). One name with all four is an undisputed champion."]
    return []


# --------------------------------------------------------------------------------------------- the idea behind each story
def c_power(s, D):
    sp = s["sport"]; u = unit(sp); L = lg(sp, D); t = model_test(D); h = ((D or {}).get("model") or {}).get("hfa")
    P = [f"A power rating answers one question: if this team played a perfectly average {L} team on a neutral field, by how many {u} would it win or lose? "
         f"BFS Power is that number. +6 means about six {u} better than average; −3 means three worse. Because the scale is in {u}, it works like a betting spread: "
         f"a +6 team against a +2 team on a neutral field should win by about 4.",
         "Why not just use the standings? A record counts every win the same. A power rating also asks who you beat and by how much. Beating good teams by a lot says more "
         "than squeaking past bad ones, and scoring margin repeats from week to week much better than wins and losses in close games do.",
         "How it is built: BFS starts from the final score of every game this season, adjusts each margin for the opponent and for where it was played, and counts recent games "
         "more than old ones. Early in the season, when there is little to go on, it leans on a carry-over from last season."
         + (f" The home team gets {plain(h, 2)} {u} added on BFS's scale, an edge estimated from past seasons." if h else "")]
    if t and t.get("bfs"):
        P.append(f"Does it work? On {t['games']:,} games from seasons it was never fitted on ({t['a']}–{t['b']}), picking the team with the higher BFS Power (plus the home edge) "
                 f"was right {pc(t['bfs'], 1)} of the time" + (f", against {pc(t['rec'], 1)} for simply picking the team with the better record." if t.get("rec") else "."))
    return P, [["Power rating", f"how many {u} better or worse than an average team a team is on a neutral field"],
               ["Neutral field", "a game where neither team is at home, so the home edge is left out"],
               ["Offense / Defense", f"{u} scored and {u} kept off the board compared with an average team, adjusted for opponents"]]


def c_home(s, D):
    sp = s["sport"]; u = unit(sp); h = ((D or {}).get("model") or {}).get("hfa"); L = lg(sp, D)
    P = [f"Home advantage is one of the most reliable patterns in sports: across a whole season, home teams win more than half their {game(sp)}s in nearly every league. "
         "Researchers point to several causes that stack up: visitors travel and sleep in hotels, the home team knows its building, crowds lift the home side, and several studies "
         "have found small tilts in officiating toward the home team. When many games were played without fans in 2020, home edges shrank in several leagues, a sign that crowds are part of it.",
         f"BFS measures the edge in {u}. Its ratings add {plain(h, 2)} {u} to the home team on BFS's scale, a size estimated from past {L} seasons. That is the league-wide average: "
         "every team gets the same edge in BFS's game chances." if h else f"BFS measures the edge in {u}, the same for every team.",
         "Why not give each team its own home edge? Because one team's home-road split is mostly noise. With a dozen home games and a dozen road games, who a team happened to play "
         "where, injuries and a couple of blowouts can open a big gap that has nothing to do with the building. That is what the 'standard errors' in this story measure.",
         "A standard error is the typical size of a random wobble in a number. If a team truly played exactly as well at home as on the road, a home-road gap of one standard error would be common, "
         "and two standard errors would happen by luck only about once in 20 tries. So a gap of two or more is worth taking seriously; a smaller one is probably luck. "
         "Even real-looking splits tend to shrink as the season goes on: this is called regression to the mean."]
    return P, [["Home-road gap", f"average margin at home minus average margin on the road, in {u}"],
               ["Standard error", "the typical size of a random wobble; 2 or more standard errors happens by luck only about 1 time in 20"],
               ["Regression to the mean", "extreme early numbers tend to drift back toward average as more games are played"]]


def c_luck(s, D):
    sp = s["sport"]; u = unit(sp)
    P = [f"Wins are what count in the standings, but scoring margin is the better guide to how good a team is. Margin uses every {one(sp)} of every {game(sp)}; "
         f"the win-loss record throws most of that away and keeps only who was ahead at the end. A team that wins its close {game(sp)}s and loses blowouts can have a great record "
         "with an ordinary margin.",
         f"Close {game(sp)}s are close to coin flips. Over the years, teams that win an unusual share of them in one stretch tend not to keep doing it, so their record drifts back "
         "toward what their margin says. That is why 'luck' here means the gap between the record and the margin, not a claim that a team is not clutch.",
         "How to use it: a team well above the line has a record that may flatter it; a team well below it is probably better than its record. When predicting the rest of the "
         "season, BFS goes by margin and opponents (BFS Power), not by the record."]
    return P, [["Scoring margin", f"{u} scored minus {u} allowed, per {game(sp)}"],
               ["Expected winning percentage", "the record a team's margin usually produces (the line on the chart)"],
               ["Luck (here)", "wins above or below that expectation, mostly from close-game results"]]


def c_upset(s, D):
    sp = s["sport"]
    P = ["A win chance is a statement about many games, not one. If BFS gives a team 20%, it means: in a large number of games like this one, that team should win about 20 of every 100. "
         "So a 20% team winning is not proof the number was wrong; it should happen one time in five.",
         "The real test is whether upsets happen as often as the numbers say, no more and no less. BFS checks that every season in its accuracy stories (calibration): "
         "if its 20% teams won 40% of the time, the numbers would be too confident; if they won 5%, too timid.",
         f"Where the chance comes from: the gap between the two teams' BFS Power numbers, plus the home edge, turned into a probability by a formula fitted on past {lg(sp, D)} seasons. "
         "A bigger gap means a more lopsided chance, but never 0% or 100%: anything can happen in one game."]
    return P, [["Win chance", "how often a team in this spot wins over many games"], ["Upset", "the team with the lower win chance winning"],
               ["Calibration", "whether chances match reality: 70% picks should win about 70% of the time"]]


c_upset_soc = c_upset


def c_preview(s, D):
    sp = s["sport"]; u = unit(sp)
    P = [f"BFS's chance for a {game(sp)} comes from three things: each team's BFS Power, the home edge, and a formula fitted on past seasons that turns a Power gap into a probability.",
         f"The comparison chart puts the two teams side by side on the same {u}-based scales: overall Power, offense and defense. The bigger the gaps, the more one-sided the chance.",
         "How to read a betting line: a point spread like 'DET −8.5' means Detroit is favored by 8.5 and has to win by 9 or more to 'cover'. A moneyline like '−115' means you would "
         "risk $115 to win $100, so the bet breaks even at a 53.5% chance (115 ÷ 215); the bookmaker's cut is built into that, so the fair chance is a little lower. '+150' means "
         "$100 wins $150, a 40% break-even (100 ÷ 250). BFS shows the line only for comparison; nothing here is betting advice (21+, for entertainment)." if sp not in SOC else
         "Soccer has three results, not two, so BFS gives a chance for the home win, the draw and the away win; they add up to 100%." + draws(D),
         "Recent form (the last ten games) is shown for context, but BFS Power already includes it: recent games count more. Form alone is a noisy guide."]
    return P, [["Spread", "how many points the favorite is expected to win by"], ["Moneyline", "betting odds written as how much you risk or win per $100"],
               ["Home edge", "the extra the home team gets in BFS's chances"]] if sp not in SOC else [["Three-way odds", "chances for home win, draw and away win, adding to 100%"]]


def c_streak(s, D):
    sp = s["sport"]; u = unit(sp); basket = sp in ("nba", "wnba", "ncaam"); hockey = sp == "nhl"
    P = ["A streak tells you what happened. The useful question is what it says about what happens next, and for that two things matter more than the wins: "
         f"how big the margins were (blowouts repeat better than close {game(sp)}s) and who the opponents were.",
         "Expected wins: before every game BFS gives each team a win chance. Adding those chances up gives the number of wins BFS expected over the stretch: four games at 60% each "
         "means 2.4 expected wins. The chance of winning all of them is the chances multiplied together: 0.6 × 0.6 × 0.6 × 0.6 ≈ 13%. A streak far above its expected wins "
         "either had luck or shows a team better than its rating."]
    if basket:
        P.append("The four factors, from the analyst Dean Oliver, break basketball down into four things a team controls on each end: shooting (effective field-goal %, where a three "
                 "counts as 1.5 makes), turnovers (turnovers per possession), offensive rebounding (the share of its own misses a team grabs back) and getting to the line "
                 "(free throws per shot). Oliver weighted them roughly 40%, 25%, 20% and 15%. If they barely moved during a streak, the results changed more than the play did.")
    if hockey:
        P.append("PDO is a team's shooting percentage plus its save percentage. Over a full season nearly every team ends close to 100, because shooting and goaltending runs "
                 "even out. A PDO far below 100 during a slump usually means bad bounces; far above 100 during a streak usually means good ones. Shot share (the percent of all shots "
                 "a team takes) is steadier: if it held up, the team was still controlling games.")
    P.append("Regression to the mean is the reason a verdict says 'part real, part bounces': the luck part of any hot or cold run tends to fade, while the real part (a better lineup, "
             "a healthy star) stays.")
    T = [["Expected wins", "the sum of the win chances BFS gave before each game"], ["Regression to the mean", "the lucky part of a run tends to fade"]]
    if basket: T.append(["Four factors", "shooting, turnovers, offensive rebounding and free throws: what decides basketball games"])
    if hockey: T.append(["PDO", "shooting % + save %; tends to finish near 100, so far from 100 usually means luck"])
    return P, T


def c_calib(s, D):
    sp = s["sport"]
    P = ["Picking winners is only half of forecasting. A forecast also says how sure it is, and that part can be checked: of all the games where BFS said 70%, the favorite should "
         "have won about 70%. That property is called calibration. A forecaster that says 90% about everything would pick plenty of winners and still be misleading.",
         "Log loss is the single score that rewards both: it charges a big penalty for confident misses and a small one for cautious misses. Lower is better. A forecaster that knows "
         "nothing and says 50% for every game scores 0.693; every bit below that is real knowledge.",
         "Why some bands miss a little: with a hundred games in a band, luck alone moves the actual win rate a few points either way. The standard-error test in the story asks whether "
         "a miss is bigger than luck can explain."]
    return P, [["Calibration", "whether 70% chances come true about 70% of the time"], ["Log loss", "a score for probability forecasts; lower is better, 0.693 is a coin-flip guess"],
               ["Standard error", "the size of a typical random miss"]]


def c_sim(s, D):
    sp = s["sport"]
    P = [f"Nobody can know how the season ends, but BFS can play it out many times. For every {game(sp)} left, a computer draws a winner at random using BFS's win chance for that "
         f"{game(sp)} (a 70% favorite wins in about 70% of the draws). Doing the whole rest of the season 10,000 times gives 10,000 possible final standings. This is called a "
         "Monte Carlo simulation, after the casino.",
         "From those seasons come the numbers in this story: the middle final total (half of the seasons better, half worse), the 80% range (where the middle 8 of every 10 seasons "
         "landed) and how often each team finished first. A 30% chance to finish first means the team did it in about 3,000 of the 10,000 seasons.",
         "What it cannot see: the simulation keeps every team as good as BFS rates it today. Injuries, trades and teams resting players are not in it, so treat the ranges as "
         "'if nothing changes'."]
    return P, [["Simulation", "playing out the remaining games thousands of times with the win chances"], ["80% range", "where the middle 80% of simulated seasons ended"],
               ["Middle projection", "the median: half the simulations finished above it, half below"]]


def c_quad(s, D):
    sp = s["sport"]; u = unit(sp)
    P = [f"BFS splits every team's strength into two parts. Offense: how many more {u} than an average team it scores, after adjusting for the defenses it faced. Defense: how many "
         f"fewer {u} than average it allows, after adjusting for the offenses it faced. Plus is good on both.",
         "The two parts are measured separately, so the chart can show how a team wins, not just whether it does. A team built on defense and a team built on offense can be equally "
         "good overall: what counts is the distance up and to the right from the middle of the chart.",
         "Why it matters: a team's style shapes its matchups. A great offense against a great defense is the classic playoff question, and BFS's game previews use these same numbers."]
    return P, [["Offense rating", f"{u} scored per {game(sp)} vs an average team, adjusted for opponents"], ["Defense rating", f"{u} kept off the board per {game(sp)} vs average (+ is good)"]]


def c_turn(s, D):
    P = ["Teams change during a season: a trade, a new coach, a star coming back. BFS looks for the date that best splits a team's season into 'before' and 'after', the one where "
         "the average margin changes the most. That is the turning point in this story.",
         "Because BFS tries every possible date, it will always find the best-looking split even in pure noise, so the bar for calling a change real is set high: the gap must be "
         "several standard errors (several times the size of a typical random wobble).",
         "BFS Power reacts to a change, but gradually: it weighs recent games more yet still remembers the early ones. That is why a team that has truly turned a corner can still "
         "rank below where its recent play would put it."]
    return P, [["Turning point", "the date that best splits a season into two different stretches"], ["Standard error", "the size of a typical random wobble"]]


def c_sched(s, D):
    sp = s["sport"]
    P = ["Strength of schedule is not only about what has happened. The games left matter for playoff races, and they are not equal: one team might face the league's best five "
         "times while another plays the bottom teams.",
         "BFS measures the schedule ahead in wins. For every game left it computes the team's win chance against the real opponent (and where the game is played), adds them up, and "
         "compares that with the same team playing the same number of games against an average opponent at a neutral site. The difference is how many wins the schedule itself "
         "is worth, good or bad.",
         "A swing of one or two wins can decide a playoff spot, so this is worth checking when two teams are close in the standings."]
    return P, [["Strength of schedule", "how hard a team's opponents are"], ["Wins from the schedule", "expected wins against the real opponents minus against average ones"]]


def c_market(s, D):
    P = ["A point spread can be turned into a win chance: across many past seasons, a team favored by 7 won a certain share of its games, a team favored by 3 a smaller share, and so on. "
         "BFS uses that history to read each betting line as a percentage, which puts it on the same scale as BFS Power's chance.",
         "Betting lines are very hard to beat: they move with injury news, weather and lineup changes, and BFS's own tests found the line more accurate than results-based ratings "
         "in the NFL. So when the two disagree, the useful question is 'what does the line know?', not 'which side should I bet?'.",
         "Nothing here is betting advice. Sports betting is for adults 21+ where legal; if gambling is a problem, call or text 1-800-MY-RESET."]
    return P, [["Implied probability", "the win chance a betting line stands for"], ["Point spread", "how many points the favorite is expected to win by"]]


def c_conf(s, D):
    P = ["Conference strength is hard to measure because conference teams mostly play each other: if every Big Ten team only played Big Ten teams, there would be no way to compare "
         "them with the SEC. The link comes from the non-conference games early in the season and the bowl and tournament games. BFS Power uses every one of those games, so all "
         "teams end up on one scale.",
         "The average tells you how good a typical team is. The range tells you about the top and the bottom: two great teams and a weak middle can average the same as a conference "
         "of solid teams. Both shapes matter in a playoff argument."]
    return P, [["Conference average", "the mean BFS Power of a conference's teams"], ["Non-conference games", "the games that connect conferences on one scale"]]


def c_corr(s, D):
    sp = s["sport"]
    P = ["A correlation measures how closely two things move together across teams, on a scale from −1 to +1. +1: the better a team is at it, the bigger its margin, every time. "
         "0: no link at all. −1: the better at it, the worse the margin. Squaring it gives the share of the team-to-team differences the factor lines up with: r = 0.7 squares to "
         "0.49, about half.",
         "The 'worth' numbers in the story come from a regression line: how many points of margin go with each one-point change in the factor, across the league.",
         "Correlation is not cause. A factor can track winning because good teams are good at many things at once. But when the same factors top the list season after season, "
         "they are a solid guide to what wins."]
    if sp in ("nba", "wnba", "ncaam"):
        P.append("In basketball the classic version is Dean Oliver's four factors: shooting, turnovers, offensive rebounding and free throws, which he weighted roughly 40, 25, 20 and 15%.")
    return P, [["Correlation (r)", "how closely two numbers move together, from −1 to +1"], ["r²", "the share of differences the factor lines up with"]]


def c_poll(s, D):
    P = ["The AP poll is a weekly vote of sportswriters and broadcasters. Voters see records, big wins and the eye test, and they tend to move teams only after losses. BFS Power is a "
         "formula: it only knows scores, opponents and where games were played, and it moves a little after every game, wins included.",
         "Rank correlation measures how much two rankings agree, from −1 (opposite order) to +1 (the same order). Values near +1 mean the formula and the voters mostly agree on who "
         "is good; the interesting teams are the ones far from the diagonal.",
         "Who is right? Both have blind spots. Voters can overrate unbeaten teams with easy schedules; a formula cannot see injuries or a quarterback change until the scores show it."]
    return P, [["AP poll", "a weekly vote of media members"], ["Rank correlation", "how closely two rankings agree, from −1 to +1"]]


def c_player(s, D):
    P = ["Fantasy points (ESPN's default scoring) turn a stat line into one number. A player's recent average and season average often disagree; the question is which to trust.",
         "BFS tested that on past seasons: it predicted each player's rest of season from the season average, the last 15 days and ESPN's projection, and found the mix that "
         "predicted best. Recent form deserved only a small weight; most hot and cold streaks fade, because a short stretch has a lot of luck in it (a few hot shooting nights, "
         "a soft schedule, extra minutes while a teammate sat).",
         "The percentile chart is for category leagues, where each stat is its own contest: a player at the 90th percentile in blocks helps you win blocks even with average points."]
    return P, [["Fantasy points per game", "the average of a player's fantasy scores"], ["Percentile", "the share of comparable players he beats in a stat"],
               ["Projection", "BFS's best guess for the rest of the season, per game"]]


def c_mma(s, D):
    P = ["BFS rates every UFC fighter with an Elo rating, a system first built for chess: every fighter starts at 1500, a win takes points from the loser, and an upset moves more points "
         "than an expected result. The gap between two ratings becomes a win chance before the fight.",
         "A pick is right when the fighter BFS gave more than 50% wins. In a sport where one punch can end a fight, even a very good system misses often; the honest test is whether "
         "its 70% favorites win about 70% of the time."]
    return P, [["Elo rating", "a number that rises with wins and falls with losses, more for surprises"], ["Upset", "the fighter BFS rated under 50% winning"]]


def c_belts(s, D):
    P = ["Men's and women's boxing has four major sanctioning bodies: the WBA, WBC, IBF and WBO. Each crowns its own champion in each weight class, so a division can have up to four "
         "different 'world champions' at once.",
         "A fighter who holds all four belts in a division is undisputed. Holding two or three is called unified. The Ring magazine also names its own champion, usually the winner "
         "of a fight between its top-ranked contenders or the fighter who beats the reigning Ring champion."]
    return P, [["Undisputed", "holding all four major belts in a division"], ["Unified", "holding two or three of them"]]


def c_soc_sim(s, D):
    P = ["Nobody knows how a season ends, but BFS can play it out many times. For every match left, a computer draws a result at random from BFS's three chances for that "
         "match: if the home side is 50% to win, 25% to draw and 25% to lose, it wins in half the simulated versions, draws in a quarter and loses in a quarter. "
         "Points are added up (3 for a win, 1 for a draw) and the season is played out 10,000 times. This is called a Monte Carlo simulation.",
         "The percentages in the story are shares of those 10,000 seasons: a 30% title chance means the team finished top in about 3,000 of them. Projected points are the average "
         "final total across all of them.",
         "What it cannot see: every team stays as good as BFS rates it today, so injuries, transfers and new managers are not in it until they show up in results."]
    return P, [["Simulation", "playing out the rest of the season thousands of times with BFS's chances"], ["Projected points", "the average final points across the simulations"]]


def c_soc_power(s, D):
    P = ["Soccer ratings work in goals: BFS rates each team by how many goals better or worse than an average team in its league it is, adjusted for opponents and home field, with "
         "recent matches counting more.",
         "Soccer has three results, so BFS turns two teams' ratings into three chances (home win, draw, away win) with a formula fitted on past seasons. Because goals are rare, "
         "one deflection or one save can decide a match, so luck plays a bigger part than in basketball and even clear favorites drop points often." + draws(D),
         "Points in the table are 3 for a win and 1 for a draw. That is why the race projections are given in points, not wins."]
    return P, [["Goal rating", "goals better or worse than an average team per match"], ["Three-way chance", "home win, draw and away win, adding to 100%"]]


CONCEPT = {"power": c_power, "home": c_home, "luck": c_luck, "upset": c_upset, "preview": c_preview, "streak": c_streak, "skid": c_streak, "calib": c_calib,
           "sim": c_sim, "quad": c_quad, "turn": c_turn, "sched": c_sched, "market": c_market, "conf": c_conf, "corr": c_corr, "poll": c_poll, "player": c_player,
           "recap": c_mma, "belts": c_belts, "race": c_sim}


def enrich(s, D=None):
    """add the teaching notes to one story (in place) and return it"""
    try:
        base = [b for b in s.get("blocks") or [] if not b.get("x")]
        out = []
        for b in base:
            out.append(b)
            try:
                if "chart" in b:
                    p = HOW.get(b["chart"].get("type"), lambda *a: [])(b["chart"], s, D)
                    if p: out.append({"learn": {"t": "How to read this chart", "p": p}, "x": 1})
                elif "table" in b:
                    p = how_table(b["table"], s, D)
                    if p: out.append({"learn": {"t": "How to read this table", "p": p}, "x": 1})
            except Exception:
                pass
        fn = CONCEPT.get(s.get("kind"))
        if s.get("sport") in SOC and s.get("kind") in ("power", "race", "sim", "preview", "upset"):
            fn = {"power": c_soc_power, "race": c_soc_sim, "sim": c_soc_sim, "preview": c_preview, "upset": c_upset}[s["kind"]]
        if s.get("sport") == "mma": fn = c_mma
        if s.get("sport") == "boxing": fn = c_belts
        if fn:
            P, T = fn(s, D)
            out.append({"h": "The idea behind it", "x": 1})
            out += [{"p": p, "x": 1} for p in P if p]
            if T: out.append({"terms": T, "x": 1})
        s["blocks"] = out
    except Exception:
        pass
    return s


# ================================================================================================ voices and chart talk
# Four BFS voices write the stories, so they don't all sound alike. Each story gets one, picked from its id, so the same
# story always reads the same. They are BFS's house voices, labeled as such, not invented reporters.
VOICES = {
    "bar":    {"n": "Bar Talk", "d": "the friend at the bar who knows every number and won't stop talking about it",
               "jump": "So what's the chart actually saying?", "idea": "The bar-napkin version", "how": "Never read one of these before? Quick tour"},
    "film":   {"n": "The Film Room", "d": "sharp, confident takes, every one backed by a number",
               "jump": "What the chart tells us", "idea": "The concept, straight", "how": "How to read it"},
    "street": {"n": "Street Desk", "d": "loud, fast and honest: the BFS hype desk",
               "jump": "Real talk: what this chart is screaming", "idea": "Why it works (no cap)", "how": "First time? Here's the map"},
    "class":  {"n": "Class Is In", "d": "the teacher who loves sports and wants you to get it",
               "jump": "Let's look closer", "idea": "The lesson", "how": "Reading the chart, step by step"},
}
VKEYS = ["bar", "film", "street", "class"]


def voice_of(s):
    h = 0
    for ch in str(s.get("id") or s.get("title") or ""): h = (h * 31 + ord(ch)) % 1000003
    return VKEYS[h % 4]


GAMES = {"nba": 82, "wnba": 44, "nhl": 82, "mlb": 162, "nfl": 17, "ncaaf": 12, "ncaam": 31}
CLOSE = {"nba": 5, "wnba": 5, "ncaam": 5, "nfl": 7, "ncaaf": 7, "nhl": 1, "mlb": 2}


def tname(D, x):
    T = (D or {}).get("teams") or {}
    m = T.get(str(x.get("id"))) if isinstance(x, dict) else None
    return (m or {}).get("n") or (x.get("label") if isinstance(x, dict) else str(x))


def recgames(D, tid):
    m = ((D or {}).get("teams") or {}).get(str(tid)) or {}
    try: return sum(int(v) for v in str(m.get("rec") or "").split("-")[:3])
    except Exception: return None


def the_(sp):
    return "" if sp in SOC or sp in ("ncaam", "ncaaf") else "the "


def poss(n):
    return n + "'" if str(n).endswith("s") else n + "'s"


def talk_scatter(c, s, D):
    P = [dict(p) for p in c.get("pts") or c.get("rows") or []]
    if len(P) < 4: return [], {}
    sp = s["sport"]; u = unit(sp)
    for p in P: p["nm"] = tname(D, p)
    if s["kind"] == "luck" and c.get("fit"):
        a, b = c["fit"]
        for p in P:
            p["res"] = p["y"] - (a + b * p["x"]); g_ = recgames(D, p.get("id")); p["w"] = p["res"] * g_ if g_ else None
        P.sort(key=lambda p: p["res"]); lo, hi = P[0], P[-1]; r = c.get("r") or 0; G = GAMES.get(sp, 82 if sp not in SOC else 38)
        far = [p for p in P if p.get("w") is not None and abs(p["w"]) >= 2]
        out = [f"The line is the whole story here, and it's steep: every extra {one(sp)} of margin a {game(sp)} is worth about {plain(100 * b)} points of winning percentage, "
               f"which over a {G}-{game(sp)} season is roughly {plain(b * G)} wins. The dots hug it (r = {plain(r, 2)}, close to a perfect 1). When a team sits far off the line, something other than how much it outscores people is writing its record.",
               f"The biggest outlier above the line is {hi['nm']}: {pc(hi['y'])} wins on a {sg(hi['x'])} margin, about "
               + (f"{plain(abs(hi['w']))} wins more than that margin usually buys" if hi.get("w") is not None else f"{plain(100 * hi['res'], 0)} points of winning percentage above it")
               + f". At the other end, {lo['nm']} are the furthest below, "
               + (f"{plain(abs(lo['w']))} wins short" if lo.get("w") is not None else f"{plain(100 * abs(lo['res']), 0)} points under")
               + f". {len(far)} team{'s are' if len(far) != 1 else ' is'} two or more wins off the line either way."]
        return out, {"lucky": hi["nm"], "lucky_w": hi.get("w"), "unlucky": lo["nm"], "unlucky_w": lo.get("w"), "r": r}
    if s["kind"] == "quad":
        q = {"both": [p for p in P if p["x"] > 0 and p["y"] > 0], "off": [p for p in P if p["x"] > 0 >= p["y"]], "def": [p for p in P if p["y"] > 0 >= p["x"]],
             "none": [p for p in P if p["x"] <= 0 and p["y"] <= 0]}
        bal = max(P, key=lambda p: min(p["x"], p["y"])); lop = max([p for p in P if p["x"] + p["y"] > 0] or P, key=lambda p: abs(p["x"] - p["y"]))
        out = [f"Only {len(q['both'])} of {len(P)} teams are above average on both ends: that top-right corner is where contenders usually live. "
               f"{len(q['off'])} win mainly by scoring, {len(q['def'])} mainly by stopping people, and {len(q['none'])} are below average at both.",
               f"The most complete team is {bal['nm']} ({sg(bal['x'])} on offense, {sg(bal['y'])} on defense): no weak side to attack. The most lopsided good team is "
               f"{lop['nm']}, {sg(lop['x'])} on offense against {sg(lop['y'])} on defense: when they meet a team strong where they're weak, that's the matchup to watch."]
        return out, {"both": len(q["both"]), "n": len(P), "bal": bal["nm"], "lop": lop["nm"]}
    if s["kind"] == "poll":
        xs = [p["x"] for p in P]; ys = [p["y"] for p in P]
        rx = {v: i for i, v in enumerate(sorted(xs))}; ry = {v: i for i, v in enumerate(sorted(ys))}
        n = len(P); dsum = sum((rx[p["x"]] - ry[p["y"]]) ** 2 for p in P); rho = 1 - 6 * dsum / (n * (n * n - 1))
        over = max(P, key=lambda p: p["y"] - p["x"]); under = max(P, key=lambda p: p["x"] - p["y"])
        out = [f"The voters and the formula agree more than they fight: the rank correlation is {plain(rho, 2)} (1 would be the same order). But the edges are where it gets fun.",
               f"The poll's favorite relative to the numbers is {over['nm']}: No. {over['x']} with the voters, No. {over['y']} in BFS Power. Usually that means a shiny record built "
               f"on soft opponents. The other way, {under['nm']} are No. {under['x']} in the poll but No. {under['y']} by BFS: a team whose scores say more than its losses do."]
        return out, {"over": over["nm"], "under": under["nm"], "rho": rho}
    return [], {}


def talk_dumbbell(c, s, D):
    R = c.get("rows") or []
    if not R: return [], {}
    sp = s["sport"]; u = unit(sp)
    if s["kind"] == "home":
        gaps = [(r["k"], r["b"] - r["a"]) for r in R if r.get("a") is not None and r.get("b") is not None]
        if not gaps: return [], {}
        road = [k for k, g in gaps if g < 0]; big = max(gaps, key=lambda x: x[1]); avg = sum(g for _, g in gaps) / len(gaps)
        h = ((D or {}).get("model") or {}).get("hfa")
        out = [f"Here's a number to keep in your head: for an average team, the gap between home and road margin should be about twice the home edge, because the edge helps "
               f"once at home and hurts once on the road. " + (f"BFS's edge is {plain(h, 2)} {u}, so a normal gap is about {plain(2 * h)}. " if h else "")
               + f"The teams on this chart average {plain(avg)}.",
               f"The extreme case is {big[0]}: {plain(big[1])} {u} better at home. "
               + (f"And {len(road)} team{'s have' if len(road) != 1 else ' has'} actually played better on the road ({', '.join(road[:4])}{'…' if len(road) > 4 else ''}), "
                  "which no building explains. That's schedule and randomness, and it's exactly why BFS doesn't trust any one team's split." if road else
                  "Every team here is better at home, which is what you'd expect.")]
        return out, {"big": big[0], "big_g": big[1], "road": len(road)}
    if s["kind"] == "market":
        r = max(R, key=lambda r: abs((r.get("b") or 0) - (r.get("a") or 0)))
        return [f"The biggest argument on the board is {r['k']}: BFS says {plain(r['a'])}%, the betting line says {plain(r['b'])}%. A gap that size means one side knows something; "
                "with betting lines, it's often injury or lineup news BFS's scores-only ratings can't see yet."], {"big": r["k"]}
    moved = [r for r in R if r.get("a") is not None and r.get("b") is not None]
    if not moved: return [], {}
    def rel(r):
        sd = abs(r["lg"]) * .1 if r.get("lg") else 1
        return (r["b"] - r["a"]) * (-1 if r.get("good") == "low" else 1) / (sd or 1)
    up = max(moved, key=rel); dn = min(moved, key=rel)
    out = [f"The row that moved the most in the good direction is {up['k']} ({plain(up['a'])} → {plain(up['b'])}); the one that slipped the most is {dn['k']} "
           f"({plain(dn['a'])} → {plain(dn['b'])}). Rows that barely moved are the tell: if the underlying play is the same, the results probably won't stay this extreme."]
    return out, {"up": up["k"], "dn": dn["k"]}


def talk_bars(c, s, D):
    B = c.get("bars") or []
    if not B: return [], {}
    sp = s["sport"]; u = unit(sp)
    if s["kind"] in ("race", "sim") or "%" in str(c.get("y") or ""):
        B = sorted(B, key=lambda b: -b["v"]); live = [b for b in B if b["v"] >= 5]
        return [f"{B[0]['x']} carry the race at {plain(B[0]['v'])}%, " + (f"with {B[1]['x']} next at {plain(B[1]['v'])}%. " if len(B) > 1 else "")
                + f"Only {len(live)} team{'s have' if len(live) != 1 else ' has'} a 1-in-20 shot or better; everyone else needs the season to go sideways."], {"lead": B[0]["x"]}
    hi = [b for b in B if b.get("hi")] or B; lo = [b for b in B if not b.get("hi")]
    m = lambda L: sum(b["v"] for b in L) / len(L) if L else None
    cl = CLOSE.get(sp, 1); close = [b for b in hi if abs(b["v"]) <= cl]; cw = sum(1 for b in close if b["v"] > 0)
    out = [f"In the stretch this story is about, the average margin was {sg(m(hi))} {u} a {game(sp)}"
           + (f", against {sg(m(lo))} the rest of the way" if lo else "") + ". "
           + (f"{len(close)} of those {len(hi)} were close ({cl} {u if cl > 1 else one(sp)} or fewer), and they went {cw}-{len(close) - cw}. "
              "Close games are the coin flips: a run of them going one way is luck more often than it's a skill." if close else
              f"Not one of them was close ({cl} {u if cl > 1 else one(sp)} or fewer). That's not luck; those are real wins and losses.")]
    return out, {"avg": m(hi), "close": len(close)}


def talk_line(c, s, D):
    S = [x for x in c.get("series") or [] if len(x.get("pts") or []) > 1]
    if len(S) < 2: return [], {}
    ch = [(x["name"], x["pts"][-1][1] - x["pts"][0][1], x["pts"][-1][1]) for x in S]
    up = max(ch, key=lambda x: x[1]); dn = min(ch, key=lambda x: x[1]); top = max(ch, key=lambda x: x[2]); bot = min(ch, key=lambda x: x[2]); u = unit(s["sport"]); t = the_(s["sport"])
    drop = (f"the steepest drop to {t}{dn[0]} ({sg(dn[1])})" if dn[1] < -.05 else f"nobody on it has really fallen; {t}{dn[0]} are the flattest ({sg(dn[1])})")
    return [f"Follow the slopes, not just the end points. The steepest climb on the chart belongs to {t}{up[0]} ({sg(up[1])} {u} since the first point); {drop}. "
            f"Right now the gap between {t}{top[0]} at the top and {t}{bot[0]} at the bottom is {plain(top[2] - bot[2])} {u}: on a neutral field, "
            "that's how much BFS would favor one over the other."], {"up": up[0], "dn": dn[0]}


def talk_calib(c, s, D):
    R = [r for r in c.get("rows") or [] if r.get("n")]
    if not R: return [], {}
    n = sum(r["n"] for r in R); off = sum(r["n"] * (r["y"] - r["p"]) for r in R) / n; worst = max(R, key=lambda r: abs(r["y"] - r["p"]))
    return [f"Squint at the dots versus the diagonal. Across all {n:,} games, BFS's favorites won {('more' if off > 0 else 'less')} often than it said by "
            f"{plain(abs(100 * off))} percentage points on average, which is {'basically dead on' if abs(off) < .02 else 'a real lean worth fixing'}. "
            f"The biggest miss is the {pc(worst['p'])} group ({worst['n']} games), where favorites won {pc(worst['y'])}."], {"bias": off}


def talk_range(c, s, D):
    R = c.get("rows") or []
    if not R: return [], {}
    if s["kind"] in ("sim", "race"):
        wide = max(R, key=lambda r: r["hi"] - r["lo"]); tight = min(R, key=lambda r: r["hi"] - r["lo"])
        t = the_(s["sport"]).capitalize()
        return [f"Notice how different the bar widths are. {t}{wide['k']} have the widest range ({plain(wide['lo'], 0)} to {plain(wide['hi'], 0)}): lots of coin-flip games left, "
                f"so their season can still swing either way. {t}{tight['k']} are the most locked in ({plain(tight['lo'], 0)} to {plain(tight['hi'], 0)})."], {"wide": wide["k"]}
    if s["kind"] == "conf":
        best = max(R, key=lambda r: r["mid"]); deep = min(R, key=lambda r: r["hi"] - r["lo"])
        return [f"The {best['k']} are the best on average ({sg(best['mid'])}), but look at the bar lengths too: the {deep['k']} have the tightest spread, a league of equals, "
                "where every week is a fight."], {"best": best["k"]}
    return [], {}


def talk_cbar(c, s, D):
    R = c.get("rows") or []
    if not R: return [], {}
    if s["kind"] == "corr":
        top = max(R, key=lambda r: abs(r["v"]))
        pos = [r for r in R if r["v"] > 0]; neg = [r for r in R if r["v"] < 0]
        return [f"{top['k']} is the loudest signal here (r = {plain(top['v'], 2)}): on its own it lines up with roughly {int(round(top['v'] ** 2 * 20) * 5)}% of the gaps between teams. "
                f"{len(pos)} factors push winning up and {len(neg)} drag it down. If you're judging a team quickly, start with the longest bars."], {"top": top["k"]}
    if s["kind"] == "sched":
        e = max(R, key=lambda r: r["v"]); h = min(R, key=lambda r: r["v"])
        t = the_(s["sport"])
        return [f"From the softest road to the hardest: {t}{poss(e['k'])} remaining games are worth {sg(e['v'])} wins, {t}{poss(h['k'])} {sg(h['v'])}. That's a {plain(e['v'] - h['v'])}-win "
                "swing between two teams that might be equally good, which is more than enough to decide a playoff spot."], {"easy": e["k"], "hard": h["k"]}
    return [], {}


def talk_odds(c, s, D):
    R = c.get("rows") or []
    if len(R) < 2: return [], {}
    fav = max(R, key=lambda r: r["v"])
    if len(R) == 3:
        return [f"{fav['k']} are the pick at {pc(fav['v'])}, but don't sleep on the middle of the bar: a {pc(R[1]['v'])} draw chance means this ends level about "
                f"{round(R[1]['v'] * 10)} times in 10."], {}
    dog = min(R, key=lambda r: r["v"])
    return [f"{fav['k']} at {pc(fav['v'])} is a real favorite, but play this game ten times and {dog['k']} take about {round(dog['v'] * 10)} of them. That's the whole point of a "
            "percentage: it tells you how often, not who."], {}


def talk_versus(c, s, D):
    R = c.get("rows") or []
    if not R: return [], {}
    L, Rt = c.get("left", "left"), c.get("right", "right"); big = max(R, key=lambda r: abs(r["a"] - r["b"]))
    nl = sum(1 for r in R if r["a"] > r["b"]); h = ((D or {}).get("model") or {}).get("hfa"); u = unit(s["sport"])
    return [f"{L} win {nl} of the {len(R)} rows and {Rt} win {len(R) - nl}. The widest gap is {big['k']} ({sg(big['a'], 2)} vs {sg(big['b'], 2)}): if this game has a "
            "deciding matchup, that's where it is."
            + (f" One thing these rows leave out is the home edge, worth about {plain(h, 2)} {u} on BFS's scale; when the rows are close, it's often what tips the chances."
               if h else "")], {}


def talk_fight(c, s, D):
    R = c.get("rows") or []
    if not R: return [], {}
    if s["kind"] == "preview":
        close = [r for r in R if abs(r["v"] - .5) < .1]
        return [f"{len(close)} of the {len(R)} bouts are inside 40-60: genuine toss-ups. Those are the ones to watch."], {}
    ups = [r for r in R if r["v"] < .5]
    return [f"BFS's favorite won {len(R) - len(ups)} of {len(R)} bouts. " + (f"The biggest shock: {min(ups, key=lambda r: r['v'])['k']}, a {pc(min(r['v'] for r in ups))} shot." if ups else "No upsets on the card.")], {}


TALK = {"scatter": talk_scatter, "dumbbell": talk_dumbbell, "bars": talk_bars, "line": talk_line, "calib": talk_calib, "range": talk_range, "cbar": talk_cbar,
        "odds": talk_odds, "versus": talk_versus, "fight": talk_fight}

# the voice's way into the story (before anything else), and out of it
HOOK = {
    "bar": ["Okay, pull up a stool, because this one's been bugging me.", "I'll buy the first round if you can guess where this is going.",
            "You ever look at a standings page and think, that can't be right? Same.", "Alright, settle in. I've got numbers and opinions, in that order."],
    "film": ["Let's skip the noise and go straight to the tape.", "Here's the take, and here's the proof.", "Three things matter in this one. Let's go through them.",
             "The numbers are clear. The interesting part is why."],
    "street": ["Real talk: the numbers just said something loud.", "No cap, this chart is wild. Let's get into it.", "Everybody's got a take. We've got receipts.",
               "Lace 'em up. This one moves fast."],
    "class": ["Let's learn something today. Don't worry, there's no quiz.", "Here's a question worth five minutes of your time.",
              "Grab a seat. By the end of this, you'll read these charts better than most broadcasters.", "Let's take this one step at a time, together."],
}
KICK = {
    "bar": ["That's my case. Your round.", "Argue with me in the comments, I dare you.", "Anyway, that's why I can't watch a game without a spreadsheet."],
    "film": ["Bottom line: trust the margin, watch the outliers.", "That's the read. Check back next week and see if it held.", "Numbers first, narratives second. Always."],
    "street": ["Screenshot this. Receipts age well.", "Respect the numbers. They don't care about the hype.", "That's the word on the street. And on the spreadsheet."],
    "class": ["Next time you see a chart like this, you'll know exactly what to look for.", "And that's the lesson. You just learned to read it like an analyst.",
              "Keep this idea in your back pocket; it works in every sport."],
}


def pick(L, s, salt=0):
    h = salt
    for ch in str(s.get("id") or ""): h = (h * 33 + ord(ch)) % 1000003
    return L[h % len(L)]


_enrich0 = enrich


def enrich(s, D=None):
    """the teaching notes, in one of four BFS voices: a way in, what each chart is really saying (worked from its own
    numbers), the how-to-read box (folded away for people who know), the idea behind it, the key terms, and a way out"""
    try:
        _enrich0(s, D)
        v = voice_of(s); V = VOICES[v]; s["voice"] = {"k": v, "n": V["n"], "d": V["d"]}
        out = []; first = True
        for b in s["blocks"]:
            if b.get("x") and b.get("h") == "The idea behind it":
                out.append({"h": V["idea"], "x": 1}); continue
            if b.get("x") and b.get("learn"):
                L = dict(b["learn"]); L["t"] = V["how"] if L.get("t", "").startswith("How to read this chart") else L.get("t"); L["fold"] = True
                out.append({"learn": L, "x": 1}); continue
            if first and not b.get("x") and "p" in b:
                out.append({"p": pick(HOOK[v], s), "x": 1, "hook": 1}); first = False
            out.append(b)
            if "chart" in b:
                try:
                    P, _ = TALK.get(b["chart"].get("type"), lambda *a: ([], {}))(b["chart"], s, D)
                except Exception:
                    P = []
                if P: out.append({"h": V["jump"], "x": 1, "lvl": 4}); out += [{"p": p, "x": 1} for p in P]
        out.append({"p": pick(KICK[v], s, 7), "x": 1, "kick": 1})
        s["blocks"] = out
    except Exception:
        pass
    return s
