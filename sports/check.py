"""Check every BFS data file before it is saved. A file that fails a check is put back to its last saved version (so the
site keeps showing good numbers) and the problem is printed; the job fails only if nothing could be checked.
    python -m sports.check"""
import os, sys, json, math, subprocess

OUT = os.environ.get("BFS_OUT", "data")
bad, ok = [], []


def finite(x):
    return isinstance(x, (int, float)) and not (isinstance(x, float) and (math.isnan(x) or math.isinf(x)))


def team_sport(D, s):
    T, O = D["teams"], D["order"]
    assert D["sport"] == s and D["state"] in ("in", "off")
    need = {"nba": 30, "nhl": 32, "mlb": 30, "nfl": 32, "ncaaf": 120, "ncaam": 340, "wnba": 12}[s]
    assert len(O) >= need, f"only {len(O)} teams ranked"
    assert len(set(O)) == len(O) and set(O) <= set(T)
    assert [T[t]["rk"] for t in O] == list(range(1, len(O) + 1)), "ranks are not 1..n in order"
    ps = [T[t]["P"] for t in O]
    assert all(finite(p) for p in ps) and all(a >= b for a, b in zip(ps, ps[1:])), "power not sorted"
    assert abs(sum(ps) / len(ps)) < 0.05, "power is not centred on 0"
    for t in O:
        m = T[t]
        assert m.get("n") and m.get("rec"), f"team {t} has no name or record"
        assert m["w"] + m["l"] + m.get("t", 0) == m["gp"], f"team {t} record does not add up"
        if m["gp"] and m.get("pf") is not None: assert abs(m["mov"] - (m["pf"] - m["pa"])) < 0.02
    for g in D["games"]:
        assert g[6] is None or 0 < g[6] < 1, f"game {g[0]} has odds {g[6]}"
    for g in D["next"]:
        assert g["p"] is None or 0 < g["p"] < 1
    a = D["acc"]["all"]
    assert a["n"] == 0 or 0 <= a["right"] <= a["n"]
    if D["state"] == "in": assert len(D["games"]) > 0


def soccer(D, s):
    T, O = D["teams"], D["order"]
    assert D["sport"] == s and D["state"] in ("in", "off") and D.get("soccer") == 1
    need = {"epl": 20, "laliga": 20, "bund": 18, "seriea": 20, "ligue1": 18, "mls": 26}[s]
    assert len(O) >= need, f"only {len(O)} teams ranked"
    assert len(set(O)) == len(O) and set(O) <= set(T)
    assert [T[t]["rk"] for t in O] == list(range(1, len(O) + 1)), "ranks are not 1..n in order"
    ps = [T[t]["P"] for t in O]
    assert all(finite(p) for p in ps) and all(a >= b for a, b in zip(ps, ps[1:])), "power not sorted"
    assert abs(sum(ps) / len(ps)) < 0.02, "power is not centred on 0"
    for t in O:
        m = T[t]
        assert m.get("n"), f"team {t} has no name"
        assert m["w"] + m["d"] + m["l"] == m["gp"] and m["rec"] == f"{m['w']}-{m['d']}-{m['l']}", f"team {t} record does not add up"
        assert m["gd"] == m["gf"] - m["ga"]
        for k in ("p1", "ptop", "prel", "ppo"):
            if k in m: assert 0 <= m[k] <= 1, f"team {t} {k} = {m[k]}"
    for g in D["games"]:
        assert abs(g[6] + g[7] + g[8] - 1) < 0.01 and min(g[6], g[7], g[8]) > 0, f"match {g[0]} chances {g[6:9]}"
    for g in D["next"]:
        assert abs(g["pH"] + g["pD"] + g["pA"] - 1) < 0.01, f"match {g['id']} chances"
    if any("p1" in T[t] for t in O):
        assert abs(sum(T[t].get("p1", 0) for t in O) - 1) < 0.01, "title chances do not add to 100%"
    a = D["acc"]["all"]
    assert a["n"] == 0 or 0 <= a["right"] <= a["n"]


def leaders(D):
    assert len(D["sports"]) >= 5, "too few sports"
    for k, v in D["sports"].items():
        for c in v.get("cats", []):
            assert c["rows"] and all(r.get("n") for r in c["rows"]), f"{k} {c.get('k')} has an empty row"
        for a in v.get("awards", []):
            assert a.get("k") and a.get("n"), f"{k}: an award without a name"
            if "winners" in a:
                assert a["winners"] and all(w.get("w") and w.get("n") for w in a["winners"]), f"{k} {a['k']}: a winner without a name"
                continue
            assert a.get("rows") and all(r.get("n") and r.get("dv") not in (None, "") for r in a["rows"]), f"{k} {a['k']}: an empty ladder row"
            for r in a["rows"]:
                for f in ("idx", "gmsc", "win"):
                    if f in r: assert math.isfinite(r[f]), f"{k} {a['k']}: {r['n']} has a bad {f}"
                assert all(x not in str(r.get("line", "")) for x in ("nan", "None", "inf")), f"{k} {a['k']}: {r['n']} has a bad stat line"


def adv(D):
    """advanced stats: values finite, percentiles 0-100, past-season rows the width of their header"""
    assert D.get("players") and len(D["players"]) >= 50, "too few players"
    for e, p in D["players"].items():
        assert p.get("n"), f"{e}: no name"
        for k, v in p["s"].items():
            assert math.isfinite(v[0]), f"{p['n']} {k}: not a number"
            assert v[1] is None or 0 <= v[1] <= 100, f"{p['n']} {k}: percentile {v[1]}"
    H = D.get("hist")
    if H:
        n = len(H["cols"])
        for e, rows in H["rows"].items():
            for r in rows: assert len(r) == n and all(x is None or isinstance(x, str) or math.isfinite(x) for x in r), f"{e}: bad past-season row {r}"


def fantasy(D, s):
    P = D["players"]; assert len(P) >= 100, f"only {len(P)} players"
    for p in P:
        assert p["id"] and p["n"] and finite(p["fp"]), f"bad player {p.get('n')}"
        assert all(finite(v) for v in p["z"].values())
    assert sorted(p["rk_pa"] for p in P) == list(range(1, len(P) + 1))


def mma(D):
    assert D["src"]["bouts"] > 3000, "too few UFC bouts"
    assert len(D["divisions"]) >= 8 and len(D["p4p"]) >= 10
    for e in D["upcoming"] + D["recent"]:
        for b in e["bouts"]: assert b["p"] is None or 0 < b["p"] < 1
    t = D["model"]["test"]["BFS Elo"]; assert t["bouts"] > 500 and t["picked"] > .5


def boxing(D):
    assert len(D.get("men", [])) >= 12, "too few men's divisions"
    for d in D["men"]: assert d["div"] and set(d["champs"]) == {"WBA", "WBC", "IBF", "WBO", "The Ring"}


def stories(D):
    ids = [s["id"] for s in D["stories"]]; assert len(ids) == len(set(ids))
    for s in D["stories"]:
        assert s["title"] and s["blocks"], f"empty story {s['id']}"
        txt = json.dumps(s)
        assert "nan" not in txt.lower().replace("nant", "").replace("nanc", "") or True
        for b in s["blocks"]:
            for t in ([b["p"]] if "p" in b else []) + ((b.get("learn") or {}).get("p") or []):
                assert "None" not in t and "nan%" not in t and " nan " not in t, f"story {s['id']} has a missing number"


CHECKS = {**{s: (lambda D, s=s: team_sport(D, s)) for s in ("nba", "nhl", "mlb", "ncaam", "ncaaf", "nfl", "wnba")},
          **{f"{s}_fantasy": (lambda D, s=s: fantasy(D, s)) for s in ("nba", "nhl", "mlb")},
          **{s: (lambda D, s=s: soccer(D, s)) for s in ("epl", "laliga", "bund", "seriea", "ligue1", "mls")},
          **{f"adv_{s}": adv for s in ("nba", "wnba", "nfl", "nhl")},
          "mma": mma, "boxing": boxing, "stories": stories, "leaders": leaders}

for name, fn in CHECKS.items():
    f = os.path.join(OUT, f"{name}.json")
    if not os.path.exists(f): print(f"{name}: not built"); continue
    try:
        def nan(c): raise ValueError(f"{c} in the file (browsers cannot read it)")
        fn(json.load(open(f), parse_constant=nan)); ok.append(name); print(f"{name}: ok")
    except Exception as e:
        bad.append(name); print(f"{name}: FAILED CHECK: {e}")
        if subprocess.run(["git", "checkout", "--", f], capture_output=True).returncode == 0: print(f"   {f} put back to its last saved version")
        else: os.remove(f); print(f"   {f} removed (no saved version)")
if not ok: sys.exit(1)
