"""More BFS story kinds: the models that make the analysis deeper than standings and streaks. Each one is computed from
the same data the rankings use and only runs when it has something to say (enough games, a real change, a week with
betting lines); stories.py decides when each is worth publishing.

  sim     season projection: every remaining game simulated 10,000 times with BFS's win chances
  calib   are BFS's odds honest? predicted chance vs how often it happened (a reliability chart)
  quad    offense vs defense: what kind of good each team is
  home    home and road: the league's home edge and the teams with real splits (with a significance test)
  turn    turning point: the team whose season changed most, where it changed, and how sure we can be
  sched   the road ahead: remaining schedule strength, in wins
  market  NFL: where this week's betting lines moved away from BFS Power
  conf    college: conference strength
  corr    what wins this season: which box-score factors line up with winning
"""
import math, hashlib, datetime
import numpy as np, pandas as pd

UNIT = {"nba": "points", "wnba": "points", "nhl": "goals", "mlb": "runs", "ncaam": "points", "ncaaf": "points", "nfl": "points"}
LEAGUE = {"nba": "NBA", "wnba": "WNBA", "nhl": "NHL", "mlb": "MLB", "ncaam": "college basketball", "ncaaf": "college football", "nfl": "NFL"}
SEASON_GAMES = {"nba": 82, "wnba": 44, "nhl": 84, "mlb": 162, "nfl": 17, "ncaaf": 12, "ncaam": 31}


def LG(sport, D):
    """the league's name inside a sentence: NBA, college basketball"""
    return {"ncaam": "college basketball", "ncaaf": "college football"}.get(sport, D["label"])


def THE(sport, D):
    return LG(sport, D) if sport in ("ncaam", "ncaaf") else "the " + D["label"]


def POSS(sport, D):
    return LG(sport, D) + "'s" if sport in ("ncaam", "ncaaf") else "the " + D["label"] + "'s"


def cap(x):
    return x[:1].upper() + x[1:]


EDGE = {"nba": "home-court", "wnba": "home-court", "ncaam": "home-court", "nhl": "home-ice", "nfl": "home-field", "ncaaf": "home-field", "mlb": "home-field"}


def pick(key, *opts):
    """the same choice every time for the same story and slot (so an updated story keeps its wording), different
    choices across stories (so they do not all read alike)"""
    h = int(hashlib.md5(key.encode()).hexdigest()[:8], 16)
    return opts[h % len(opts)]


def rnd(x, n=1):
    k = 10 ** n
    return math.copysign(math.floor(abs(x) * k + 0.5 + 1e-9) / k, x)


def f1(x, n=1):
    if x is None: return "n/a"
    r = rnd(x, n)
    return f"{r:+.{n}f}" if r != 0 else f"{0:.{n}f}"


def pct(x, n=0):
    return f"{rnd(100 * x, n):.{n}f}%"


def nm(D, t, short=True):
    m = D["teams"].get(t)
    if not m: return "a lower-division team" if D.get("sport") in ("ncaaf", "ncaam") else str(t)
    return (m.get("s") if short else m.get("n")) or m.get("n") or m.get("ab") or str(t)


def col(D, t):
    return "#" + ((D["teams"].get(t) or {}).get("c") or "888888")


def the(sport):
    return "" if sport in ("ncaam", "ncaaf") else "the "


def phase(sport, D):
    """how far into the regular season we are, 0 to 1"""
    T = D["teams"]; gp = np.mean([T[t].get("gp", 0) for t in D["order"]]) if D["order"] else 0
    rest = D.get("rest") or []
    if rest:
        left = 2 * len(rest) / max(len(D["order"]), 1)
        return float(gp / max(gp + left, 1))
    return float(min(1.0, gp / SEASON_GAMES[sport]))


def winp(M, Ph, Pa, neutral):
    z = M["s"] * (Ph - Pa + (0 if neutral else M["hfa"])) + M["d"]
    return 1 / (1 + math.exp(-z))


def margins(D, t):
    out = []
    for gid, tt, h, a, hs, as_, p, post, neu in D["games"]:
        if t not in (h, a) or hs is None or as_ is None: continue
        mine = h == t
        out.append({"t": tt, "m": (hs - as_) if mine else (as_ - hs), "home": mine and not neu, "neu": bool(neu), "opp": a if mine else h, "id": gid})
    return out


def day(t):
    return (pd.Timestamp("2000-01-01", tz="UTC") + pd.Timedelta(days=float(t))).tz_convert("America/New_York")


# ------------------------------------------------------------------------------------------------ season simulation
def sim_story(sport, D, story, now):
    rest = D.get("rest") or []; T = D["teams"]; M = D["model"]; order = D["order"]
    ph = phase(sport, D)
    if len(rest) < 20 or ph < 0.12 or ph > 0.97: return None
    idx = {t: i for i, t in enumerate(order)}; n = len(order)
    G = [(h, a, neu) for _, h, a, neu in rest if h in idx and a in idx]
    p = np.array([winp(M, T[h]["P"], T[a]["P"], neu) for h, a, neu in G])
    hi = np.array([idx[h] for h, _, _ in G]); ai = np.array([idx[a] for _, a, _ in G])
    base = np.array([T[t]["w"] + 0.5 * T[t].get("t", 0) for t in order], float)
    N = 10000; rng = np.random.default_rng(12345); W = np.zeros((N, n))
    for c0 in range(0, N, 2000):
        U = rng.random((min(2000, N - c0), len(G))) < p          # True = home team wins
        Wc = np.zeros((U.shape[0], n))
        np.add.at(Wc.T, hi, U.T); np.add.at(Wc.T, ai, (~U).T)
        W[c0:c0 + U.shape[0]] = Wc
    W += base
    left = np.zeros(n); np.add.at(left, hi, 1); np.add.at(left, ai, 1)
    tot = np.array([T[t]["gp"] for t in order]) + left
    q10, q50, q90 = np.percentile(W, [10, 50, 90], axis=0); mean = W.mean(axis=0)
    mx = W.max(axis=1, keepdims=True); best = ((W == mx) / (W == mx).sum(axis=1, keepdims=True)).sum(axis=0) / N
    fav = int(np.argmax(best)); second = int(np.argsort(-best)[1])
    top = np.argsort(-mean)[: (12 if n > 16 else n)]
    rows = [{"k": nm(D, order[i]), "lo": float(q10[i]), "mid": float(q50[i]), "hi": float(q90[i]), "cur": float(base[i]), "c": col(D, order[i])} for i in top]
    # who the projection likes more than the standings do: projected final win% minus current win%
    gp_ = np.array([T[t]["gp"] for t in order]); cur_pct = base / np.maximum(gp_, 1); rest_pct = (mean - base) / np.maximum(left, 1)
    ch = np.where(left >= 5, rest_pct - cur_pct, 0)
    ok_ = (gp_ >= 5) & (left >= 5)
    rk_cur = np.argsort(np.argsort(-cur_pct)); ext = (rk_cur < 2) | (rk_cur >= n - 2)        # the very best and worst records regress anyway: not news
    up = int(np.argmax(np.where(ok_ & ~ext, ch, -9))); dn = int(np.argmin(np.where(ok_ & ~ext, ch, 9)))
    if up == fav: ch[up] = 0
    if dn == fav: ch[dn] = 0
    sid = f"{sport}-sim-{D['season']}-w{now.isocalendar()[1]}"
    u = "wins"; lab = LG(sport, D)
    lead_opts = (f"With {int(round(np.mean(left)))} games left for the average team, BFS played out the rest of the {lab} season 10,000 times.",
                 f"How does this end? BFS ran every remaining {lab} game 10,000 times to find out.",
                 f"There are {len(G)} {lab} games left. BFS simulated all of them, 10,000 times over.")
    th0 = the(sport)
    blocks = [{"p": pick(sid + "l", *lead_opts) + f" Each game's winner is drawn from BFS's win chance for it (BFS Power, home edge included), so a 70% favorite wins about 7 times in 10, not every time."},
              {"chart": {"type": "range", "title": f"Projected final wins, {D['slabel']}", "rows": rows, "d": 0,
                         "note": "Dot: the middle projection. Bar: the middle 80% of simulations. Black tick: wins so far."}},
              {"p": f"{th0.capitalize()}**{nm(D, order[fav], False)}** finish with the best record in **{pct(best[fav])}** of simulations, "
                    + (f"well clear of {th0}{nm(D, order[second], False)} ({pct(best[second])})." if best[fav] - best[second] > .2 else f"with {th0}{nm(D, order[second], False)} close behind ({pct(best[second])}).")
                    + f" Their middle projection is {q50[fav]:.0f} wins (80% range {q10[fav]:.0f} to {q90[fav]:.0f})."}]
    th = the(sport)
    if ch[up] > 0.12:
        tu = order[up]
        blocks.append({"p": f"Better than their record says: {th}**{nm(D, tu, False)}** ({T[tu]['rec']}) have won {pct(cur_pct[up])} of their games, but BFS expects them to win **{pct(rest_pct[up])}** of the {int(left[up])} left. "
                            f"BFS Power rates them {f1(T[tu]['P'])} {UNIT[sport]} against an average team, " + ("which is better than their record." if T[tu]["P"] > 0 else "not good, but better than that record.")})
    if ch[dn] < -0.12:
        td = order[dn]
        blocks.append({"p": f"Worse than their record says: {th}**{nm(D, td, False)}** ({T[td]['rec']}) have won {pct(cur_pct[dn])} so far; BFS expects **{pct(rest_pct[dn])}** the rest of the way. "
                            + pick(sid + "dn", "The record has been kinder than the play.", "Some of those wins were closer than the standings let on.", "Expect the record to drift toward the ratings.")})
    tbl = [[i + 1, nm(D, order[j], False), T[order[j]]["rec"], f"{q50[j]:.0f}", f"{q10[j]:.0f}-{q90[j]:.0f}", pct(best[j], 1)] for i, j in enumerate(top)]
    blocks.append({"table": {"cols": ["#", "Team", "Now", "Proj. wins", "80% range", "Best record"], "rows": tbl, "teams": [order[j] for j in top], "tcol": 1, "hm": [4]}})
    blocks.append({"p": "Fine print: the simulation assumes every team stays as good as BFS rates it today, so it will not see injuries, trades or tanking coming; "
                        "the ranges are wider in real life. It is rerun every week."})
    title = pick(sid + "t", f"{cap(lab)} projection: {nm(D, order[fav])} are the team to catch", f"10,000 seasons later: who finishes on top in {THE(sport, D)}",
                 f"BFS simulates the rest of the {lab} season: {nm(D, order[fav])} lead the way")
    s = story(sid, sport, "sim", title, f"Every remaining game played out 10,000 times: projected wins and the best-record race.", blocks, teams=[order[j] for j in top[:6]], team=order[fav])
    s["score"] = 0.55 + 0.4 * ph
    return s


# ------------------------------------------------------------------------------------------------ calibration
def calib_story(sport, D, story, now):
    G = [(g[6], g[4] > g[5]) for g in D["games"] if g[6] is not None and g[4] is not None and g[4] != g[5]]
    need = 400 if sport in ("ncaam", "ncaaf") else 150
    if len(G) < need: return None
    pf = np.array([max(p, 1 - p) for p, _ in G]); y = np.array([(hw if p >= .5 else not hw) for p, hw in G], float)
    edges = [.5, .6, .7, .8, .9, 1.0001]; rows = []; worst = None
    for lo, hi_ in zip(edges, edges[1:]):
        m = (pf >= lo) & (pf < hi_)
        if m.sum() < 8: continue
        pr, ac, n = float(pf[m].mean()), float(y[m].mean()), int(m.sum())
        se = math.sqrt(pr * (1 - pr) / n); z = (ac - pr) / se if se else 0
        rows.append({"p": round(pr, 3), "y": round(ac, 3), "n": n, "z": z, "lo": lo, "hi": min(hi_, 1)})
        if worst is None or abs(z) > abs(worst["z"]): worst = rows[-1]
    if len(rows) < 3: return None
    ll = float(-np.mean(y * np.log(pf) + (1 - y) * np.log(1 - pf))); brier = float(np.mean((pf - y) ** 2))
    exp_w = float(pf.sum()); got = int(y.sum()); zt = (got - exp_w) / math.sqrt(float((pf * (1 - pf)).sum()))
    sid = f"{sport}-calib-{D['season']}-w{now.isocalendar()[1]}"
    honest = all(abs(r["z"]) < 2 for r in rows)
    lab = LG(sport, D)
    blocks = [{"p": pick(sid + "l", f"A forecast is only useful if its numbers mean what they say: when BFS gives a team 70%, that team should win about 70% of the time. So we checked every {lab} game this season.",
                         f"Every BFS pick comes with a number. Here is the audit: {len(G)} {lab} games this season, each one called before it started.",
                         f"It is easy to look smart picking favorites. The harder test is whether the percentages are right. {len(G)} {lab} games in, here is how BFS's are holding up.")},
              {"chart": {"type": "calib", "title": f"BFS's favorites: predicted vs actual, {D['slabel']}", "rows": [{"p": r["p"], "y": r["y"], "n": r["n"]} for r in rows],
                         "x": "BFS's chance for the favorite", "y": "how often the favorite won", "note": "On the dashed line, the chances were exactly right. Bigger dots = more games."}},
              {"p": f"BFS expected its favorites to win **{exp_w:.0f}** of these {len(G)} games; they won **{got}**. "
                    + " ".join(f"When BFS said {int(r['lo'] * 100)}–{int(round(r['hi'] * 100))}% (average {pct(r['p'])}), the favorite won {pct(r['y'])} of {r['n']}." for r in rows[:4])},
              {"p": (pick(sid + "v", "**Verdict: the odds are honest.**", "**Verdict: the numbers mean what they say.**") + " Every band is within normal random variation of its forecast (less than two standard errors off)."
                     + (f" Overall the favorites have won {exp_w - got:.0f} fewer games than expected, {abs(zt):.1f} standard errors short: a lean toward overconfidence worth watching, not yet a clear miss." if zt < -1.5 else
                        f" Overall the favorites have won {got - exp_w:.0f} more games than expected, so if anything BFS has been a little cautious." if zt > 1.5 else "")
                     if honest else f"**Verdict: mostly right, with one band off.** The {int(worst['lo'] * 100)}–{int(round(worst['hi'] * 100))}% band is {abs(worst['z']):.1f} standard errors "
                                    f"{'above' if worst['z'] > 0 else 'below'} its forecast, so BFS has been {'too cautious' if worst['z'] > 0 else 'too confident'} there so far; with {worst['n']} games that can still be chance.")
                    + f" Log loss this season: {ll:.3f} (a coin flip scores 0.693; lower is better). Brier score: {brier:.3f}."}]
    s = story(sid, sport, "calib", pick(sid + "t", f"Are BFS's {lab} odds honest? The season audit", f"Checking the math: how BFS's {lab} win chances have held up", f"{len(G)} {lab} games later, do BFS's percentages mean what they say?"),
              "Predicted chances against what actually happened, game by game.", blocks)
    s["score"] = 0.45
    return s


# ------------------------------------------------------------------------------------------------ offense vs defense
def quad_story(sport, D, story, now):
    T = D["teams"]; order = [t for t in D["order"] if T[t].get("off") is not None and T[t].get("def") is not None]
    if sport in ("ncaam", "ncaaf"): order = order[:60]
    if len(order) < 10 or phase(sport, D) < 0.12: return None
    u = UNIT[sport]; sid = f"{sport}-quad-{D['season']}-w{now.isocalendar()[1]}"
    both = sorted([t for t in order if T[t]["off"] > 0 and T[t]["def"] > 0], key=lambda t: -(T[t]["off"] + T[t]["def"]))[:3]
    offonly = sorted([t for t in order if T[t]["off"] > 0 and T[t]["def"] < 0], key=lambda t: -(T[t]["off"] - T[t]["def"]))[:2]
    defonly = sorted([t for t in order if T[t]["def"] > 0 and T[t]["off"] < 0], key=lambda t: -(T[t]["def"] - T[t]["off"]))[:2]
    hl = set(both + offonly + defonly + order[:3])
    pts = [{"x": round(T[t]["off"], 2), "y": round(T[t]["def"], 2), "label": T[t].get("ab") or nm(D, t), "hi": t in hl, "id": t} for t in order]
    r = float(np.corrcoef([T[t]["off"] for t in order], [T[t]["def"] for t in order])[0, 1])
    t1 = order[0]; share = T[t1]["off"] / (abs(T[t1]["off"]) + abs(T[t1]["def"])) if (abs(T[t1]["off"]) + abs(T[t1]["def"])) else .5
    blocks = [{"p": pick(sid + "l", f"There is more than one way to be good. BFS splits every {LG(sport, D)} team's scoring margin into offense ({u} scored vs an average team) and defense ({u} allowed, where + means fewer), adjusted for opponents and home games.",
                         f"Good teams are not all built alike. Here is every {LG(sport, D)} team by its offense and its defense, both measured against an average team and adjusted for who they played and where.",
                         f"Which teams win with offense, which with defense, and which do both? BFS rates each side of the ball separately, schedule and home games taken out.")},
              {"chart": {"type": "scatter", "title": f"Offense vs defense, {D['slabel']}", "x": f"offense ({u} per game vs average)", "y": f"defense ({u} kept off the board vs average)",
                         "pts": pts, "quad": ["Good at both", "Defense first", "Struggling", "Offense first"], "note": "Up and right is better on both sides. Highlighted: the teams named below."}}]
    if both: blocks.append({"p": "Good at both: " + "; ".join(f"**{nm(D, t, False)}** (offense {f1(T[t]['off'])}, defense {f1(T[t]['def'])})" for t in both) + "."})
    if offonly: blocks.append({"p": pick(sid + "o", "All offense: ", "Outscoring their problems: ", "Shootout specialists: ") + "; ".join(f"**{nm(D, t, False)}** ({f1(T[t]['off'])} on offense, {f1(T[t]['def'])} on defense)" for t in offonly) + "."})
    if defonly: blocks.append({"p": pick(sid + "d", "Winning ugly: ", "Defense first: ", "Grinders: ") + "; ".join(f"**{nm(D, t, False)}** ({f1(T[t]['def'])} on defense, {f1(T[t]['off'])} on offense)" for t in defonly) + "."})
    blocks.append({"p": f"The No. 1 team in BFS Power, {the(sport)}{nm(D, t1, False)}, gets about **{pct(share)}** of its edge from offense. Across the league, offense and defense ratings have a correlation of {r:.2f}: "
                        + ("good teams tend to be good at both." if r > .3 else "being good at one says little about the other." if r > -.2 else "teams that score a lot tend to give up a lot.")})
    s = story(sid, sport, "quad", pick(sid + "t", f"Offense or defense? How every {LG(sport, D)} contender is built", f"The shape of {THE(sport, D)}: offense vs defense for every team", f"Two ways to win: {POSS(sport, D)} offenses and defenses, mapped"),
              "Every team's offense and defense, adjusted for schedule and home games.", blocks, teams=list(hl)[:6], team=t1)
    s["score"] = 0.42
    return s


# ------------------------------------------------------------------------------------------------ home and road
def home_story(sport, D, story, now):
    T = D["teams"]; G = [g for g in D["games"] if g[4] is not None and not g[8]]
    if phase(sport, D) < 0.25 or len(G) < 100: return None
    hm = np.array([g[4] - g[5] for g in G], float); hw = float(np.mean([(g[4] > g[5]) + .5 * (g[4] == g[5]) for g in G]))
    rows = []
    for t in D["order"][: (80 if sport in ("ncaam", "ncaaf") else 40)]:
        M_ = margins(D, t); H = [x["m"] for x in M_ if x["home"]]; A = [x["m"] for x in M_ if not x["home"] and not x["neu"]]
        if len(H) < 6 or len(A) < 6: continue
        d = np.mean(H) - np.mean(A); se = math.sqrt(np.var(H, ddof=1) / len(H) + np.var(A, ddof=1) / len(A))
        rows.append((t, float(np.mean(H)), float(np.mean(A)), float(d), float(d / se) if se else 0, len(H), len(A)))
    if len(rows) < 8: return None
    rows.sort(key=lambda r: -r[3]); big = rows[:4]; rev = [r for r in rows[::-1][:2] if r[3] < 0]
    u = UNIT[sport]; sid = f"{sport}-home-{D['season']}-m{now.month}"
    real = [r for r in big if r[4] >= 2]
    blocks = [{"p": pick(sid + "l", f"Home teams have won **{pct(hw, 1)}** of {LG(sport, D)} games this season, by **{f1(hm.mean())} {u}** a game on average. BFS's model builds in a home edge of {f1(D['model']['hfa'], 2)} {u} on its Power scale.",
                         f"Is there really no place like home? This season home teams are winning {pct(hw, 1)} of {LG(sport, D)} games and outscoring visitors by {f1(hm.mean())} {u} a game; BFS's ratings assume a home edge of {f1(D['model']['hfa'], 2)} {u}.")},
              {"chart": {"type": "dumbbell", "title": "Scoring margin on the road vs at home", "unit": "", "legend": ["Road", "Home", ""],
                         "rows": [{"k": nm(D, r[0]), "a": round(r[2], 1), "b": round(r[1], 1), "good": "high"} for r in big + rev], "note": f"Average margin per game, {u}. Teams with the biggest home-road gaps."}},
              {"p": "Biggest home-road gaps: " + "; ".join(f"**{nm(D, r[0], False)}** ({f1(r[1])} at home in {r[5]} games, {f1(r[2])} on the road in {r[6]})" for r in big) + "."},
              {"p": (f"Is it real? A gap this size could also be schedule luck: who they happened to play where. We tested each gap against its own game-to-game noise: "
                     + ("; ".join(f"{nm(D, r[0])}: {r[4]:.1f} standard errors" for r in big) + ". ")
                     + (f"Only {', '.join(nm(D, r[0]) for r in real)} {'clears' if len(real) == 1 else 'clear'} the usual bar of two, so treat the rest as noise for now." if real and len(real) < len(big)
                        else "All of them clear the usual bar of two." if real else f"No team clears the usual bar of two, so these splits are as likely to be noise as a true {EDGE[sport]} effect."))}]
    if rev: blocks.append({"p": "Better on the road: " + "; ".join(f"**{nm(D, r[0], False)}** ({f1(r[2])} away vs {f1(r[1])} at home)" for r in rev) + ". Splits like this rarely last a whole season."})
    s = story(sid, sport, "home", pick(sid + "t", f"Home sweet home: the {LG(sport, D)} teams with real {EDGE[sport]} edges", f"{cap(LG(sport, D))} home and road splits: which ones are real?", f"Who plays best at home? A {LG(sport, D)} home-edge check"),
              f"Home teams win {pct(hw)} of the time. Which splits are real and which are noise.", blocks, teams=[r[0] for r in big])
    s["score"] = 0.38
    return s


# ------------------------------------------------------------------------------------------------ turning point
def turn_story(sport, D, story, now, BX=None, four=None, pdo=None, recent_teams=()):
    T = D["teams"]; u = UNIT[sport]; thr = {"nba": 6, "wnba": 6, "ncaam": 7, "nhl": 1.0, "mlb": 1.2, "nfl": 7, "ncaaf": 10}[sport]
    best = None
    for t in D["order"][: (60 if sport in ("ncaam", "ncaaf") else 32)]:
        if t in recent_teams: continue
        G = margins(D, t); m = np.array([x["m"] for x in G], float); n = len(m)
        if n < (14 if sport not in ("nfl", "ncaaf") else 9): continue
        lo, hi = (6, n - 5) if sport in ("nfl", "ncaaf") else (8, n - 8)
        for k in range(lo, hi + 1):
            a, b = m[:k], m[k:]
            se = math.sqrt(np.var(a, ddof=1) / len(a) + np.var(b, ddof=1) / len(b))
            if not se: continue
            tt = (b.mean() - a.mean()) / se
            oa = np.mean([T.get(x["opp"], {}).get("P", -3.0 if sport in ("ncaaf", "ncaam") else 0.0) for x in G[:k]]); ob = np.mean([T.get(x["opp"], {}).get("P", -3.0 if sport in ("ncaaf", "ncaam") else 0.0) for x in G[k:]])
            adj = (b.mean() - a.mean()) + (ob - oa)            # the change once easier or harder opponents are taken out
            if abs(adj) >= thr and abs(b.mean() - a.mean()) >= thr and (best is None or abs(tt) > abs(best[2])): best = (t, k, tt, a.mean(), b.mean(), G)
    if not best or abs(best[2]) < 3.0: return None
    t, k, tt, ma, mb, G = best; up = mb > ma; d0 = day(G[k]["t"]); n2 = len(G) - k
    sid = f"{sport}-turn-{t}-{d0.strftime('%Y%m%d')}"
    w2 = sum(x["m"] > 0 for x in G[k:]); l2 = sum(x["m"] < 0 for x in G[k:])
    blocks = [{"p": pick(sid + "l", f"Seasons turn. For {the(sport)}**{nm(D, t, False)}**, it turned on **{d0.strftime('%B %-d')}**.",
                         f"Every season has a moment where things change. {the(sport).capitalize()}**{nm(D, t, False)}** had theirs on {d0.strftime('%B %-d')}.",
                         f"Look at {poss(nm(D, t, False))} game log and one date jumps out: **{d0.strftime('%B %-d')}**.")
                    + f" In the {k} games before it they were {by(ma, u)}; in the {n2} since, they are {by(mb, u)} and {w2}-{l2}."},
              {"chart": {"type": "bars", "title": f"{nm(D, t)}: margin in every game this season", "y": f"{u} (won by +, lost by −)",
                         "bars": [{"x": day(x["t"]).strftime("%b %-d"), "v": x["m"], "hi": i >= k, "tip": f"{'vs' if x['home'] else 'at'} {nm(D, x['opp'])}"} for i, x in enumerate(G)],
                         "note": f"Highlighted: every game since {d0.strftime('%B %-d')}."}}]
    hist = T[t].get("hist") or []
    if len(hist) >= 3:
        blocks.append({"chart": {"type": "line", "title": f"{nm(D, t)}: BFS Power through the season", "y": f"{u} vs average",
                                 "series": [{"name": nm(D, t), "color": col(D, t), "pts": hist}], "mark": {"x": d0.strftime("%Y-%m-%d"), "label": "the turn"}}})
    opp_a = np.mean([T.get(x["opp"], {}).get("P", 0) for x in G[:k]]); opp_b = np.mean([T.get(x["opp"], {}).get("P", 0) for x in G[k:]])
    txt = (f"How sure can we be? We tested every possible split point in their season; this one separates the two stretches by **{abs(tt):.1f} standard errors**. "
           f"Random bounces produce a gap that big rarely, though with so many possible split points, some of it can still be chance. ")
    txt += (f"The schedule helped: the opponents since then average {f1(opp_b)} in BFS Power, against {f1(opp_a)} before. " if (opp_b < opp_a - 0.5 and up) or (opp_b > opp_a + 0.5 and not up)
            else f"It is not the schedule: the opponents since then average {f1(opp_b)} in BFS Power, against {f1(opp_a)} before. ")
    blocks.append({"p": txt})
    if BX is not None and four is not None and sport in ("nba", "ncaam", "wnba"):
        mine = BX[BX.team == str(t)]; ids_a = {str(x["id"]) for x in G[:k]}; ids_b = {str(x["id"]) for x in G[k:]}
        A_, B_ = mine[mine.gid.isin(ids_a)], mine[mine.gid.isin(ids_b)]
        if len(A_) >= 5 and len(B_) >= 4:
            fa, fb = four(A_), four(B_)
            keys = [("eFG%", "high"), ("TOV%", "low"), ("ORB%", "high"), ("FT/FGA", "high"), ("Opp eFG%", "low")]
            blocks.append({"chart": {"type": "dumbbell", "title": "What changed: the four factors before and after", "unit": "%", "legend": ["Before", "After", ""],
                                     "rows": [{"k": k_, "a": round(100 * fa[k_], 1), "b": round(100 * fb[k_], 1), "good": g_} for k_, g_ in keys]}})
            # judge each change against how much teams usually differ in that factor this season
            TF = [four(BX[BX.team == tm]) for tm in BX.team.unique()[:400]]
            sd = {k_: float(np.nanstd([f[k_] for f in TF])) or 1.0 for k_, _ in keys}
            ch = max(keys, key=lambda kg: abs(fb[kg[0]] - fa[kg[0]]) / sd[kg[0]])
            better = (fb[ch[0]] > fa[ch[0]]) == (ch[1] == "high")
            NAME = {"eFG%": "their shooting (eFG%)", "TOV%": "turnovers (TOV%)", "ORB%": "offensive rebounding (ORB%)", "FT/FGA": "free throws (FT/FGA)", "Opp eFG%": "their defense (opponents' eFG%)"}
            blocks.append({"p": f"The biggest change, measured against how much teams usually differ, is in **{NAME[ch[0]]}**: {pct(fa[ch[0]], 1)} before, {pct(fb[ch[0]], 1)} after, "
                                f"{abs(fb[ch[0]] - fa[ch[0]]) / sd[ch[0]]:.1f} times the normal team-to-team spread and a change for the {'better' if better else 'worse'}."})
    blocks.append({"p": f"BFS Power, which weights recent games more, has them {f1(T[t]['P'])} ({ordinal(T[t]['rk'])} in the {D['label'] if sport not in ('ncaam', 'ncaaf') else 'country'}). "
                        + (pick(sid + "v", "If the new version is the real one, they are a different team than their season numbers say.", "Keep an eye on them: the season averages have not caught up yet.") if up else
                           pick(sid + "v", "If this is who they are now, the season averages still flatter them.", "The question now is whether they can find the old version again."))})
    title = pick(sid + "t", f"The day {poss(nm(D, t, False))} season turned", f"When it changed for {the(sport)}{nm(D, t, False)}: {d0.strftime('%B %-d')}", f"{nm(D, t, False)}: a different team since {d0.strftime('%B %-d')}")
    s = story(sid, sport, "turn", title, f"{f1(mb - ma)} {u} a game better since {d0.strftime('%b %-d')}" if up else f"{f1(mb - ma)} {u} a game worse since {d0.strftime('%b %-d')}", blocks, team=t)
    s["score"] = 0.5 + min(.3, (abs(tt) - 3.0) * .1)
    return s


# ------------------------------------------------------------------------------------------------ schedule ahead
def sched_story(sport, D, story, now):
    rest = D.get("rest") or []; T = D["teams"]; M = D["model"]; ph = phase(sport, D)
    if len(rest) < 30 or ph < 0.15 or ph > 0.9: return None
    S = {}
    for _, h, a, neu in rest:
        for me, op, home in ((h, a, True), (a, h, False)):
            if me not in T or op not in T: continue
            p = winp(M, T[me]["P"], T[op]["P"], neu) if home else 1 - winp(M, T[op]["P"], T[me]["P"], neu)
            pav = winp(M, T[me]["P"], 0.0, neu) if home else 1 - winp(M, 0.0, T[me]["P"], neu)
            x = S.setdefault(me, {"n": 0, "opp": 0.0, "home": 0, "dw": 0.0}); x["n"] += 1; x["opp"] += T[op]["P"]; x["home"] += home; x["dw"] += p - pav
    L = [(t, x["opp"] / x["n"], x["home"] / x["n"], x["dw"], x["n"]) for t, x in S.items() if x["n"] >= 4]
    if len(L) < 10: return None
    L.sort(key=lambda r: r[3]); hard = L[:4]; easy = L[::-1][:4]
    u = UNIT[sport]; sid = f"{sport}-sched-{D['season']}-w{now.isocalendar()[1]}"
    blocks = [{"p": pick(sid + "l", f"Not all remaining schedules are equal. For every {LG(sport, D)} team, BFS averaged the Power of the opponents still to come and turned the difference into wins: how many more (or fewer) the team should expect than against a league-average slate with the same home games.",
                         f"The standings say where teams are. The schedule says where they are going. Here is the road ahead for every {LG(sport, D)} team, measured in wins.")},
              {"chart": {"type": "cbar", "title": "Wins gained or lost to the remaining schedule", "d": 1,
                         "rows": [{"k": nm(D, r[0]), "v": round(r[3], 2)} for r in sorted(easy + hard, key=lambda r: -r[3])],
                         "note": "Expected wins against the real opponents minus expected wins against average ones. Right of the line: an easier road."}},
              {"p": "Toughest roads: " + "; ".join(f"**{nm(D, r[0], False)}** ({r[4]} games left, opponents average {f1(r[1])}, {pct(r[2])} at home: {f1(r[3])} wins)" for r in hard) + "."},
              {"p": "Easiest roads: " + "; ".join(f"**{nm(D, r[0], False)}** ({r[4]} left, opponents {f1(r[1])}: {f1(r[3])} wins)" for r in easy) + ". "
                    + pick(sid + "c", "In a tight race, that can be the difference.", "Bank it now: schedules are one thing nobody can change.", "It will not decide everything, but it decides some of it.")}]
    s = story(sid, sport, "sched", pick(sid + "t", f"The road ahead: {POSS(sport, D)} toughest and easiest remaining schedules", f"{cap(LG(sport, D))} schedule check: who has it easy from here?", f"Strength of schedule, the rest of the way: {LG(sport, D)} edition"),
              "Remaining opponents' strength for every team, in wins.", blocks, teams=[r[0] for r in hard[:2] + easy[:2]])
    s["score"] = 0.42
    return s


# ------------------------------------------------------------------------------------------------ NFL: BFS Power vs this week's lines
def market_story(sport, D, story, now, vegas):
    if sport != "nfl" or not vegas: return None
    T = D["teams"]; M = D["model"]
    G = [g for g in D["next"] if g.get("spread") is not None and g["h"] in T and g["a"] in T and g.get("week")]
    if len(G) < 6: return None
    wk = min(g["week"] for g in G); G = [g for g in G if g["week"] == wk]
    rows = []
    for g in G:
        pb = winp(M, T[g["h"]]["P"], T[g["a"]]["P"], g.get("neu")); pm = 1 / (1 + math.exp(-(vegas[0] * g["spread"] + vegas[1])))
        rows.append((g, pb, pm, pm - pb))
    rows.sort(key=lambda r: -abs(r[3])); top = rows[:5]
    if abs(top[0][3]) < .07: return None
    sid = f"nfl-market-{D['season']}-w{wk}"
    def lab(g): return f"{nm(D, g['a'])} at {nm(D, g['h'])}" if not g.get("neu") else f"{nm(D, g['a'])} vs {nm(D, g['h'])}"
    def fav(g, p): return (nm(D, g["h"]), p) if p >= .5 else (nm(D, g["a"]), 1 - p)
    blocks = [{"p": pick(sid + "l", f"BFS Power is built from results (and from what the betting lines said about each team in past weeks). This week's lines know things the results do not yet: injuries, quarterback changes, matchups. When the two disagree, something is usually going on.",
                         f"Week {wk} lines are out. Most of them sit close to what BFS Power expects. A few do not, and those gaps are the most interesting games of the week.")},
              {"chart": {"type": "dumbbell", "title": f"Week {wk}: home team's win chance, BFS Power vs the betting line", "unit": "%", "legend": ["BFS Power", "The line", ""],
                         "rows": [{"k": lab(g), "a": round(100 * pb, 1), "b": round(100 * pm, 1), "good": "high"} for g, pb, pm, _ in top],
                         "note": "The line's chance comes from its point spread, using how spreads translated into wins in 2010-2018."}}]
    for g, pb, pm, d in top[:3]:
        f_b, p_b = fav(g, pb); f_m, p_m = fav(g, pm)
        blocks.append({"p": f"**{lab(g)}** (line: {nm(D, g['h']) if g['spread'] > 0 else nm(D, g['a'])} by {abs(g['spread']):g}): BFS Power makes {f_b} a {pct(p_b)} pick; the line makes {f_m} a {pct(p_m)} pick. "
                            + ("They disagree on the winner." if f_b != f_m else f"The market is {'more' if p_m > p_b else 'less'} confident by {abs(round(100 * (p_m - p_b)))} points.")})
    blocks.append({"p": "Which side to trust? Over the 2019–2025 seasons the line was the more accurate of the two, which is why BFS's own game picks follow it closely "
                        "(see How BFS NFL Power works). Treat these gaps as questions worth checking (who is hurt, who is starting), not as bets. For entertainment, 21+."})
    s = story(sid, sport, "market", pick(sid + "t", f"Week {wk}: where Vegas and BFS Power disagree", f"Week {wk} lines vs BFS Power: the games that do not add up", f"Reading the week {wk} lines: the biggest gaps from BFS Power"),
              "The games where this week's betting lines moved furthest from BFS's ratings, and what it might mean.", blocks, teams=[top[0][0]["h"], top[0][0]["a"]])
    s["score"] = 0.7
    return s


# ------------------------------------------------------------------------------------------------ college: conference strength
def conf_story(sport, D, story, now):
    if sport not in ("ncaam", "ncaaf"): return None
    T = D["teams"]; C = {}
    for t in D["order"]:
        c = T[t].get("conf")
        if c: C.setdefault(c, []).append(t)
    L = [(c, ts, float(np.mean([T[t]["P"] for t in ts]))) for c, ts in C.items() if len(ts) >= 6]
    if len(L) < 5 or phase(sport, D) < 0.25: return None
    L.sort(key=lambda r: -r[2]); top = L[:12]; u = UNIT[sport]
    sid = f"{sport}-conf-{D['season']}-w{now.isocalendar()[1]}"
    c1, c2 = top[0], top[1]
    deep = max(top[:6], key=lambda r: float(np.median([T[t]["P"] for t in r[1]])))
    rows = [{"k": c.replace(" Conference", ""), "lo": float(min(T[t]["P"] for t in ts)), "hi": float(max(T[t]["P"] for t in ts)), "mid": m, "c": "#7c8cff"} for c, ts, m in top]
    blocks = [{"p": pick(sid + "l", f"Every year the same argument: whose conference is best? BFS can settle part of it. Here is the average BFS Power of every {LEAGUE[sport]} conference: how many {u} better than an average team its members are on a neutral field.",
                         f"Conference bragging rights, by the numbers. BFS averaged the Power rating of every team in every {LEAGUE[sport]} conference.")},
              {"chart": {"type": "range", "title": f"Conference strength, {D['slabel']}", "rows": rows, "d": 1, "note": f"Dot: the conference average. Bar: from its weakest team to its best, in BFS Power ({u} vs an average team)."}},
              {"p": f"The **{c1[0]}** comes out on top at **{f1(c1[2])}**, {c1[2] - c2[2]:.1f} {u} ahead of the {c2[0]} ({f1(c2[2])}). Its best team is {nm(D, max(c1[1], key=lambda t: T[t]['P']), False)}. "
                    + (f"It is also the deepest, judged by its middle team (median {f1(float(np.median([T[t]['P'] for t in deep[1]])))})." if deep[0] == c1[0] else
                       f"The deepest, judged by its middle team, is the {deep[0]} (median {f1(float(np.median([T[t]['P'] for t in deep[1]])))}).")},
              {"p": "Averages hide the shape: a conference with two great teams and a long tail can look like one with ten decent ones. The bars show both ends."}]
    s = story(sid, sport, "conf", pick(sid + "t", f"Which {LEAGUE[sport]} conference is best? BFS ranks them", f"Conference power rankings: {LEAGUE[sport]} edition", f"{c1[0]} on top: {LEAGUE[sport]} conferences, ranked"),
              "Every conference's average BFS Power, and the spread from top to bottom.", blocks)
    s["score"] = 0.4
    return s


# ------------------------------------------------------------------------------------------------ what wins (box-score correlations)
def corr_story(sport, D, story, now, BX=None, four=None, pdo=None):
    if BX is None or phase(sport, D) < 0.25: return None
    T = D["teams"]; u = UNIT[sport]; teams = [t for t in D["order"] if T[t].get("mov") is not None]
    rows = []
    if sport in ("nba", "ncaam", "wnba"):
        teams = teams[: (120 if sport == "ncaam" else 30)]
        F = {t: four(BX[BX.team == str(t)]) for t in teams if (BX.team == str(t)).sum() >= 8}
        if len(F) < (12 if sport == "wnba" else 20): return None
        y = np.array([T[t]["mov"] for t in F])
        for k, lab, sign in (("eFG%", "Shooting (eFG%)", 1), ("Opp eFG%", "Opponents' shooting", 1), ("TOV%", "Turnovers per possession", 1), ("ORB%", "Offensive rebounding", 1),
                             ("FT/FGA", "Free throws per shot", 1), ("Opp 3P%", "Opponents' three-point %", 1)):
            x = np.array([F[t][k] for t in F]); m = ~np.isnan(x)
            if m.sum() < 15: continue
            r = float(np.corrcoef(x[m], y[m])[0, 1]); b = float(np.polyfit(100 * x[m], y[m], 1)[0])
            rows.append((lab, r, b, k))
    elif sport == "nhl":
        F = {t: pdo(BX[BX.team == str(t)]) for t in teams if (BX.team == str(t)).sum() >= 8}
        if len(F) < 20: return None
        y = np.array([T[t]["mov"] for t in F])
        for k, lab in (("Shot share", "Shot share"), ("SH%", "Shooting %"), ("SV%", "Save %"), ("PDO", "PDO (shooting % + save %)")):
            x = np.array([F[t][k] for t in F]); r = float(np.corrcoef(x, y)[0, 1]); b = float(np.polyfit(100 * x if k != "PDO" else x, y, 1)[0])
            rows.append((lab, r, b, k))
    else: return None
    if len(rows) < 3: return None
    rows.sort(key=lambda r: -abs(r[1])); top = rows[0]
    sid = f"{sport}-corr-{D['season']}-m{now.month}"
    LG = "college basketball" if sport == "ncaam" else D["label"]
    blocks = [{"p": pick(sid + "l", f"What actually separates winners from losers in {('the ' + LG) if sport != 'ncaam' else LG} this season? BFS lined up every team's box-score numbers against its scoring margin.",
                         f"Coaches talk about effort, identity and culture. The box scores talk about something more measurable. Here is what has tracked winning in {('the ' + LG) if sport != 'ncaam' else LG} so far this season.")},
              {"chart": {"type": "cbar", "title": f"How closely each factor tracks scoring margin, {D['slabel']}", "rows": [{"k": r[0], "v": round(r[1], 2)} for r in rows], "max": 1, "d": 2,
                         "note": "Correlation across teams: +1 means the better a team is at it, the bigger its margin, perfectly; 0 means no link; negative means the opposite."}},
              {"p": f"The strongest link is **{top[0].lower()}** (r = {top[1]:.2f}): each percentage point is worth about **{abs(top[2]):.1f} {u}** of margin a game across the league"
                    + (f" (higher is {'better' if top[2] > 0 else 'worse'})." if top[3] != "PDO" else ".")}]
    if sport in ("nba", "ncaam", "wnba"):
        blocks.append({"p": "Shooting topping the list is the usual story: it is the first of Dean Oliver's four factors for a reason. The order after it shifts a little season to season." if top[3] in ("eFG%", "Opp eFG%") else
                            f"That is a twist: shooting (Dean Oliver's first of four factors) usually leads this list, and this season {top[0].lower()} edges it. Worth watching whether it holds as the sample grows."})
    else:
        blocks.append({"p": "Shot share is the part teams control most; shooting and save percentages swing more from week to week. Over a full season, teams far from a PDO of 100 tend to drift back toward it."})
    s = story(sid, sport, "corr", pick(sid + "t", f"What wins in {('the ' + LG) if sport != 'ncaam' else LG} this season? The numbers behind the standings", f"The winning formula in {('the ' + LG) if sport != 'ncaam' else LG}, by the box score", f"What tracks winning in {('the ' + LG) if sport != 'ncaam' else LG} this season"),
              "Which box-score factors line up with winning this season, and by how much.", blocks)
    s["score"] = 0.38
    return s


# helpers shared with stories.py (filled in by it)
story = None


def by(m, u):
    return f"{'winning' if m >= 0 else 'losing'} by {abs(m):.1f} {u} a game"


def ordinal(n):
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def poss(name):
    return name + ("'" if name.endswith("s") else "'s")
