"""Team names, colours and ESPN ids for the pro leagues (ESPN's own data, copied from its scoreboards on Dec 13, 2026).
College teams come from the game data itself. Logos: https://a.espncdn.com/i/teamlogos/{league}/500/{abbr}.png
NHL_ABBR / MLB_ID map the NHL's and MLB's own team codes (used by the open game files) to ESPN ids."""

def _t(rows):
    out = {}
    for line in rows.strip().splitlines():
        i, ab, name, short, c1, c2 = [x.strip() for x in line.split("|")]
        out[i] = {"ab": ab, "n": name, "s": short, "c": c1, "c2": c2}
    return out

NBA = _t("""
1|ATL|Atlanta Hawks|Hawks|c8102e|fdb927
2|BOS|Boston Celtics|Celtics|008348|ffffff
3|NO|New Orleans Pelicans|Pelicans|0a2240|b4975a
4|CHI|Chicago Bulls|Bulls|ce1141|000000
5|CLE|Cleveland Cavaliers|Cavaliers|860038|bc945c
6|DAL|Dallas Mavericks|Mavericks|0064b1|bbc4ca
7|DEN|Denver Nuggets|Nuggets|0e2240|fec524
8|DET|Detroit Pistons|Pistons|1d428a|c8102e
9|GS|Golden State Warriors|Warriors|fdb927|1d428a
10|HOU|Houston Rockets|Rockets|ce0e2d|000000
11|IND|Indiana Pacers|Pacers|0c2340|ffd520
12|LAC|LA Clippers|Clippers|12173f|c8102e
13|LAL|Los Angeles Lakers|Lakers|552583|fdb927
14|MIA|Miami Heat|Heat|98002e|000000
15|MIL|Milwaukee Bucks|Bucks|00471b|eee1c6
16|MIN|Minnesota Timberwolves|Timberwolves|266092|79bc43
17|BKN|Brooklyn Nets|Nets|000000|ffffff
18|NY|New York Knicks|Knicks|1d428a|f58426
19|ORL|Orlando Magic|Magic|0150b5|9ca0a3
20|PHI|Philadelphia 76ers|76ers|1d428a|e01234
21|PHX|Phoenix Suns|Suns|29127a|e56020
22|POR|Portland Trail Blazers|Trail Blazers|e03a3e|000000
23|SAC|Sacramento Kings|Kings|5a2d81|6a7a82
24|SA|San Antonio Spurs|Spurs|000000|c4ced4
25|OKC|Oklahoma City Thunder|Thunder|007ac1|ef3b24
26|UTAH|Utah Jazz|Jazz|4e008e|79a3dc
27|WSH|Washington Wizards|Wizards|e31837|002b5c
28|TOR|Toronto Raptors|Raptors|d91244|000000
29|MEM|Memphis Grizzlies|Grizzlies|5d76a9|12173f
30|CHA|Charlotte Hornets|Hornets|008ca8|1d1060
""")

NHL = _t("""
1|BOS|Boston Bruins|Bruins|231f20|fdb71a
2|BUF|Buffalo Sabres|Sabres|00468b|fdb71a
3|CGY|Calgary Flames|Flames|dd1a32|000000
4|CHI|Chicago Blackhawks|Blackhawks|e31937|000000
5|DET|Detroit Red Wings|Red Wings|e30526|ffffff
6|EDM|Edmonton Oilers|Oilers|00205b|ff4c00
7|CAR|Carolina Hurricanes|Hurricanes|e30426|000000
8|LA|Los Angeles Kings|Kings|121212|a2aaad
9|DAL|Dallas Stars|Stars|20864c|000000
10|MTL|Montreal Canadiens|Canadiens|c41230|013a81
11|NJ|New Jersey Devils|Devils|e30b2b|000000
12|NYI|New York Islanders|Islanders|00529b|f47d31
13|NYR|New York Rangers|Rangers|0056ae|e51937
14|OTT|Ottawa Senators|Senators|dd1a32|b79257
15|PHI|Philadelphia Flyers|Flyers|fe5823|000000
16|PIT|Pittsburgh Penguins|Penguins|000000|fdb71a
17|COL|Colorado Avalanche|Avalanche|860038|005ea3
18|SJ|San Jose Sharks|Sharks|00788a|070707
19|STL|St. Louis Blues|Blues|0070b9|fdb71a
20|TB|Tampa Bay Lightning|Lightning|003e7e|ffffff
21|TOR|Toronto Maple Leafs|Maple Leafs|003e7e|ffffff
22|VAN|Vancouver Canucks|Canucks|003e7e|008752
23|WSH|Washington Capitals|Capitals|d71830|0b1f41
24|ARI|Arizona Coyotes|Coyotes|8c2633|e2d6b5
25|ANA|Anaheim Ducks|Ducks|fc4c02|000000
26|FLA|Florida Panthers|Panthers|e51937|002d62
27|NSH|Nashville Predators|Predators|fdba31|002d62
28|WPG|Winnipeg Jets|Jets|002d62|c41230
29|CBJ|Columbus Blue Jackets|Blue Jackets|002d62|e31937
30|MIN|Minnesota Wild|Wild|124734|ae122a
37|VGK|Vegas Golden Knights|Golden Knights|344043|b4975a
124292|SEA|Seattle Kraken|Kraken|000d33|a3dce4
129764|UTA|Utah Mammoth|Mammoth|000000|7ab2e1
""")
NHL_OLD = {"24"}   # Arizona: history only (moved to Utah in 2024)

MLB = _t("""
1|BAL|Baltimore Orioles|Orioles|df4601|000000
2|BOS|Boston Red Sox|Red Sox|0d2b56|bd3039
3|LAA|Los Angeles Angels|Angels|ba0021|c4ced4
4|CHW|Chicago White Sox|White Sox|000000|c4ced4
5|CLE|Cleveland Guardians|Guardians|002b5c|e31937
6|DET|Detroit Tigers|Tigers|0a2240|ff4713
7|KC|Kansas City Royals|Royals|004687|7ab2dd
8|MIL|Milwaukee Brewers|Brewers|13294b|ffc72c
9|MIN|Minnesota Twins|Twins|031f40|e20e32
10|NYY|New York Yankees|Yankees|132448|c4ced4
11|ATH|Athletics|Athletics|003831|efb21e
12|SEA|Seattle Mariners|Mariners|005c5c|0c2c56
13|TEX|Texas Rangers|Rangers|003278|c0111f
14|TOR|Toronto Blue Jays|Blue Jays|134a8e|6cace5
15|ATL|Atlanta Braves|Braves|0c2340|ba0c2f
16|CHC|Chicago Cubs|Cubs|0e3386|cc3433
17|CIN|Cincinnati Reds|Reds|c6011f|ffffff
18|HOU|Houston Astros|Astros|002d62|eb6e1f
19|LAD|Los Angeles Dodgers|Dodgers|005a9c|ffffff
20|WSH|Washington Nationals|Nationals|ab0003|11225b
21|NYM|New York Mets|Mets|002d72|ff5910
22|PHI|Philadelphia Phillies|Phillies|e81828|003278
23|PIT|Pittsburgh Pirates|Pirates|000000|fdb827
24|STL|St. Louis Cardinals|Cardinals|be0a14|001541
25|SD|San Diego Padres|Padres|2f241d|ffc425
26|SF|San Francisco Giants|Giants|000000|fd5a1e
27|COL|Colorado Rockies|Rockies|33006f|000000
28|MIA|Miami Marlins|Marlins|00a3e0|000000
29|ARI|Arizona Diamondbacks|Diamondbacks|aa182c|000000
30|TB|Tampa Bay Rays|Rays|092c5c|8fbce6
""")

# the NHL's codes -> ESPN ids (all others are the same letters)
NHL_ABBR = {v["ab"]: k for k, v in NHL.items()}
NHL_ABBR.update({"LAK": "8", "NJD": "11", "SJS": "18", "TBL": "20", "UTA": "129764", "PHX": "24", "ARI": "24"})
# MLB's own team ids (statsapi) -> ESPN ids
MLB_ID = {"108": "3", "109": "29", "110": "1", "111": "2", "112": "16", "113": "17", "114": "5", "115": "27", "116": "6",
          "117": "18", "118": "7", "119": "19", "120": "20", "121": "21", "133": "11", "134": "23", "135": "25", "136": "12",
          "137": "26", "138": "24", "139": "30", "140": "13", "141": "14", "142": "9", "143": "22", "144": "15", "145": "4",
          "146": "28", "147": "10", "158": "8"}
LOGO = {"nba": "nba", "wnba": "wnba", "nhl": "nhl", "mlb": "mlb", "nfl": "nfl", "ncaam": "ncaa", "ncaaf": "ncaa"}


def logo(sport, tid, ab=None):
    if sport in ("ncaam", "ncaaf"): return f"https://a.espncdn.com/i/teamlogos/ncaa/500/{tid}.png"
    return f"https://a.espncdn.com/i/teamlogos/{LOGO[sport]}/500/{(ab or '').lower()}.png"
