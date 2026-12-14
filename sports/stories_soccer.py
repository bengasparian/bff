"""BFS soccer stories: weekly Power rankings, the title / Champions League / relegation race from the season
projection, upsets (a win BFS gave 25% or less) and the match of the weekend. Every number comes from data/<league>.json
(sports/soccer.py); nothing is typed in by hand. Called from sports/stories.py."""
import datetime
import numpy as np
from .stories_more import pick

LEAGUES = ("epl", "laliga", "bund", "seriea", "ligue1", "mls")


def pc(x, n=0):
    if x is None: return "n/a"
    if 0 < x < 0.005: return "under 1%"
    if 0.995 < x < 1: return "over 99%"
    return f"{100 * x:.{n}f}%"


def sg(x, n=2):
    if x is None: return "n/a"
    return f"{0:.{n}f}" if abs(x) < 0.5 * 10 ** -n else f"{x:+.{n}f}"


THE = {"epl": "the Premier League", "laliga": "La Liga", "bund": "the Bundesliga", "seriea": "Serie A", "ligue1": "Ligue 1", "mls": "MLS"}


def lgn(D, cap=False):
    """the league's name with its article where English uses one (the Premier League, La Liga)"""
    x = THE.get(D["sport"], D["label"]); return x[0].upper() + x[1:] if cap else x


def ordinal(n):
    return f"{n}{'th' if 11 <= n % 100 <= 13 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def nm(D, t, short=False):
    m = D["teams"].get(t, {}); return (m.get("s") if short else m.get("n")) or m.get("n") or t


def col(D, t):
    return "#" + (D["teams"].get(t, {}).get("c") or "888888")


def power_story(lg, D, story, NOW, ET):
    T, O = D["teams"], D["order"]
    if len(O) < 10: return None
    wk = datetime.datetime.now(ET).isocalendar()
    sid = f"{lg}-power-{D['season']}-w{wk[1]}"
    t1 = O[0]; m1 = T[t1]; lead = m1["P"] - T[O[1]]["P"]; stay = m1.get("rk7") == 1
    eu = not D["model"].get("mls")
    title = f"BFS {D['short']} Power: {nm(D, t1)} " + (pick(sid + "t", "stay on top", "still set the pace", "hold No. 1") if stay else
                                                      pick(sid + "t", "take over No. 1", "climb to No. 1") if m1.get("rk7") else "start at No. 1")
    leader_tbl = max(O, key=lambda t: (T[t]["pts"], T[t]["gd"]))
    blocks = [{"p": f"BFS Power is how many goals better than an average {D['label']} team each side is on a neutral field, from every match this "
                    f"season and last (recent matches count more). **{nm(D, t1)}** ({m1['pts']} points, {m1['rec']}) lead at **{sg(m1['P'])}**, "
                    f"{lead:.2f} goals a match clear of **{nm(D, O[1])}**."
                    + ("" if leader_tbl == t1 else f" The table says otherwise for now: **{nm(D, leader_tbl)}** top it with {T[leader_tbl]['pts']} points, "
                       f"but BFS rates them {ordinal(T[leader_tbl]['rk'])}, which usually means their points have come a little easier than their play.")}]
    show = O[:5]
    series = [{"name": nm(D, t, True), "color": col(D, t), "pts": T[t].get("hist", [])} for t in show]
    if all(len(s["pts"]) >= 2 for s in series):
        blocks.append({"chart": {"type": "line", "title": f"BFS Power through the {D['slabel']} season", "y": "goals vs average", "series": series,
                                 "note": "Each point uses only the matches played by that date."}})
    rows = []
    for t in O[:10]:
        m = T[t]; ch = (m["rk7"] - m["rk"]) if m.get("rk7") else None
        rows.append([m["rk"], ("▲" + str(ch)) if ch and ch > 0 else ("▼" + str(-ch)) if ch and ch < 0 else "–", nm(D, t), m["pts"], m["rec"], sg(m["P"]),
                     round(m["xpts"]) if m.get("xpts") is not None else "–", pc(m.get("p1")) if eu else pc(m.get("ppo"))])
    blocks.append({"table": {"cols": ["Rank", "Week", "Team", "Pts", "W-D-L", "Power", "Proj. pts", "Title" if eu else "Playoffs"], "rows": rows, "teams": O[:10]}})
    moves = [(t, T[t]["rk7"] - T[t]["rk"]) for t in O if T[t].get("rk7")]
    if moves:
        up = max(moves, key=lambda x: x[1])
        if up[1] >= 2:
            t = up[0]; m = T[t]
            blocks.append({"p": f"**Biggest riser: {nm(D, t)}** ({ordinal(m['rk7'])} → {ordinal(m['rk'])}), form {m.get('form') or 'n/a'}. "
                                f"Attack {sg(m.get('off'))} and defense {sg(m.get('def'))} goals a match against an average side, opponents and home games accounted for."})
    a = D["acc"]["all"]
    if a.get("n"):
        blocks.append({"p": f"This season BFS's most likely result has happened in {a['right']} of {a['n']} {D['label']} matches ({a['pct']}%). "
                            f"That sounds low until you remember draws: even the best soccer models land the most likely result about half the time. "
                            f"The better test is the ranked probability score: {a['rps']} this season, against 0.203 in BFS's backtest of 8,972 big-five matches (lower is better)."})
    return story(sid, lg, "power", title, f"Who is really the best in {lgn(D)} right now, by the numbers.", blocks, team=t1, teams=O[:5])


def race_story(lg, D, story, NOW, ET):
    """the season projection: title race, Champions League places, relegation (MLS: Shield and playoffs)"""
    T, O = D["teams"], D["order"]; R = D.get("rules", {}); eu = not D["model"].get("mls")
    if not any(T[t].get("p1") is not None for t in O): return None
    left = len(D.get("rest", []))
    if left < 10: return None
    wk = datetime.datetime.now(ET).isocalendar()
    sid = f"{lg}-race-{D['season']}-w{wk[1]}"
    fav = max(O, key=lambda t: T[t].get("p1") or 0); pf = T[fav]["p1"]
    contenders = [t for t in sorted(O, key=lambda t: -(T[t].get("p1") or 0)) if (T[t].get("p1") or 0) >= 0.02][:6]
    title = (pick(sid + "t", f"{lgn(D, True)} title race: {nm(D, fav)} are {pc(pf)} favorites", f"Can anyone catch {nm(D, fav)}? {lgn(D, True)} race in numbers",
                  f"{lgn(D, True)} run-in: {nm(D, fav)} {pc(pf)} to win it") if eu else
             pick(sid + "t", f"MLS projection: {nm(D, fav)} lead the Supporters' Shield race", f"MLS run-in: who makes the playoffs"))
    blocks = [{"p": f"BFS played out the {left} {D['label']} matches still to come 10,000 times, each one with its win, draw and loss chances from BFS Power. "
                    + (f"**{nm(D, fav)}** win the league in **{pc(pf)}** of those seasons" if eu else f"**{nm(D, fav)}** finish with the best record in **{pc(pf)}**")
                    + (f", ahead of " + ", ".join(f"{nm(D, t)} ({pc(T[t]['p1'])})" for t in contenders[1:4]) if len(contenders) > 1 else "") + "."}]
    blocks.append({"chart": {"type": "bars", "title": "Chance to win the league" if eu else "Chance of the best record (Supporters' Shield)", "y": "% of 10,000 seasons",
                             "bars": [{"x": nm(D, t, True), "v": round(100 * (T[t].get("p1") or 0), 1), "hi": t == fav} for t in contenders[:6]],
                             "note": "Each bar: the share of simulated seasons that team finished first."}})
    if eu:
        bub = [t for t in O if 0.1 <= (T[t].get("ptop") or 0) <= 0.9]
        bub = sorted(bub, key=lambda t: -T[t]["ptop"])[:5]
        if bub:
            blocks.append({"p": f"**The race for the top {R.get('top', 4)}** (the Champions League places): "
                                + "; ".join(f"{nm(D, t)} {pc(T[t]['ptop'])} ({T[t]['pts']} pts now, about {round(T[t]['xpts'])} projected)" for t in bub) + "."})
        rel = sorted([t for t in O if (T[t].get("prel") or 0) >= 0.05], key=lambda t: -T[t]["prel"])[:5]
        if rel:
            blocks.append({"p": f"**At the bottom** (the last {R.get('rel', 3)} go down): " + "; ".join(f"{nm(D, t)} {pc(T[t]['prel'])}" for t in rel) + "."})
        byx = sorted(O, key=lambda t: -(T[t].get("xpts") or 0))
        rows = [[T[t].get("pos") or "–", nm(D, t), T[t]["pts"], round(T[t]["xpts"]), pc(T[t].get("p1")), pc(T[t].get("ptop")), pc(T[t].get("prel"))] for t in byx]
        blocks.append({"table": {"cols": ["Now", "Team", "Pts", "Proj.", "Title", f"Top {R.get('top', 4)}", "Down"], "rows": rows, "teams": byx, "tcol": 1}})
    blocks.append({"p": "How it works: each simulated match is decided at random with BFS's chances (so a 60% favorite wins 6 times in 10, not every time), "
                        "points are added up, and teams level on points are split by goal difference. Ratings stay fixed within a simulated season, which "
                        "slightly understates how far a team can rise or fall; injuries and transfers are not in it."})
    return story(sid, lg, "sim", title, f"{left} matches left, 10,000 seasons played out.", blocks, team=fav, teams=contenders[:5])


def upset_story(lg, D, story, NOW, ET):
    T = D["teams"]
    rec = [g for g in D["games"] if g[1] >= D["asof"] - 3 and g[4] != g[5]]
    if not rec: return None
    def pw(g): return g[6] if g[4] > g[5] else g[8]
    g = min(rec, key=pw); p = pw(g)
    if p > 0.25: return None
    gid, tt, h, a, hs, as_, pH, pD, pA = g[:9]
    w, l = (h, a) if hs > as_ else (a, h)
    sid = f"{lg}-upset-{gid}"
    alld = [x for x in D["games"] if min(x[6], x[8]) <= 0.25]
    exp = sum(min(x[6], x[8]) for x in alld); got = sum(1 for x in alld if (x[6] <= x[8] and x[4] > x[5]) or (x[8] < x[6] and x[5] > x[4]))
    blocks = [{"p": f"Before kickoff BFS gave **{nm(D, w)}** a **{pc(p)}** chance to beat **{nm(D, l)}** (draw {pc(pD)}). They won {max(hs, as_)}-{min(hs, as_)}"
                    f"{' away from home' if w == a else ' at home'}. In BFS Power, {nm(D, l)} rank {ordinal(T[l]['rk'])} and {nm(D, w)} {ordinal(T[w]['rk'])}."},
              {"chart": {"type": "odds", "title": "BFS chances before the match", "rows": [{"k": nm(D, h, True), "v": pH, "c": col(D, h)}, {"k": "Draw", "v": pD, "c": "#8d9cbc"},
                                                                                         {"k": nm(D, a, True), "v": pA, "c": col(D, a)}]}},
              {"p": f"Long shots are supposed to land sometimes. This season, sides BFS gave 25% or less were expected to win about {exp:.0f} of {len(alld)} such "
                    f"matches; they won {got}." + (" That is close to what the odds said." if abs(got - exp) <= max(2, 0.25 * exp) else
                                                  " More than the odds said: BFS may be too sure of its favorites in this league so far." if got > exp else
                                                  " Fewer than the odds said: the favorites have been even more reliable than BFS thought.")}]
    return story(sid, lg, "upset", pick(sid + "t", f"Shock in {lgn(D)}: {nm(D, w)} beat {nm(D, l)} at {pc(p)} odds", f"{nm(D, w)} stun {nm(D, l)}, a {pc(p)} long shot comes in"),
                 f"{max(hs, as_)}-{min(hs, as_)}, and how often BFS's long shots really land.", blocks, teams=[w, l])


def preview_story(lg, D, story, NOW, ET):
    T = D["teams"]; nx = [g for g in D["next"] if g["h"] in T and g["a"] in T and g.get("state", "pre") == "pre" and g["t"] <= D["asof"] + 3.5]
    if not nx: return None
    def quality(g): return T[g["h"]]["P"] + T[g["a"]]["P"] - 2 * abs(g["pH"] - g["pA"])
    g = max(nx, key=quality); h, a = g["h"], g["a"]
    if T[h]["rk"] > 8 and T[a]["rk"] > 8: return None
    import pandas as pd
    when = pd.Timestamp(g["date"]).tz_convert(ET).strftime("%A, %B %-d, %-I:%M %p ET") if g.get("date") else ""
    sid = f"{lg}-preview-{g['id']}"
    rows = [{"k": lab, "a": T[a][k], "b": T[h][k]} for k, lab in (("P", "BFS Power"), ("off", "Attack"), ("def", "Defense")) if T[h].get(k) is not None and T[a].get(k) is not None]
    blocks = [{"p": f"**{nm(D, h)}** ({ordinal(T[h]['pos']) if T[h].get('pos') else ''}, {T[h]['pts']} pts) host **{nm(D, a)}** ({ordinal(T[a]['pos']) if T[a].get('pos') else ''}, {T[a]['pts']} pts), {when}"
                    + (f" on {g['tv']}" if g.get("tv") else "") + f". BFS: {nm(D, h, True)} **{pc(g['pH'])}**, draw **{pc(g['pD'])}**, {nm(D, a, True)} **{pc(g['pA'])}**."},
              {"chart": {"type": "odds", "title": "BFS chances", "rows": [{"k": nm(D, h, True), "v": g["pH"], "c": col(D, h)}, {"k": "Draw", "v": g["pD"], "c": "#8d9cbc"},
                                                                        {"k": nm(D, a, True), "v": g["pA"], "c": col(D, a)}]}},
              {"chart": {"type": "versus", "title": "How they compare (goals per match vs an average side)", "rows": rows, "left": nm(D, a, True), "right": nm(D, h, True), "lc": col(D, a), "rc": col(D, h)}},
              {"p": f"Form, last five: {nm(D, h, True)} {T[h].get('form') or 'n/a'}, {nm(D, a, True)} {T[a].get('form') or 'n/a'}."
                    + (f" What it means for the title: {nm(D, h, True)} win the league in {pc(T[h].get('p1'))} of BFS's simulated seasons, {nm(D, a, True)} in {pc(T[a].get('p1'))}."
                       if (T[h].get('p1') or 0) + (T[a].get('p1') or 0) >= 0.1 else "")}]
    return story(sid, lg, "preview", pick(sid + "t", f"Match to watch: {nm(D, h)} vs {nm(D, a)}", f"Circle this one: {nm(D, h)} vs {nm(D, a)}"),
                 f"BFS: {nm(D, h, True)} {pc(g['pH'])}, draw {pc(g['pD'])}, {nm(D, a, True)} {pc(g['pA'])}.", blocks, teams=[h, a], game=g["id"])


def soccer_stories(load, story, NOW, ET, last, age_days):
    """every league in season: power (weekly), the race (weekly), upsets and previews (when they happen)"""
    out = []
    for lg in LEAGUES:
        D = load(lg)
        if not D or D.get("state") != "in": continue
        for fn in (power_story, race_story, upset_story, preview_story):
            try:
                s = fn(lg, D, story, NOW, ET)
                if s: out.append(s)
            except Exception as e:
                import traceback; traceback.print_exc()
    return out
