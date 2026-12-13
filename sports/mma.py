"""BFS MMA: UFC fighter ratings, division rankings, upcoming cards with BFS win chances, recent results.

Data: ESPN's public UFC scoreboards (every event since 2010, one request per year; finished years are cached).
Rating: an Elo rating for every fighter, built bout by bout in date order (a fighter's first UFC bout starts at 1500):
    expected = 1 / (1 + 10^(-(R_a - R_b) / 400))
    R_a += K * m * (result - expected),  m = finish bonus for a KO/TKO or submission win (judges' decisions m = 1),
    K is larger for a fighter's first few UFC bouts (new fighters are less known), shrinking as they fight more.
K, the finish bonus and the newcomer boost are chosen on 2014-2020 bouts only and scored on 2021 onward (never used
to choose them), against two simple baselines: a coin flip and "the fighter with the better UFC record so far wins".
The win chance shown is P = 1 / (1 + 10^(-s * (R_a - R_b) / 400)) with s fit on the training bouts.
    python -m sports.mma
"""
import os, sys, json, math, time, datetime
import numpy as np
from . import sources as S

OUT = os.environ.get("BFS_OUT", "data")
CACHE = os.environ.get("BFS_CACHE", ".cache/sdv")
FIRST = 2010
URL = S.SITE + "mma/{lg}/scoreboard?dates={y}&limit=1000"


def parse_year(d):
    bouts, events = [], []
    for e in d.get("events", []) or []:
        ev = {"id": str(e.get("id")), "name": e.get("name"), "date": e.get("date"), "done": bool(((e.get("status") or {}).get("type") or {}).get("completed")),
              "venue": ((e.get("venues") or [{}])[0] or {}).get("fullName"), "city": (((e.get("venues") or [{}])[0] or {}).get("address") or {}).get("city")}
        events.append(ev)
        for k, c in enumerate(e.get("competitions", []) or []):
            cs = c.get("competitors") or []
            if len(cs) != 2: continue
            st = (c.get("status") or {}); ty = st.get("type") or {}
            def F(x):
                a = x.get("athlete") or {}
                rec = next((r.get("summary") for r in (x.get("records") or []) if r.get("type") == "total"), None)
                judged = any((ls.get("linescores") or []) for ls in (x.get("linescores") or []))
                return {"id": str(x.get("id")), "n": a.get("displayName") or a.get("fullName"), "rec": rec, "w": x.get("winner"),
                        "flag": (a.get("flag") or {}).get("href"), "country": (a.get("flag") or {}).get("alt"), "judged": judged}
            a, b = F(cs[0]), F(cs[1])
            done = bool(ty.get("completed"))
            res = None
            if done:
                if a["w"] and not b["w"]: res = 1.0
                elif b["w"] and not a["w"]: res = 0.0
                else: res = 0.5 if any("draw" in str(v).lower() for v in (ty.get("detail"), ty.get("description"))) else None   # no contest: not rated
            method = None
            if res in (0.0, 1.0):
                method = "DEC" if (a["judged"] or b["judged"]) else "FIN"
            bouts.append({"eid": ev["id"], "ev": ev["name"], "date": c.get("date") or e.get("date"), "k": k, "wc": (c.get("type") or {}).get("abbreviation"),
                          "rounds": ((c.get("format") or {}).get("regulation") or {}).get("periods"), "rnd": st.get("period"), "clock": st.get("displayClock"),
                          "done": done, "res": res, "method": method, "a": a, "b": b})
    return events, bouts


def fetch(lg="ufc"):
    os.makedirs(CACHE, exist_ok=True)
    this = datetime.date.today().year
    E, B = [], []
    for y in range(FIRST, this + 2):
        f = os.path.join(CACHE, f"mma_{lg}_{y}.json")
        d = None
        if y < this and os.path.exists(f):
            d = json.load(open(f))
        elif not S.OFFLINE:
            try:
                d = S.get_json(URL.format(lg=lg, y=y), timeout=90)
                if y < this: json.dump(d, open(f, "w"))
            except Exception as e:
                S.STATS["fail"].append(f"mma {y}: {e}")
                if os.path.exists(f): d = json.load(open(f))
        elif os.path.exists(f):
            d = json.load(open(f))
        if d:
            ev, bo = parse_year(d); E += ev; B += bo
    B.sort(key=lambda x: (x["date"] or "", x["eid"], x["k"]))
    seen = set(); out = []
    for b in B:
        key = (b["eid"], b["a"]["id"], b["b"]["id"])
        if key in seen: continue
        seen.add(key); out.append(b)
    return E, out


def wl(rec):
    try:
        p = [int(x) for x in str(rec).split("-")[:3]]
        return p[0], p[1]
    except Exception:
        return None, None


def run_elo(bouts, K, fin, newk, upto=None):
    """Elo over finished bouts in order; returns pre-bout gaps (a minus b), ratings, fights, history"""
    R = {}; N = {}; X = []; H = {}
    for b in bouts:
        if upto is not None and (b["date"] or "") >= upto: break
        a, c = b["a"]["id"], b["b"]["id"]
        ra, rc = R.get(a, 1500.0), R.get(c, 1500.0)
        X.append(ra - rc)
        if not b["done"] or b["res"] is None: continue
        e = 1 / (1 + 10 ** (-(ra - rc) / 400))
        m = fin if b["method"] == "FIN" else 1.0
        ka = K * (1 + newk / (1 + N.get(a, 0))); kc = K * (1 + newk / (1 + N.get(c, 0)))
        R[a] = ra + ka * m * (b["res"] - e); R[c] = rc - kc * m * (b["res"] - e)
        N[a] = N.get(a, 0) + 1; N[c] = N.get(c, 0) + 1
        for f in (a, c): H.setdefault(f, []).append((b["date"][:10], round(R[f], 1)))
    return np.array(X), R, N, H


def scores(p, y):
    p = np.clip(np.asarray(p, float), 1e-6, 1 - 1e-6); y = np.asarray(y, float)
    return {"logloss": round(float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p))), 4), "picked": round(float(np.mean((p > .5) == (y == 1))), 4), "bouts": int(len(y))}


def tune(bouts):
    """choose K, finish bonus and newcomer boost on 2014-2020; score 2021 onward"""
    done = [b for b in bouts if b["done"]]
    yrs = np.array([int((b["date"] or "0000")[:4]) for b in done])
    y = np.array([b["res"] if b["res"] is not None else np.nan for b in done])
    ok = ~np.isnan(y) & (y != 0.5)
    tr = ok & (yrs >= 2014) & (yrs <= 2020); te = ok & (yrs >= 2021)
    best = None
    for K in (24, 32, 40, 60, 80, 100, 130):
        for fin in (1.0, 1.25, 1.5):
            for newk in (0.0, 1.0, 2.0):
                X, *_ = run_elo(done, K, fin, newk)
                for s in (0.6, 0.8, 1.0, 1.2):
                    p = 1 / (1 + 10 ** (-s * X[tr] / 400))
                    l = scores(p, y[tr])["logloss"]
                    if best is None or l < best[0]: best = (l, K, fin, newk, s)
    _, K, fin, newk, s = best
    X, *_ = run_elo(done, K, fin, newk)
    p = 1 / (1 + 10 ** (-s * X / 400))
    # baseline: the fighter with the better UFC record so far (wins minus losses in earlier UFC bouts) is picked; ties 50%.
    # (ESPN's scoreboards list each fighter's record as it is today, even for old events, so that record would leak the
    # future into the test; this baseline uses only bouts before each one.)
    rec = {}; rb = []
    for b in done:
        a_, c_ = b["a"]["id"], b["b"]["id"]
        da = rec.get(a_, 0) - rec.get(c_, 0)
        rb.append(.5 + .1 * np.sign(da))
        if b["res"] in (0.0, 1.0):
            w = a_ if b["res"] == 1.0 else c_; l = c_ if w == a_ else a_
            rec[w] = rec.get(w, 0) + 1; rec[l] = rec.get(l, 0) - 1
    rb = np.array(rb)
    test = {"BFS Elo": scores(p[te], y[te]), "Better UFC record so far": scores(rb[te], y[te]), "Coin flip": scores(np.full(te.sum(), .5), y[te])}
    return {"K": K, "fin": fin, "newk": newk, "s": s, "train": [2014, 2020], "test_from": 2021, "test": test}


def build():
    t0 = time.time()
    E, B = fetch("ufc")
    if not B: raise RuntimeError("no UFC data")
    P = tune(B)
    done = [b for b in B if b["done"]]
    X, R, N, H = run_elo(done, P["K"], P["fin"], P["newk"])
    prob = lambda ra, rb: 1 / (1 + 10 ** (-P["s"] * (ra - rb) / 400))
    now = datetime.datetime.now(datetime.timezone.utc)
    # fighters: latest name, record, division, last bout, streak
    F = {}
    for i, b in enumerate(done):
        for side, oth in (("a", "b"), ("b", "a")):
            f = b[side]; d = F.setdefault(f["id"], {"id": f["id"], "w": 0, "l": 0, "res": []})
            d.update({"n": f["n"], "rec": f["rec"] or d.get("rec"), "flag": f["flag"], "country": f["country"], "wc": b["wc"] or d.get("wc"), "last": b["date"][:10]})
            if b["res"] in (0.0, 1.0):
                won = (b["res"] == 1.0) == (side == "a")
                d["w" if won else "l"] += 1; d["res"].append("W" if won else "L")
    act_cut = (now - datetime.timedelta(days=730)).date().isoformat()
    for fid, d in F.items():
        d["elo"] = round(R.get(fid, 1500.0), 1); d["n_ufc"] = N.get(fid, 0)
        r = d.pop("res"); k = 0
        while k < len(r) and r[-1 - k] == r[-1]: k += 1
        d["strk"] = f"{r[-1]}{k}" if r else ""
        d["hist"] = H.get(fid, [])[-12:]
        d["active"] = d["last"] >= act_cut and d["n_ufc"] >= 2
    div = {}
    for d in F.values():
        if d["active"] and d.get("wc") and "catch" not in d["wc"].lower(): div.setdefault(d["wc"], []).append(d)
    divisions = {wc: [x["id"] for x in sorted(v, key=lambda x: -x["elo"])[:15]] for wc, v in div.items() if len(v) >= 6}
    p4p = [d["id"] for d in sorted((d for d in F.values() if d["active"] and d["n_ufc"] >= 4), key=lambda x: -x["elo"])[:25]]
    keep = set(p4p) | {i for v in divisions.values() for i in v}
    # events: upcoming (with BFS odds) and recent (with the odds BFS gave before each bout)
    pre = {}
    for b, x in zip(done, X): pre[(b["eid"], b["a"]["id"], b["b"]["id"])] = float(1 / (1 + 10 ** (-P["s"] * x / 400)))
    evs = {}
    for b in B:
        evs.setdefault(b["eid"], {"id": b["eid"], "name": b["ev"], "date": b["date"], "bouts": []})
        e = evs[b["eid"]]; e["date"] = min(e["date"] or b["date"], b["date"] or e["date"])
        ra, rb = R.get(b["a"]["id"], 1500.0), R.get(b["b"]["id"], 1500.0)
        p = pre.get((b["eid"], b["a"]["id"], b["b"]["id"])) if b["done"] else prob(ra, rb)
        e["bouts"].append({"a": b["a"]["id"], "b": b["b"]["id"], "wc": b["wc"], "p": round(min(max(p, .001), .999), 3) if p is not None else None, "res": b["res"], "m": b["method"],
                           "rnd": b["rnd"] if b["done"] else None, "clock": b["clock"] if b["done"] else None, "rounds": b["rounds"], "done": b["done"]})
        for side in ("a", "b"):
            f = b[side]; keep.add(f["id"])
            if f["id"] not in F: F[f["id"]] = {"id": f["id"], "n": f["n"], "rec": f["rec"], "flag": f["flag"], "country": f["country"], "wc": b["wc"], "elo": 1500.0, "n_ufc": 0, "w": 0, "l": 0, "strk": "", "hist": [], "active": True}
            elif f.get("rec") and not b["done"]: F[f["id"]]["rec"] = f["rec"]
    meta = {e["id"]: e for e in E}
    for e in evs.values():
        m = meta.get(e["id"], {}); e["venue"] = m.get("venue"); e["city"] = m.get("city"); e["done"] = all(x["done"] for x in e["bouts"])
        e["bouts"].reverse()     # ESPN lists the prelims first; the main event goes on top
    up = sorted([e for e in evs.values() if not e["done"] and (e["date"] or "") >= (now - datetime.timedelta(days=1)).isoformat()], key=lambda e: e["date"])[:6]
    recent = sorted([e for e in evs.values() if e["done"]], key=lambda e: e["date"])[-6:][::-1]
    used = {x for e in up + recent for b in e["bouts"] for x in (b["a"], b["b"])} | keep
    yr = str(now.year)
    this = [b for b in done if (b["date"] or "")[:4] == yr and b["res"] in (0.0, 1.0)]
    py = [pre[(b["eid"], b["a"]["id"], b["b"]["id"])] for b in this]; yy = [b["res"] for b in this]
    out = {"sport": "mma", "label": "UFC", "at": now.isoformat(timespec="minutes"), "model": P,
           "year": {"year": now.year, **(scores(py, yy) if this else {})},
           "fighters": {i: F[i] for i in used if i in F}, "divisions": divisions, "p4p": p4p, "upcoming": up, "recent": recent,
           "src": {"bouts": len(done), "fail": S.STATS["fail"][-3:]}}
    os.makedirs(OUT, exist_ok=True)
    S.dump(out, os.path.join(OUT, "mma.json"))
    print(f"mma: {len(done)} finished UFC bouts, {len(F)} fighters, {len(divisions)} divisions, {len(up)} upcoming events; "
          f"test {P['test']} [{time.time()-t0:.1f}s]", flush=True)
    return out


if __name__ == "__main__":
    build()
