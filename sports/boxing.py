"""BFS Boxing: the current world champions of every men's and women's division (WBA, WBC, IBF, WBO and The Ring), who
is undisputed, and ESPN's latest boxing headlines.

Boxing has no free, open results database like the other sports (ESPN's public API does not cover it), so BFS does not
publish a boxing rating model: it would not be as accurate as the rest of the site. Sources:
  - Wikipedia's "List of current world boxing champions" (and the female list), text under CC BY-SA 4.0
  - ESPN's public news feed for boxing (headlines and links back to ESPN)
    python -m sports.boxing
"""
import os, re, json, html, datetime
from . import sources as S

OUT = os.environ.get("BFS_OUT", "data")
WIKI = "https://en.wikipedia.org/w/api.php?action=parse&page={p}&prop=wikitext&format=json&formatversion=2"
BODIES = ["WBA", "WBC", "IBF", "WBO", "The Ring"]


def clean(s):
    s = re.sub(r"<ref[^>]*/>", "", s); s = re.sub(r"<ref[\s\S]*?</ref>", "", s)
    s = re.sub(r"<!--[\s\S]*?-->", "", s)
    return s


def cell_info(c):
    """one table cell -> {name, note, record, since} (None if vacant)"""
    body = c.split("|", 1)[1] if re.match(r"\s*(rowspan|colspan|style|align)[^|\[]*\|", c) else c
    m = re.search(r"\[\[([^\]|]+)(?:\|([^\]]+))?\]\]", body)
    if not m or "vacant" in body.lower()[:40]: return None
    name = (m.group(2) or m.group(1)).strip()
    parts = [html.unescape(re.sub(r"\{\{small\|([^}]*)\}\}", r"\1", re.sub(r"\[\[(?:[^\]|]+\|)?([^\]]+)\]\]", r"\1", p))).strip() for p in re.split(r"<br\s*/?>", body)]
    note = next((p for p in parts[1:] if re.search(r"champion|interim", p, re.I)), None)
    rec = next((p for p in parts if re.match(r"^\d+\s*[–-]\s*\d+", p)), None)
    since = next((p for p in parts if re.search(r"\b(19|20)\d\d\b", p) and not re.match(r"^\d+\s*[–-]", p)), None)
    return {"name": name, "note": note, "rec": rec, "since": since}


def parse(w):
    w = clean(w); out = []
    for m in re.finditer(r"^(={2,3})\s*([^=].*?)\s*\1\s*$", w, re.M):       # men's page: === Division ===; women's: == Division ==
        title = re.sub(r"\s*\(.*$", "", m.group(2)).replace("''", "").strip()
        start = m.end(); nxt = re.search(r"^==", w[start:], re.M)
        sec = w[start: start + nxt.start()] if nxt else w[start:]
        tb = re.search(r"\{\{\s*WBCstart[^}]*\}\}([\s\S]*?)(\{\{\s*end\s*\}\}|\|\})", sec)
        if not tb: continue
        rows = [r for r in re.split(r"\n\|-[^\n]*", tb.group(1)) if r.strip()]
        grid = [[None] * 5, [None] * 5]
        first = [c for c in re.split(r"\n\|(?!-)", "\n" + rows[0]) if c.strip()] if rows else []
        span = []
        for i, c in enumerate(first[:5]):
            grid[0][i] = cell_info(c); span.append("rowspan=2" in c.replace(" ", "").replace('"', ""))
        if len(rows) > 1:
            second = [c for c in re.split(r"\n\|(?!-)", "\n" + rows[1]) if c.strip()]
            free = [i for i in range(5) if not (i < len(span) and span[i])]
            for i, c in zip(free, second): grid[1][i] = cell_info(c)
        champs = {}
        for i, body in enumerate(BODIES):
            a = grid[0][i]; b = grid[1][i]
            champs[body] = [x for x in (a, b) if x]
        names = {}
        for body in ("WBA", "WBC", "IBF", "WBO"):
            for x in champs[body][:1]: names.setdefault(x["name"], []).append(body)
        holders = sorted(names.items(), key=lambda kv: -len(kv[1]))
        status = "undisputed" if holders and len(holders[0][1]) == 4 else "unified" if holders and len(holders[0][1]) >= 2 else "split"
        out.append({"div": title, "champs": champs, "status": status, "top": holders[0][0] if holders and len(holders[0][1]) >= 2 else None,
                    "belts": holders[0][1] if holders and len(holders[0][1]) >= 2 else []})
    return out


def news():
    try:
        d = S.get_json("https://now.core.api.espn.com/v1/sports/news?sport=boxing&limit=30", timeout=45)
    except Exception as e:
        S.STATS["fail"].append(f"boxing news: {e}"); return []
    out = []
    for h in d.get("headlines", []):
        link = ((h.get("links") or {}).get("web") or {}).get("href")
        img = next((i.get("url") for i in (h.get("images") or []) if i.get("url")), None)
        if h.get("headline") and link:
            out.append({"t": h["headline"], "d": (h.get("description") or "")[:240], "u": link, "at": h.get("published"), "img": img, "by": h.get("byline")})
    return out


def build():
    old = {}
    try: old = json.load(open(os.path.join(OUT, "boxing.json")))
    except Exception: pass
    res = {}
    for key, page in (("men", "List_of_current_world_boxing_champions"), ("women", "List_of_current_female_world_boxing_champions")):
        try:
            w = S.get_json(WIKI.format(p=page), timeout=60)["parse"]["wikitext"]
            res[key] = parse(w)
            if len(res[key]) < 8: raise ValueError(f"only {len(res[key])} divisions found")
        except Exception as e:
            S.STATS["fail"].append(f"wikipedia {key}: {e}"); res[key] = old.get(key, [])
    nw = news() or old.get("news", [])
    out = {"sport": "boxing", "label": "Boxing", "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="minutes"), **res, "news": nw,
           "credit": "Champions: Wikipedia (CC BY-SA 4.0). Headlines: ESPN."}
    os.makedirs(OUT, exist_ok=True)
    S.dump(out, os.path.join(OUT, "boxing.json"))
    print(f"boxing: {len(res.get('men', []))} men's and {len(res.get('women', []))} women's divisions, {len(nw)} headlines", flush=True)
    return out


if __name__ == "__main__":
    build()
