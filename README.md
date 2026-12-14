# BFS · Best Friend Sports

BFS is a **free, non-commercial sports site** at **https://bengasparian.github.io/bfs/** for the NFL, NBA, NHL, MLB,
college football, men's college basketball, the UFC and boxing. It updates itself all year: nothing needs editing from
one season to the next. No ads, nothing for sale, no tips (GitHub Pages does not host commercial sites).

What it has, for every sport:
- **A news home page**: a live scores strip across every sport, then BFS's own stories (and the NFL's BFS Originals) with
  their charts, headlines from around the leagues, and each sport's No. 1. Every sport opens on its own News page, with
  Scores, Power Rankings, Standings and Fantasy one tap away (the NFL adds its fantasy tools: My League, Draft, Help).
- **Live scores** (ESPN's public scoreboard, read by each visitor's browser every 30 seconds while games are on), game
  pages with box scores and player photos, standings, and BFS's win chance for every game.
- **BFS Power Rankings**: an original, tested rating for every team sport, each with its own formula (below); UFC fighter
  ratings; boxing's world champions and who is undisputed.
- **Fantasy rankings** for the NBA, NHL and MLB (points and categories), next to the NFL fantasy tools BFS started with.
- **BFS Stories** (`sports/stories.py`, `sports/stories_more.py`): articles written by the data job from the numbers, with
  their own charts. Event stories publish when something happens (power rankings, upsets, streaks and skids, game and
  fight previews, recaps, players heating up or cooling off); analysis pieces come in turn when the season gives them
  something to say: season projections (every remaining game simulated 10,000 times), audits of BFS's own odds
  (reliability charts), offense vs defense, home and road splits with a significance test, turning points, the road ahead
  (schedule strength in wins), where the NFL's lines disagree with BFS Power, conference strength, what wins this season
  (box-score correlations), luck reports and BFS vs the AP poll. Each kind waits its turn (a cooldown) so the feed stays
  varied, comes sooner in a quiet week, and adapts to the point of the season (small-sample warnings early, projections
  and settled numbers late). Headlines and lines are worded several ways so stories do not read alike. Every number is
  computed from the data; nothing is made up.
- **Search** across everything: teams, players (NFL, NBA, NHL, MLB), UFC fighters, boxing champions, stories, community
  posts, people, hashtags and pages; suggestions as you type, every result on Enter.
- **Community**, social-media style: your profile card (posts, followers, following), a feed for everyone, the people you
  follow, or each sport; likes, reposts and quotes, threaded replies, hashtags and trending, game threads, profiles with
  follows, and direct messages.
- **Ask BFS**: the site's AI, answering from BFS's own numbers for every sport, conversational and in the visitor's own
  tone.
- **Phones**: an app layout (theScore-style): sport icons along the top, the sections under them, an app bar at the
  bottom (Home, Scores, Community, Search, Ask BFS), and every table cut down to what fits the screen.

## How the sports pages stay up to date
| Workflow | File | When | What it does |
|---|---|---|---|
| **Sports data (BFS)** | `sports.yml` | every hour (the timer below, with GitHub's own hourly schedule as a backup) | `python -m sports.build` (ratings, results, schedules, picks for NBA, NHL, MLB, college football and basketball, NFL), `sports.fantasy`, `sports.mma`, `sports.boxing`, `sports.stories`, then `sports.check` checks every file (a file that fails goes back to its last good version) and saves `data/` |
| **Update BFS** | `update.yml` | every 3 hours (timer; GitHub's schedule every 6 hours as a backup) | the NFL fantasy engine (projections, news, prop lines, the page itself) |
| **Scores, news and lines** | `scores.yml` | every hour (timer; GitHub's schedule every 2 hours as a backup) | NFL final scores and box scores, news, lines |

The timer is a free Cloudflare Worker (`timer/worker.js`, cron every 20 minutes): it starts `sports.yml` at :00,
`scores.yml` at :20 and `update.yml` at :40 every third hour, staggered so the jobs never wait on each other. GitHub's own
schedules stay as a backup.

Sources (all free and public): ESPN's public site and fantasy APIs (scoreboards, standings, rankings, player stats and
projections, photos, logos), the [sportsdataverse](https://github.com/sportsdataverse/sportsdataverse-data) open data
releases (every game and box score since 2012, rebuilt daily from ESPN, the NHL and MLB), [nflverse](https://github.com/nflverse/nfldata)
(NFL games and lines), Wikipedia's lists of current boxing champions (CC BY-SA 4.0) and ESPN's boxing headlines.

## BFS Power: the formula and how it was tested (`sports/`, `research/`)
1. **The BFS rating** (`sports/ratings.py`): a ridge regression of every game's margin on the two teams and a home edge,
   with blowouts capped (cap·tanh(margin/cap)), recent games weighted more (a half-life in days) and last season carried
   over at a fraction. **An Elo rating** (FiveThirtyEight's method: margin-of-victory multiplier, preseason reversion).
2. A **logistic regression** (weights kept positive) combines the ratings with rest (back-to-backs, days off, byes) into
   the win chance; **BFS Power** puts the ratings on one scale, in points (goals, runs) better than an average team on a
   neutral field.
3. **Each sport has its own formula**, because testing said so:
   - **NFL**: rating + Elo + a **market rating** (the same regression run on earlier games' closing point spreads,
     `research/nfl_market.py`). Games with a betting line use the line plus BFS's ratings: on 2019–2025, log loss 0.610
     against 0.636 for the ratings alone (the line alone: 0.608). Season so far: 68.5% picked right, up from 63.5%.
   - **NHL**: rating + Elo + a **shot rating** (shots-on-goal margins, `research/nhl_shots.py`): log loss 0.6643 → 0.6607
     on 2022–2026. Shootouts count as a quarter-goal margin.
   - **MLB**: the margin regression added almost nothing once Elo was in, so MLB Power is essentially a slow Elo.
   - **College basketball**: Elo added nothing, so it is the margin regression (no blowout cap) plus rest.
   - **College football**: the margin regression does nearly all the work.
   - **NBA**: rating, Elo and rest (back-to-backs matter most here).
   The site's "How BFS Power works" box explains each sport's formula with its fitted weights and test table.
4. Every setting was chosen on training seasons only (2013–2020; NFL 2010–2018) by `research/bt_power.py` and
   `research/combine.py`, and scored on later seasons that were never used to fit anything, each game predicted from
   earlier games only. `sports/params.json` holds the settings and the results. Pythagorean exponents (expected win %
   from points for and against) were fit the same way (`research/pyth.py`).

Fantasy projections (`sports/fantasy.py`) blend the season so far, the last 15 days and ESPN's projection with weights
fit on past seasons (`research/fantasy_bt.py`); MLB before its season uses a Marcel-style projection. UFC ratings
(`sports/mma.py`) are Elo ratings tuned on 2014–2020 bouts and tested on 2021 onward.

## Setting up the community and the AI (one time)
- **Community rules**: `firestore.rules` is published in Firebase (Firestore Database > Rules). Publish it again after
  changing it.
- **Ask BFS's AI**: `ai/worker.js` runs as the Cloudflare Worker `bff-ai` with a Workers AI binding named `AI`; its address
  is in `accounts.json` (`"ai"`). It uses gpt-oss-120b (the strongest model in Workers AI's free daily allocation), falls
  back to smaller models if a model is retired, and stops for the day when the free allocation runs out (Ask BFS then
  gives its quick answers).
- **The timer**: `timer/worker.js` runs as the Cloudflare Worker `bff-timer` with a `GH_TOKEN` secret (a fine-grained
  GitHub token with Actions read and write on this repository only).

## Checks
Every run, `sports/check.py` checks each data file before it is saved: the ranked teams, ranks 1..n in order, BFS Power
sorted and centred, records that add up, every win chance between 0 and 1, enough players and fighters, no missing
numbers in stories, no NaN anywhere. A file that fails goes back to its last good version, so the site never shows a
broken number.

---

# The NFL fantasy engine (from BFF, the site BFS grew out of)

## A free fan site: where everything comes from
| What | Used for | Notes |
|---|---|---|
| [nflverse data](https://github.com/nflverse/nflverse-data) | play-by-play, weekly player stats, snap counts, rosters (height, weight, college, draft), depth charts, injury reports, the player table (with ESPN's player ids), and the schedule with final scores and the Vegas spread and total | [CC BY 4.0](https://github.com/nflverse/nflverse-data/blob/master/LICENSE.md), credited on the Sources page |
| ESPN | weekly projections (one of the four in the projection blend), live scores and box scores during games, player headshots and team logos, league linking for public ESPN leagues | ESPN's public APIs and image server; headshots and logos are shown from ESPN, never copied into this repository ("Photos and logos" in the menu turns them off and shows BFS's own team badges and jerseys) |
| [Sleeper](https://sleeper.com) | weekly projections (one of the four), the most-added players in the last 24 hours, league linking by username or league ID | Sleeper's public API ([docs](https://docs.sleeper.com)) |
| FantasyPros expert consensus, via [DynastyProcess](https://github.com/dynastyprocess/data) | this week's positional ranks (one of the four) and rest-of-season ranks (blended into BFS value) | DynastyProcess collects them and publishes them openly on GitHub |
| BFS's own models and writing | the projection model, BFS value, trade and waiver calls, prop lines, kickers and defenses, every BFS Original | |
| Headline links (CBS Sports, Pro Football Talk, RotoBaller, PFF, Sharp Football Analysis) | the News tab | the headline and a link to the publisher's own page only; `BFF_NEWS_LINKS` turns them off |
| [Tesseract.js](https://github.com/naptha/tesseract.js) 6.0.1 | reading league screenshots in the browser | Apache 2.0 |
| BFS's AI: [GLM-4.7-Flash](https://huggingface.co/zai-org) (MIT) on Cloudflare Workers AI, or [WebLLM](https://github.com/mlc-ai/web-llm) + Qwen3.5 on the visitor's device | Ask BFS | Apache 2.0 models |
| [Google Fonts](https://fonts.google.com) | the page's typefaces | open font licenses |
| Firebase (optional) | accounts | Google's terms; your own free project |

BFS is not affiliated with the NFL, ESPN, Sleeper, FantasyPros or any team; their names and logos belong to their owners.
`ext_sources.py` reads ESPN, Sleeper and the FantasyPros consensus each data run and writes `ext.json`; every source is
optional (when one cannot be read, its last good copy is kept, else BFS blends the others, and its own model always
counts).

## What's on the site
- **Home:** the player rankings screen with the week built in: the week header (dates, games), the week's games strip,
  and **Quick hits** (your team or a link-your-league card, the latest BFS Originals, injury watch, buy low and sell
  high, and the week's top touchdown chances). Its sections: **This week** (rankings),
  **Trade values** (the rest-of-season BFS value chart, tiered, for your league settings), **Start/sit** (cheat sheet)
  and **Favorites**. Every player has a card with projections, usage, game logs, schedule, VORP, news and this week's
  prop lines.
- **New on BFS:** on wide screens the home page's left side spotlights what the site does that others don't (Spin
  Draft, kickers and defenses, BFS's prop lines, Ask BFS, linking any league, the graded weekly calls), one card at a
  time; on narrower screens it is a strip under the top story. The numbers on the cards come from the data, so they
  stay true as things change.
- **Kickers and team defenses (`ff_kdst.py`):** Players has **K** and **D/ST** buttons with this week's ranks, the season's
  points, the last three games and the rest-of-season projection; each has its own card (game log, road ahead, how it
  is scored and projected). Leagues keep them (typed or copied rosters: "Bills D/ST", a kicker's name; screenshots).
  Your lineup fills the league's K and D/ST spots, and power rankings count them when the league starts them. After a
  game, points come from the official box score (`live.json`: field goals by distance, extra points, sacks, takeaways,
  touchdowns, safeties, blocked kicks and points allowed; checked on 2026 weeks 1-6: kickers 186 of 186 exact, D/ST 184
  of 186), and the official numbers from `ff_kdst.py` replace them on the next data run; until a game's stats are out,
  lineups use the projection. They stay out of BFS's trade values, buy/sell calls, waiver targets and prop lines.
  **Scoring** (the most common default league settings): field goals 0-39 yards 3, 40-49 yards 4, 50+ yards 5, extra
  points 1; D/ST sack 1, interception 2, fumble recovery 2, touchdown 6, safety 2, blocked kick 2, points allowed 0:
  10, 1-6: 7, 7-13: 4, 14-20: 1, 21-27: 0, 28-34: -1, 35+: -4, where points allowed leave out touchdowns the other
  defense scores off this team's offense, safeties and defensive two-point returns. **Projections** (research/bt_kdst.py,
  fit on 2015-22 and tested on 2023-25 games they never saw): D/ST from the opponent's Vegas implied points, the
  defense's sacks and takeaways so far, the opponent offense's sacks and giveaways so far and home field (average miss
  4.4 points, correlation 0.33 with what happened; the league average missed by 4.5 with 0.08); kickers from the team's
  implied points, his points per game so far and indoor games (3.6 and 0.16 against 3.7 and 0.04: a kicker's week is
  mostly luck, and the page says so).
- **Spin Draft (`game_build.py`, Draft > Spin Draft game):** spin a slot machine for a random NFL team and season since
  1999, draft one of that team's real fantasy scorers into an open spot (QB, RB, RB, WR, WR, TE, FLEX), and build the
  highest-scoring lineup in seven spins, with two re-spins. The end screen shows your total, how close you came to the
  best lineup your spins allowed, your best score, and a result to copy and share. **Daily challenge** gives everyone the
  same spins that day under its own rule, in a 12-day rotation: running backs only (seven RB spots), air raid (a QB,
  four receivers, two tight ends), two quarterbacks, rookie seasons only, one franchise, one division, one conference,
  one season, the oldest seasons (1999-2004: the game's stats start in 1999), the 2010s, the 2020s, or no re-spins
  (divisions and conferences are today's). Your first game that day gets the day's spins and counts for the
  leaderboard; once you have started it, replays are practice with new spins under the same rule (so they never show
  the same teams in the same order). It shows the rule and when the next one starts (midnight Eastern). PPR, half PPR
  or standard. Points are each player's regular-season total for that team that
  season from nflverse's weekly stats, with the franchise named as it was then. Checked: every weekly row of every
  season re-adds to its points with the stated rules, and famous seasons match their published totals (Cooper Kupp
  2021: 439.5 PPR; Christian McCaffrey 2023: 391.3). `game.json` is rebuilt only when a season finishes.
- **Scores** (the tab is still `#live` in links): every game of the week in the middle, the week's **top performers**
  on the left and **leaders by position** on the right (projections before the games). Before kickoff a game shows its
  time, venue and Vegas line; after it, the final score, the box score (passing, rushing, receiving, kicking, team
  totals), the scoring plays and everyone's fantasy points. These come from nflverse's official stats and play-by-play
  (`live_update.py` into `live.json`, every 2 hours, hourly on Sunday afternoons), usually a few hours after the game,
  with the full play-by-play by the next morning. **Live scores during games** come from ESPN's public scoreboard, read
  by each visitor's browser every 30 seconds while a game is on (every 10 minutes otherwise): score, quarter and clock,
  down and distance, ball position on a little field, the last play, and each game's live box score (every 60 seconds),
  which gives live fantasy points on player cards, the home list and My League ("Live scores during games from ESPN").
  The official final score, box score and scoring plays replace them after the game. No GitHub job runs during games.
  Tap a game for its game center (outlook, win chances from the spread, injuries, expected starting
  quarterbacks, top performers, box score). Past and future weeks too.
- **News:** a sports-site layout with a top story, lead stories and rails. Outside stories are **headline links only**
  (CBS Sports, Pro Football Talk, RotoBaller, PFF, Sharp Football Analysis): the publisher's headline, linked to its own
  page; the labels (Breaking, Injury alert, Waiver wire...) and "fantasy impact" notes are BFS's. **BFS Originals**
  (below) lead the feed while fresh, with their own panel, and the official injury report and roster moves (nflverse)
  are in the feed too. A headline's status is tied to the player it names: "Saquon Barkley set to play, DeVonta Smith
  ruled out" marks only Smith as out.
- **My League:** link your league for your best lineup, waiver targets, trade ideas and a matchup simulator. It works
  with any site or app and never connects to it: on your league's website select all on a team's roster page (or a page
  with every roster), copy, paste, **Read page**, repeat per team, **Import**. The page finds every player (also "J.
  Allen" style names with a team or position nearby, and names glued to team codes), splits a page with every roster
  into teams, and guesses each team's name; every name can be fixed and missing players added before the import.
  **Screenshots** work on phones: each one is cleaned up and read in the browser with the open-source Tesseract.js
  (loaded from jsDelivr only when used, about 6 MB the first time). The typed format still works: one line per team,
  "Team name: Player, Player, ..."
- **Draft:** **Mock draft** against AI teams with different strategies (graded at the end), the pick-by-pick **Draft
  guide** for your league settings, and draft tips. BFS uses no outside draft-position data: the board is BFS value, and
  the AI teams draft from it with their own needs and some randomness.
- **Fantasy Help:** the in-season toolkit: **Weekly calls** (below), Trends (buy & sell, usage, proof), Matchups (this
  week, defenses, schedules), waivers & trades, the trade analyzer with **Find trades**, BFS's prop lines, and tips.
- **Weekly calls:** every week's must starts, must sits, buy lows and sell highs, saved by `calls_update.py`. Start and
  sit calls keep updating until that player's game kicks off, then lock; buy and sell calls lock at the week's first
  kickoff. After the games each call is graded with official stats: a must start hits when he finishes as a starter
  (top 12 QB, 24 RB, 30 WR, 12 TE in PPR), a must sit hits when he finishes outside those spots, and buy lows and sell
  highs are graded on the player's next 3 games. A season scorecard shows the hit rates next to honest yardsticks.
  Weeks 2-5 of 2026 were rebuilt (one time) from the model of the day using only pre-game information and are labeled
  "rebuilt"; everything from week 6 on is saved live.
- **Favorites:** star any player to track him in Home → Favorites (this week's outlook, his points once his game is
  final, status, props, news). Saved in each visitor's own browser (and in their account, if they have one).
- **Scoring:** PPR, half PPR, standard, or **Custom** (the Scoring menu): TE premium, 6-point passing touchdowns, points
  per carry or first down, interception and fumble penalties, and the rest. Every projection, ranking, BFS value, trade
  value, draft pick and waiver target re-scores for it.
- **Points by every name:** once a game's official stats are out, the home page's This week list and the start/sit
  cheat sheet show each player's fantasy points for it in a badge by his name ("Final"), scored with your scoring.
- **BFS's AI (Ask BFS):** Ask BFS talks like a person: any wording, follow-ups ("what about him next week?"),
  comparisons, "why", small talk, all from BFS's numbers. Since Nov 7, 2026 it answers through **BFS's AI server** (an
  open model, GLM-4.7-Flash, on a free Cloudflare Worker; see **BFS's AI** below), so it works on every phone and computer
  with nothing to download. The page hands the model the facts for the question, and **every number in a reply is
  checked against those facts** before it shows (a made-up number gets one retry, then the quick answer); on start/sit
  questions the verdict must also match BFS's call. When the day's free answers run out, when the server can't be
  reached, or with "Quick answers only", the classic Ask BFS answers. A visitor can instead run an AI entirely on their
  own device (Qwen3.5 through WebLLM, downloaded once; needs WebGPU), and then nothing typed leaves the device.
- **Classic Ask BFS, powered by BFS Brain, in Ben's voice:** BFS's own question model, trained here and running inside
  the page (no outside AI and no key): a logistic-regression intent model over words, word pairs and letter groups (so
  typos still work), trained on about 16,200 football questions (`research/brain/`), that sorts a question into 28
  kinds. On 94 hand-written questions it never trained on it picked the right kind 96% of the time. The numbers,
  verdicts and reasons always come from BFS's own functions; asked whether it is a person, it says plainly that it is a
  bot Ben built. A **football knowledge base** (61 topics) is searched by meaning, it **remembers the conversation**,
  and it **asks instead of guessing** ("Which Allen do you mean?").
- **Player cards** show height, weight, birthday, college, draft slot and NFL season (nflverse) next to the number, depth
  chart role, age and bye, and the player's photo with its credit when a free one exists.
- **Learn:** how everything works, accuracy (including how BFS compares with the big sites), and **Sources & citations**
  for every number, story and photo.
- **Updates bar:** on wider screens, a broadcast-style bar at the bottom cycles through updates that fit the page
  (Home: everything; Scores: results and top performers; News: news; Fantasy Help: fantasy and betting updates; My
  League: your players). Pause, step through, or hide it.
- **Accounts:** visitors can create an account (they must agree to the Terms of Use and Privacy Policy) to save their
  leagues, team, favorites and settings and get them back on any device. See **Accounts** below.
- **Phones:** an app-style layout: a compact header, each tab's sections pinned under it, a bottom tab bar (Home,
  Scores, News, Help, More), full-screen article reader, compact type, and tighter rows. Add it to your home screen for
  an app icon.
- **Steady while you use it:** refreshes keep your place, closing a game, an article or a player card returns you to the
  same spot, the browser's Back button and Escape close what is open, and wide tables turn into cards on phones.
  Checked automatically at nine screen sizes, from a 360-pixel phone to a 1920-pixel monitor.

## Projections
- **BFS's own model (version 5, `ff_feat.py` + `ff_model.py`)**: gradient-boosted decision trees trained on every QB, RB,
  WR and TE game of the 13 completed seasons before this one (2013-2025 in 2026: about 72,000 player-games), retrained
  every run. Two kinds of trees are averaged: one predicts total PPR points, the other predicts each scoring stat, which
  are then added up with the scoring rules. Each is averaged over 3 random seeds and stops training when a held-out
  slice stops improving.
- **What it reads** (all known before kickoff): usage (expected points from targets and carries by depth and field
  position, snap, target, carry and air-yard shares, red-zone and goal-line chances), production (season to date,
  recent form, the last two games, last season and the one before; rookies start from what players drafted in their
  range scored), quarterback stats, the team's pace, pass rate over expected, efficiency and scoring, the opponent's
  efficiency against the pass and run and the fantasy points it allows to the position, the Vegas spread, total and
  implied team total, home, dome, rest, division game, the depth chart, his own injury report and practice
  participation, and teammates ruled out. Weeks ahead without betting lines use each team's points scored and allowed.
- **This week's projection is a blend (back since December 2026).** `ff_produce.py` stacks four sources that
  `ext_sources.py` brings in: BFS's model, ESPN's and Sleeper's projections and the FantasyPros experts' consensus rank.
  Within each position and week, each source becomes a z-score (how many spreads above that group's average it puts a
  player); a player's strength is the weighted average of the z-scores he has (BFS 0.3, Sleeper 0.3, ESPN 0.3, experts
  0.1, re-normalised when a source does not project him); the k-th strongest player then gets the k-th highest of the
  players' average points across BFS, Sleeper and ESPN, so the blend keeps the sources' shared points scale. The group
  is the players the experts rank that week (as in the research), else those ESPN or Sleeper project; a player who is
  out, away or projected for nothing keeps 0. The weights were chosen on 2020-2022 only (`research/bt_sites.py`). Each
  player card shows the blend's parts ("BFS's model 14.1, ESPN 15.2, Sleeper 13.8, FantasyPros experts' rank WR18").
  Later weeks are BFS's model. With no outside source (all unreadable), the projection is BFS's model alone.
- **How it compares (honest numbers).** Every player-game that ESPN, Sleeper, the FantasyPros experts and BFS all
  projected, graded on the real PPR points (research; ESPN's and Sleeper's past projections read from their public APIs,
  ESPN re-scored to full PPR; every season predicted by models trained only on earlier seasons):

  | 2023-25 (11,636 player-games) | Ranking accuracy | Better of two starters | Avg. miss (PPR) |
  | --- | --- | --- | --- |
  | FantasyPros experts | 0.565 | 62.1% | (ranks only) |
  | ESPN | 0.565 | 62.3% | 4.75 |
  | Sleeper | 0.561 | 62.1% | 4.86 |
  | BFS's model alone | 0.556 | 61.6% | 4.82 |
  | **All four combined (BFS's projection)** | **0.577** | **62.7%** | **4.71** |

  2026 weeks 1-6 (1,631): experts 0.552, ESPN 0.554 / 4.81, Sleeper 0.560 / 4.81, BFS's model 0.550 / 4.86. So BFS's
  own projection is within about 1-2% of the big sites, a little behind on ranking, between ESPN and Sleeper on the
  average miss. Combining all four was the only thing that beat every site, and that needs their data.
- **Why no one can be 10% more accurate:** weekly scoring is mostly noise no forecast can see. Ranking each player by his
  real average in all his *other* games that season, future games included, scores 0.531 with a 4.92-point miss (worse
  than the sites' pre-game projections). The sources agree with each other at 0.90-0.94, so their misses are mostly the
  same misses. Only perfect knowledge of each player's usage in that very game reaches 0.718.
- **Later weeks and the rest of the season:** each remaining game is projected with its own opponent and team totals;
  a player's rest-of-season level is their average. The page's **Why?** breakdown shows the matchup, Vegas and teammate
  effects as their own bars, and each card shows the expected stat line behind the projection.
- **Injuries:** each player's status for his next game comes from the official injury report (nflverse), else what the
  practice reports imply before Friday's game statuses. Measured on every 2021-2025 report against who really played
  (QB/RB/WR/TE with 3+ games): Out played 0.1% of the time, Doubtful 0.4% (both projected 0), Questionable 61% (full
  projection, tagged Q); missed last week and not practicing 1.3% (projected 0, tagged as expected out), limited 40%
  (tagged Q). A report from a game already played never tags anyone. Later weeks for a player out now use the measured
  return curve (39% the next week, 69% after two, 85% after three, about 90% later) or the injured-reserve minimum. When
  the official report does not list a player for his next game yet, a timeline reported in the news ("out at least
  three weeks", "out for the season") keeps him out until his team's game that many weeks after the story (labeled
  "expected from news reports"); a report that he is headed to injured reserve counts as the league's 4-game minimum,
  and "out indefinitely" or "expected to miss an extended period" as out for his next game (then the return curve). A
  report that only says what could happen ("could miss the rest of the season") is shown as questionable, "not
  confirmed", and does not change his projection. These timelines are kept in `news_state.json`, because a story
  leaves the news feed within a day or two; a later report that he is playing ends one. A headline that says he is
  playing is never read as an absence. A report that he has been **ruled out (or is doubtful) for his next game** counts
  before the official report has game statuses (they come on Friday for a Sunday game): Nov 4, 2026, RotoBaller had
  "Sam Darnold Ruled Out vs. Cardinals", but BFS still projected him to start until Friday's report; now he is Out
  ("Reported ruled out for week 9") and Drew Lock is Seattle's expected starter. Only the player the status is about
  counts, never a guess, an in-game ruling ("rest of the game"), a report from during one of his games, or a report
  naming another week; it never softens a status, and an official game status wins unless the news came after the day
  before kickoff. A negated ruling ("Deshaun Watson not ruled out yet") is not a ruling, for the projections, the
  headline tags and BFS Originals. These rulings are kept in `news_state.json` until that game (a story leaves the
  news feed within about two days). A quarterback **named the starter** for the next game in the news ("Shedeur Sanders
  gets nod over Deshaun Watson") is the expected starter for it and the depth chart's starter is projected 0 that week
  (his later weeks stay); only when the name comes right before the words ("Sanders gets nod", "Lock to start").
- **Who is in the player pool:** players on an NFL team (active, reserve, inactive, practice squad or exempt on the
  newest weekly roster, then the season roster, then the depth charts), plus this year's rookies picked in the top 100.
  Also a player **away from his team on a reserve list** who is in the news (this season's roster files leave such
  players out): his last roster entry is a reserve list with a team, he was a fantasy regular in one of the last 3
  seasons (6+ games, 9+ PPR points a game) and a headline in the last 14 days names him (Nov 2026: Brandon Aiyuk, on the
  49ers' reserve list, applied for reinstatement). He shows as "away from the team", projected 0 for every week, until a
  roster lists him again; a breaking story covers it when he applies for reinstatement or is reinstated.
  A player on the **commissioner's exempt list** is projected 0 and shown as "not allowed to play", until a news report
  says he has been reinstated (kept in `news_state.json` until the roster catches up).
- **No usage this season:** a running back, receiver or tight end who has been on his team at least 3 weeks, never on a
  reserve list, without one fantasy stat and not a depth-chart starter is capped near what such players really score
  (measured on 2021-2025, 1,160 players: RB 1.23, WR 1.08, TE 0.58 PPR points the next week), until he gets touches.
- **Questionable and then inactive:** with no injury report for his next game yet, his chance of playing follows what
  really happened to such players (2021-2025, 558 cases: 52.5% played the next game and 62.5% the one after).
- **Starting quarterbacks:** only a team's expected starter is projected (the best quarterback on the depth chart who
  is not out). When the starter missed his last game and his team has no injury report for the next one yet (Monday to
  Wednesday), he is projected for the measured chance he plays and the next quarterback for the rest, so the team's
  quarterback total stays whole; once the official report sets a status, the normal rule takes over.
- **Recent form (quarterbacks):** for the games after the next one, a quarterback's projection is 85% BFS's model and
  15% his recent form (this season's games, the latest weighted most, a blow-up game counted at most about 1.6 times his
  usual, weighted against his last two seasons). Tested on 2023-2025 rest-of-season order (`research/bt_recency.py`):
  better or equal in every season for quarterbacks (0.625 to 0.638); for running backs, receivers and tight ends the same
  formula, alone or blended, made the order less accurate, so they keep the model (the formula alone: RB 0.54 vs 0.61).
- **Proven producers (running backs and receivers):** the trees (150+ games in each leaf) squeeze the very top toward
  the middle, so a back or receiver projected 10+ who has outscored BFS's projection this season (4+ games) and last
  season (4+ games) has his level raised by the smaller of the two gaps (in full once this season's gap is 5+ points a
  game and last season's 1+; nothing below 3 and 0), every game scaled alike. In Nov 2026 this raised Jaxon
  Smith-Njigba (27.5 points a game over 8 games, 21.2 last season) from 18.4 to 21.2 a game. Tested on 2023-2025
  (`research/bt_toptail.py`): such players had scored 3.7 points a game more than projected afterwards; with the rule
  the order of the top 24 receivers was better in every season (0.25 to 0.27, 0.40 to 0.42, 0.15 to 0.29), the full
  order and the error better in two of three (2023 about even). Not used for tight ends (worse in 2023) or
  quarterbacks (no such squeeze).
- **Half PPR and standard:** a projection loses the catches BFS's own stat-by-stat model has in it (each game's
  catches as a share of its points, so the chance he plays or a fill-in role scales both). Tested on 2023-2025 games
  (`research/bt_format.py`, each season predicted by models trained only on earlier ones): lower error than the old
  estimate (his catches a game so far, scaled by how far the projection regressed his scoring) in every season, position
  and format; half PPR 3.67 vs 3.70 points, standard 3.28 vs 3.34. Until November 4, 2026 the old estimate took about 6
  catches a game out of Chase Brown's projection, which has 3.7 in it, so his half PPR and standard values were far too
  low. A game already played loses the catches he really made in it.
- **Custom scoring:** each player carries his own stat mix per game (this season, shrunk toward last season's or his
  position's average as if he had 3 more games of it); his PPR projection is converted by the ratio of his points under
  your rules to his PPR points on that mix (limited to 0.3x-3x).

## Common sense: fill-ins, buy low and sell high
Numbers alone can be silly: a backup running back who piled up usage while the starter was hurt looks like a buy low
right when the starter comes back. BFS checks for that and a few other things, and every check was tested on 2020-25.
- **Fill-ins** (`ff_produce.py`, research `research/bt_fillin.py`): a back or receiver who took a starter's snaps while
  that starter missed 1-6 games, and who ranks below him. Once the starter was back, BFS's model over-projected such
  fill-ins 73% of the time: they scored 79% (RB), 80% (WR) and 75% (TE) of their projection. So each of a fill-in's
  weeks is scaled by that share, in proportion to the chance the starter plays that week (2023-25 check, fit on
  2020-22 only: average miss 3.82 -> 3.44 points, bias +1.37 -> +0.13).
- **Buy low / sell high** (`research/bt_commonsense.py`): no buy low on a fill-in whose starter is back or due back
  within two games, on two games played, on a player whose snaps are falling, or on a player whose usage is already top
  6 at his position. With the checks, buy-low calls were right 69% of the time (60% without). A fill-in still scoring 8+
  a game when his starter returns is a sell (68% of them scored less from then on). The Trends page shows who was left
  off and why, and the player card, the dashboard, Ask BFS and the weekly calls use the same rules.

## BFS value: trade values and rankings
- For every week from now through week 17, BFS value adds up the starting-lineup points a player should give you over
  the best player at his position who would **not** start in your league (your lineup slots times your league size,
  with flex and superflex filled by projection). Each week counts `0.98 x 0.985^weeks-away` times the expected points
  above that level, allowing for weekly ups and downs (a bell curve with a spread of half the replacement level), and
  15% of its weight comes from VORP (below). Scaled 0-100 (the top players sit near 100).
- **Supply and demand by position.** The replacement levels already make a scarce position worth more (fewer good
  players means a lower bar). Two measured corrections on top (`research/bt_qbvalue.py`, simulated leagues 2023-2025):
  - **Quarterbacks in 1-QB leagues** (no superflex) are measured against the middle starting quarterback (QB7 of 12)
    instead of the first one who would not start, and count 85%: anyone can stream a quarterback by matchup. The three
    best quarterbacks were worth about the 40th-best player but were valued about 15th; now about 36th. Trade charts
    agree: in Nov 2026 (12-team PPR 1QB) the best quarterback sat about where the 11th-best receiver did.
  - **Running backs count 10% more:** good ones are scarcer and injuries hit them most, so teams need more of them than
    their lineup slots say; they were the one position valued below what they added.
  - **Tight ends: the best three count 10% more, the others 5% less** (Nov 2026, `research/bt_tevalue.py`; "three" is
    for 12 teams and scales with league size). Elite tight ends are scarce, but tight ends as a group were already
    valued a little high: in the backtest the three best added about 20% more than their value said, and tight ends 4-12
    about 20% less. Raising every tight end (x1.05 to x1.3) made every measure worse, so it is not used. The kept rule
    was more accurate overall on both simulated-league truths (rank 0.443 -> 0.445 and 0.453 -> 0.454; R² 0.267 ->
    0.269 and 0.274 -> 0.276; lopsided trades 72.9% -> 73.0% and 73.3% unchanged), better in 2024 and 2025 and about
    even in 2023 (`research/results_tevalue.json`). On Nov 7, 2026 it moved Trey McBride 60.4 -> 63.2, Brock Bowers
    39.7 -> 42.3 and George Kittle 38.4 -> 40.2. What still holds Bowers back is his projection, not his position.

  Both together, with realistic rosters (half the teams hold one quarterback and stream): lopsided trades called right
  72.5% -> 73.3% (better in every season, and with two quarterbacks a team too), rank 0.445 -> 0.453, R² 0.263 ->
  0.274, position bias QB -16% -> -4%, RB +4% -> +1% (`research/results_qbvalue_final.json`).
- **Blended with the FantasyPros rest-of-season consensus (back since December 2026).** The experts' positional ranks
  (`ext_sources.py`, via DynastyProcess) are put on BFS's own value curve position by position (the expert's k-th
  running back gets the value of BFS's k-th running back, so the position rules above still set how much each position
  is worth), moved by half of how much the player's BFS level has changed since the consensus was taken, and blended in:
  60% experts in PPR (50% half PPR, 40% standard), more for players with 2 or fewer games this season and for running
  backs. Backtest, 2023-2025 (15 checkpoints; only what was known at the time; truth = the real starting-lineup points
  each player added over the best free agent in 10 simulated 12-team leagues per checkpoint), before the position rules:

  | Measure | FantasyPros experts | BFS's own value | **Blend** |
  | --- | --- | --- | --- |
  | Rank accuracy | 0.448 | 0.432 | **0.454** |
  | Lopsided trades called right | 73.4% | 72.0% | **73.5%** |
  | Fit (R²) | 0.257 | 0.225 | **0.259** |

  Reproduce with `research/bt_value_v5.py`. Players the experts do not rank keep BFS's own value (capped just below the
  last ranked player at their position), and with no consensus (DynastyProcess unreadable for 3 weeks) BFS value is
  BFS's own.
- **Injured reserve:** nothing before his estimated return, then (chance he plays) x (value if he plays), using what
  really happened to such players in 2023-2025.
- Packages: the best player counts fully, then 80%, 60%, 45%. A trade is **fair** only when BFS value is within 10% (or
  2 points) and BFS's projections within 50%; labels run Even / Slightly favors / Favors / Heavily favors.
- **Value over replacement (VORP):** the points a player should score from now to week 17 over the best player at his
  position likely to be on waivers in your league (in a 12-team league with one QB, two RB, two WR, one TE and a flex:
  about the 20th quarterback, the 61st running back and wide receiver, and the 20th tight end). On every player card,
  the Trade values chart and the trade analyzer.
- **Lineup fit:** trade suggestions count a player only if he would crack the lineup of the team that gets him (with
  your league linked, its best lineup in at least 35% of his remaining games). **Looking for: a QB** (or RB, WR, TE) in
  the trade analyzer lifts that rule for the position you need.
- The same value drives the Trade values chart, BFS rank on player cards, Find trades, the trade analyzer, the mock
  draft board, the draft guide, waiver targets and Ask BFS.

## BFS Originals: our own articles (`articles.py`)
Data-driven fantasy articles written by BFS's own writer (credited "BFS Data Desk"; no outside service, no key) and
published on their own, mixed into the News tab (gold "BFS Original" label, lead story while fresh, their own panel, a
Home card, and on each mentioned player's card). Each opens in a full-screen reader with linked players, a byline, the
time, update notes and sources, and has its own link (`#news/a/<id>`). Every number comes from BFS's projections and
lines, the official injury reports and the official box scores; no other site's text or pictures are used (an outlet's
report is linked as a source, never quoted).

Written like an analyst, not a stat sheet: each player's game opens with a verdict that matches the numbers ("stole the
show", "delivered", "cleared a low bar", "came up short", "had a modest day"), then the line in plain words ("caught all
four of his targets for 130 yards and a touchdown"), then what it means (the points against BFS's projection, a season
high, a bell-cow workload or a committee, a true number-one target share). Recaps tell the game: who struck first, the
score that put the winner ahead for good, and a second half that broke it open ("After halftime the Commanders
outscored the Eagles 14-0, with Rachaad White's 1-yard touchdown run"). Previews explain the Vegas line in words, and
late-week outlooks rank players against the whole week. Writer version 8 (November 2026); a writer change rewrites the
recaps still in their window.

| Article (Eastern time) | When it publishes |
|---|---|
| **Thursday outlook** (records and form, Vegas line, each team's fantasy outlook, injuries, start 'em / sit 'em, props to know, the score Vegas implies) | Thursday 8 AM, updated until kickoff |
| **Thursday recap** (scoreboard, how it happened, a fantasy breakdown for each team, stock up and down, waiver wire, looking ahead) | Friday 7 AM |
| **Injury report** (ruled out or doubtful and who moves up, still on injured reserve, questionables with kickoff times, quarterback situations) | Friday 5 PM, until the first Sunday kickoff |
| **Sunday outlook** (things to know, start 'em / sit 'em, game-by-game capsules, props to know) | Saturday 8 AM, updated until kickoff |
| **Sunday recap** (every score, the top performances, game by game, stock, injuries to watch, early waiver look, what is still to come) | once the afternoon games are final and their box scores are out |
| **Sunday night recap** | after the night game's box score is out |
| **Monday outlook** and **Monday recap** | Monday 8 AM (updated until kickoff), and after the Monday game |
| **Fantasy landscape** (MVPs, risers, fallers, injury fallout, waiver priorities, buy low / sell high, byes and best matchups ahead, BFS's calls scorecard) | Tuesday 10 AM, once the week is complete |
| **Other game days** (Saturday games late in the season, holidays, international games) | outlook that morning, recap the next |
| **Breaking news** (a relevant player ruled out or doubtful for his next game, out for the season, placed on or activated from injured reserve, traded or released) | on the next run after the news reaches BFS (every 2 hours for headlines, hourly on Sunday afternoons; every 6 hours for the official data) |

- **Publishes itself:** both workflows run `articles.py` and save `articles.json`, so new articles appear on the live site
  within about 2 hours of their time (an hour on Sunday afternoons). If the writer ever fails, the rest of the run still saves, the data run is marked
  failed at the end (GitHub emails you) and `status.json` shows `"articles": "failure"`.
- **Updated as news breaks:** outlooks and the injury report are rewritten when their facts change, with an "Updated:"
  note saying what changed. Recaps and breaking stories are written once.
- **Breaking news is checked before it runs:** a status counts only for the player the headline names ("Saquon Barkley
  set to play, DeVonta Smith ruled out" is about Smith; in "DeVonta Smith, Dontayvion Wicks ruled out" both are out),
  "doubtful" is its own status (never written as "ruled out"), a "ruled out" from during a game is about that game (not
  the next one), a report that names another week is about that week, a report that only says what could happen waits
  for confirmation, news counts only if it is under 48 hours old and first seen in the last 6 hours, at most 3 breaking
  stories a run and 12 a day. A negated ruling ("not ruled out yet") is never written up.
- **What the breaking story says:** who benefits (each teammate's place on the depth chart, "No. 2 running back", and
  whether he is likely on waivers), and a waiver call only when it means something: a teammate who projects as a starter
  that week (RB or WR 8+ points, TE 6+, QB 14+); when the news comes in between data updates (his projection still has
  him playing), the teammates' projections are labeled "before the news", the next running back on the depth chart is
  named as next in line for the carries, and a receiver's targets are said to spread out (no must-add) until the next
  update moves his work to them. The "it lowers the quarterback's ceiling" line runs only for a receiver with 18%+ of the
  targets or the team's best receiver. Ranks read "ranks 2nd among running backs" (not "RB2", which reads like a tier).
- **Wording:** phrases are not repeated within an article (the same verdict for two players, "was the story", picks
  another), game capsules say what each player did ("ran for 170 yards on 27 carries, with a touchdown"), "pulled away"
  is used only when the scoring says so, and a stock-up reason matches his volume ("only 6 carries and targets, so big
  plays did the work").
- **Corrections:** a breaking story that turns out wrong (a player "ruled out" for a week he then played, "done for the
  season" before he played again, or a story the checks above would now stop) is replaced by a correction under the
  same link, saying what was wrong. In November 2026 this corrected the stories written before the checks existed (the
  old tagging applied one player's status to everyone in a headline, and read in-game rulings as next week's; in a test
  on the site's own articles it found nine, among them Saquon Barkley and Puka Nacua "ruled out" for weeks they played).
  Each story keeps a copy of the report it came from, so the check still works after the report leaves the news feed.
  A second check on November 3, with the reports recovered from the site's history, corrected eight more: reports about
  week 7 and 8 games written up as the next week (Tyler Huntley, Hunter Henry, Jake Ferguson and Rashid Shaheed, hurt
  during those games, and Breece Hall twice), Emeka Egbuka's "doubtful" written as "ruled out", and Lamar Jackson "done
  for the season" from a report that said the injury could end his season (he went to injured reserve, at least four
  games).
- **Injuries are named by their source:** an official listing by its name ("questionable"); BFS's own estimate between
  reports by what really happened ("missed week 6, status not set yet"), so it never reads like an official listing.
- Articles older than 21 days are cleared. A failure here never stops scores, news or the page from saving.

## Trade analyzer and waivers
- **Trade analyzer** (Fantasy Help, and "Analyze in depth" on every offer in My League): a card for each player (BFS
  value, points a game, next 4 weeks, playoff weeks 15-17, bye, injury, usage signal, boom/bust, VORP and whether he
  would start for you), **Looking for** (lineup fit, or a QB, RB, WR or TE), the package math, the fairness checks, your
  starting lineup's change week by week, the other team's change, the roster spots each side must open or can fill,
  startable depth by position, and the single additions that would make an unfair offer fair.
- **Trade ideas (My League > Trades):** they show up on their own when the tab opens (no button needed; they are found
  again when a roster or your settings change). Each one is fair by BFS value and the projection check, puts every
  player in the lineup of the team that gets him, raises your rest-of-season lineup by more than 2 points without
  costing theirs more than 1, and comes with **Why it works**: the lineup points a week you add (at your thinnest spot,
  or how often he would start for you) and what the other team gets (lineup points, or the need it fills). Ideas that
  fill your own need or theirs rank higher, and one player you send appears in at most 3 ideas.
- **Waivers:** every target shows its BFS value, the value of the player you would drop, and a FAAB guide based on the
  lineup points he adds the rest of the season (30+ points: 25-40% of your budget; 15-30: 12-25%; 8-15: 5-12%;
  3-8: 1-5%; less: a minimum bid). Targets need a real role. With your league linked, "free" means not on a roster in
  it; without one, a player outside BFS's top 20 QB, 50 RB, 60 WR or 20 TE by rest-of-season value counts as likely
  free (BFS uses no outside roster rates).

## Look and pictures
- **Street art at night:** night mode is the default (the theme button offers day mode or your device's setting): a
  brick wall, two club spotlights, a faded BFS tag, spray-paint underlines, neon glow and marker-style tags. All of it
  stops for anyone who asks their device for less motion, and the heavy parts stay off on phones and low-power devices.
- **Player headshots and team logos (back since December 2026):** ESPN's, shown straight from ESPN's image server by each
  player's ESPN id (from nflverse's player table) and each team's ESPN abbreviation; nothing is copied into this
  repository. ESPN's headshots already have a clear background, so player cards show them as cut-outs in front of paint
  sprayed in the team's second color. A player without one (or when a picture does not load) gets a spray-paint stencil
  in his team's colors with his number, and a team logo that does not load falls back to BFS's own team badge.
  "Photos and logos" in the menu turns all of them off (BFS's badges and jerseys then). The Wikimedia Commons photo job
  (`photos.py`) and its photos are retired; a copy of the site that still has `photos/credits.json` uses those first.
- **Graffiti look (Nov 2026):** the logo is a football with "BFS" sprayed on by hand in pink (strokes, not a font, with
  overspray and drips); headings, tabs and buttons use Sedgwick Ave Display (SIL Open Font License, from Google Fonts),
  buttons and panels are cut by hand, page titles get a sprayed underline that drips, and BFS's own faded spray art sits
  on the wall behind the page (off in the lighter mode for slow phones). Numbers, tables, articles and small labels keep
  the clean fonts.
- **Readable text on every picture:** text on artwork sits on a dark scrim sized to the text block, so white text keeps
  at least 4.5:1 contrast, and text on team colors switches to dark ink where white would be hard to read.
- **Game cards** show both teams' logos and colors.

## Accounts (optional; about 10 minutes, free)
Without this the site works exactly as before: everything a visitor links or stars is saved in their own browser.
With it, the account button (top right) lets visitors create an account and get their leagues, team, favorites and
settings back on any device. Creating one requires ticking a box agreeing to the **Terms of Use** and **Privacy Policy**
(both open from the account panel and the footer, and directly at `…/#terms` and `…/#privacy`). Accounts are stored in a
free Google Firebase project that you own:
1. Go to [console.firebase.google.com](https://console.firebase.google.com), **Create a project** (any name; Google
   Analytics is not needed).
2. **Security > Authentication > Get started > Sign-in method:** enable **Email/password**, then **Save**.
3. **Databases & Storage > Firestore > Create database:** pick a location, choose **production mode**, create it. Open
   its **Rules** tab, replace everything with the contents of `firestore.rules` from this kit, and **Publish**. (These
   rules let each signed-in person read, save and delete only their own data, and keep the public members features
   below in line.) Put your own account's id (Authentication > Users > User UID, once you have made an account on your
   site) in `admin()` in `firestore.rules` and in `accounts.json` as `"admins": ["<your id>"]`, then publish the rules
   again: that account can approve pictures and review reported posts.
4. **Project settings** (gear icon) **> General > Your apps > Web app (</>)**: register an app (any nickname, no
   hosting needed) and copy the `firebaseConfig` snippet it shows.
5. In GitHub: **Settings > Secrets and variables > Actions > Variables > New repository variable**, name it
   `BFF_FIREBASE` and paste the snippet. Optional variables: `BFF_TERMS_STATE` (the state whose law governs the terms;
   California if not set) and `BFF_CONTACT` (an email address or link where people can reach you about their data).
6. Run **Update BFS** once. The account button now offers **Create account** and **Sign in**.

**Members (Nov 2026):** an account has a **username** (3-20 letters, numbers or underscores; swearing, slurs and
reserved names like "admin" or "BFS" are refused, and one person per name) and a **picture**: one of 16 BFS designs, or
their own picture (cropped and compressed on their device, up to 60 KB, stored in their profile; it shows to others only
after the site owner approves it, and changing it takes the approval away). Free Firestore only: no Cloud Storage, no
server code, no card on file.
- **Community tab:** everyone reads; a member with a username and a verified email (the site sends the link at sign-up)
  posts takes, mock trades (attached from the Trade Analyzer, with BFS's fairness call), parlays (attached from the
  betting slip, with BFS's chances) and lineup questions (with a screenshot). A content filter on the page, repeated in
  `firestore.rules` so a modified page cannot skip it, allows trash talk about teams and games ("fuck the chargers")
  but blocks slurs, sexual talk aimed at a person ("im gonna fuck you", also spelled with symbols or spaces), threats,
  explicit content, hate slogans, phone numbers, email addresses and links to unknown sites. One post every 20 seconds
  at most; three reports hide a post until the site owner reviews it; the author or the site owner deletes.
- **Spin Draft leaderboard:** members' best score ever and today's daily challenge (the first try counts), by scoring
  format, in the Spin Draft and the Community tab, under their usernames. A score that could not be saved (signed out,
  offline, no username yet) waits on the device and is sent at the next sign-in; the game says when a score is saved
  or why it is waiting.
- **Sign-up prompt:** after 5 minutes of use without an account, BFS asks the visitor to create one (or sign in); the
  prompt cannot be closed without an account. Search engines, ad crawlers and automated browsers never see it, so
  search listings and ads keep working.
- Deleting an account removes its profile, username, posts and leaderboard scores too. Tested end to end against a
  stand-in for Firebase (36 checks: sign-up, usernames, pictures, the filter, posting, reports, approvals, the
  leaderboard, the sign-up prompt and deleting an account).

The Firebase web config is not a secret (it is meant to be in web pages); the Firestore rules are what protect the
data. The free plan allows 50,000 reads and 20,000 writes a day, far more than a personal site needs. People can delete
their account and its data from the account panel. The Terms of Use and Privacy Policy are a plain-language starting
point, not legal advice: have a lawyer review them if the site grows.

## No outside timer
The old site had a Cloudflare Worker (`bff-timer`) that started the data jobs every 15 minutes, because GitHub's own
schedule can run late. It is retired: live scores now come from ESPN in each visitor's browser, so a late data job only
delays the projections by a few minutes. If the worker is still in your Cloudflare account, delete it (Workers & Pages >
bff-timer > Settings > Delete); it only pointed at the disabled repository.

## Runs by itself all year
- **Seasons roll over on their own.** `fetch_data.py` reads the NFL schedule to decide the season: in progress, about
  to start, or (after the last regular-season game) the next one. The model always learns from the 13 latest completed
  seasons and tests on the most recent, so each finished season joins on its own; nothing is tied to a year.
- **Offseason:** once a regular season ends, rankings, trade values and the mock draft are built from last season's data,
  rookies and players who changed teams come in through the rosters, and Scores says when the schedule usually arrives
  (May). When the schedule is published, week 1 projections, opponents, byes and prop lines appear automatically.
- **New players** join from rosters, depth charts and weekly stats; nobody keeps a list. Their ESPN headshots appear as
  soon as nflverse's player table has their ESPN id.
- **Health report:** after every data run `health.py` writes `status.json` (which steps worked, the season, the last good
  build). It is saved once a day (or whenever the page could not be saved), which also keeps GitHub from pausing the
  scheduled jobs (GitHub pauses them after 60 days without activity in a public repository).
- **Safe by default:** tested library versions are pinned in `requirements.txt` (the newest versions install if those
  ever stop installing); each run checks the page before saving and keeps the last good version if anything fails;
  missing or late data files are skipped and picked up on the next run; GitHub emails you if a run fails.
- **Efficient runs:** the model's features for the 13 completed seasons are built once a season (about 6 minutes) and
  cached between runs; after that each run downloads only the last five seasons. The score job downloads the season's
  stats and play-by-play only when a finished game still lacks its box score or scoring plays.
- **Prop lines close at kickoff:** a game's lines leave the betting page and Ask BFS the moment it kicks off.
- **When GitHub runs the schedule late:** GitHub starts scheduled workflows on a best-effort basis and can delay or drop
  runs when it is busy. Nothing breaks (each run catches up on everything since the last), and live scores never wait on
  it (they come from ESPN in the browser). No outside timer is used (see **No outside timer**).

## Predicted prop lines (`ff_lines.py`)
BFS predicts where books will post each line, from its own numbers only. These are predictions, not picks: BFS makes
no picks and suggests no parlays (the build-your-own slip stays, with each leg's chance from BFS's model). For
entertainment, 21+ where legal. Gambling problem? Call or text 1-800-MY-RESET (1-800-697-3738), the National Problem
Gambling Helpline.
- **The model line:** expected volume x efficiency x this game (opponent, Vegas implied team total), times a fixed factor,
  rounded down to .5. Two stats take one more step fit to real posted lines (`research/bt_lines_bff.py`): **passing
  yards** 0.1459 x the model line + 0.2713 x his season average + 0.4071 x the model line x (implied team total / 22 -
  1) + 130.705, and **receiving yards** 1.1093 x the model line (books post receiving lines about 11% above BFS's model),
  each rounded down to .5. Each was adopted only because it beat the plain model line on both samples of real lines,
  scored on players it never saw; the same kind of step did not help rushing yards or receptions, so those stay the
  model line. Passing touchdowns: 0.5 below 0.70 expected, 1.5 below 2.55, else 2.5.
- **How close (week 7 of 2026, real lines read by hand):** two samples, one book's lines read Oct 21-23 and each player's
  lowest and highest line across books on Sunday (scoresandodds.com), against BFS's own model lines. BFS's lines sat an
  average of 4.96 and 5.72 receiving yards from the books' (the books themselves sat 3.21 apart), 9.06 and 8.16 rushing
  yards (books 3.58), 0.60 receptions (books 0.40) and 7.43 and 9.20 passing yards (books 6.96); passing-TD lines matched
  21 of 25. Lines built from ESPN's and Sleeper's projections (what BFS used until November 2026) sat closer, by 1.4 to
  4.8 yards and 0.35 receptions: that is the cost of using only BFS's own numbers. **A correction:** the first version
  of this check (Nov 2) compared Sunday's real lines with the market lines BFS had published that day instead of BFS's
  own, which made BFS's own lines look closer than they are (it quoted 3.23 receiving yards); the numbers above are the
  corrected ones, and the passing-yard step was refit on BFS's own lines.
- **More props** (`research/bt_props_bff.py`): pass attempts (0.3856 x BFS's expected attempts + 20.26), completions
  (0.4581 x expected completions + 11.27), rush attempts and targets (BFS's expected volume, targets x 0.975), each
  rounded down to .5. Against week 7's real lines, scored on players they never saw: pass attempts 1.48 from the books'
  (books 1.12 apart), completions 1.02 (0.54), rush attempts 1.57 (0.52). Few books post targets, so those were set so
  overs hit about as often as receptions'. Interceptions and touchdowns are chances of 1 or more with fair odds:
  interceptions from projected attempts times the passer's rate (2026 games: expected 48.9% of passers to throw one,
  50.8% did), touchdowns from projected carries and targets at each position's rate, the Vegas team total and the
  player's own scoring history (2026: expected 22.2% to score, 22.4% did; 2025: 22.2% and 22.0%); 1st-half TD takes the
  share of touchdowns scored before halftime.
- **Chances:** "Over chance" on each passing, rushing and receiving line comes from how real results spread around
  projections like his (`prop_qs.json`), at BFS's expected value and BFS's line, pulled halfway toward 50% and kept within
  38-62% (BFS's projection is not a sure thing); passing TDs use the same with a Poisson count. For pass attempts,
  completions, rush attempts and targets it is how often overs hit at lines built this way in 2025-2026; touchdowns and
  interceptions are Poisson chances of 1 or more. At BFS's model lines (before the passing- and receiving-yard steps),
  2025 overs hit 46.8% for receptions, 44.4% for receiving yards, 49.1% for rushing yards, 50.0% for passing yards and
  47.2% for passing TDs. A line you type in (your book's) gets its chance by shifting ours by the usual spread of
  outcomes between the two lines.
- **Updates:** every 6 hours with the projections; the score job pulls a player's lines when he is reported out (as
  books do), never for a ruling during his last game. Each line keeps its opening number and the reason for every move.
- **To follow real sportsbook lines directly**, a licensed odds feed is needed (for example The Odds API, with a free
  tier and your own key); BFS does not scrape sportsbooks.

## BFS's AI (a free Cloudflare Worker, about 5 minutes)
Ask BFS understands questions in any wording through **BFS's AI server**, `ai/worker.js`: a Cloudflare Worker that runs
an open model on Cloudflare Workers AI: GLM-4.7-Flash (MIT, `@cf/zai-org/glm-4.7-flash`, thinking off), with Gemma 4
26B-A4B and gpt-oss-20b next in line. Cloudflare retires models (Qwen3 30B, the first one, on Nov 20, 2026, which made Ask
BFS fall back to its quick answers until the worker was updated); the worker now skips a retired model on its own. The page sends BFS's
rules, the facts for the question (BFS's numbers, calls and news for the players, teams and games it names) and the
last few messages; the reply streams back.
- **Checked against BFS:** every number in a reply must be in the facts and a start/sit verdict must match BFS's call
  (one retry each, then BFS's quick answer with the reason). If it needs a player the question did not name, it asks
  for him (LOOKUP) and gets his facts.
- **Free:** the free plan includes 10,000 Neurons a day (Cloudflare's pricing, Dec 2026: 5,500 Neurons per million
  tokens read and 36,400 per million written for GLM-4.7-Flash), roughly 250-300 answers a day. Past that, Workers AI refuses
  requests until 00:00 UTC (on the free plan it never bills), and Ask BFS gives its quick answers with a note until
  then. More needs the Workers Paid plan ($0.011 per 1,000 Neurons over the allowance).
- **Limits:** only `https://bengasparian.github.io` pages may call it (browsers enforce this; a script can fake it, and
  the most it can do is use up the day's allowance), requests and replies are capped, and one visitor gets about 20
  questions in 10 minutes (counted on each Cloudflare server, so it is a rough cap).
- **Privacy:** the Worker stores nothing and logs no questions; Cloudflare does not train models on Workers AI content
  or keep it after answering ([Cloudflare: data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/)).
  The site's privacy policy and Ask BFS's settings say what is sent. A visitor can choose **Quick answers only**.
- **Setup** (done Nov 7, 2026; model updated Dec 2, 2026): [dash.cloudflare.com](https://dash.cloudflare.com) > **Workers & Pages > Create >
  Worker**, name it `bff-ai`, **Deploy**; **Settings > Bindings > Add > Workers AI**, name `AI`; **Edit code**: replace
  the code with `ai/worker.js`, **Deploy**. Put its address in `accounts.json` as `"ai"`. Opening the address in a browser
  shows `BFS AI: alive`.
- Without an address (a copy of the site, or the claude.ai copy) Ask BFS gives quick answers, and a visitor with a
  capable device can still download an on-device AI (WebLLM; Qwen3.5 0.8B to 9B, 0.45 to 5.1 GB once, needs WebGPU).
- Tested: `tests/aisrvtest.py` (a stand-in for the server: what is sent, streaming, the checks, LOOKUP, follow-ups,
  out of answers, unreachable, quick answers only, copies without a server) and `tests/aitest.py` (the on-device AI).

## Updating an existing site to this version
If Claude has access to your repository it pushes updates itself. By hand: replace the files from this kit (everything
except your `*_history.json`, `lines.json`, `bet_inputs.json`, `articles.json`, `news.json`, `news_state.json`,
`ext.json` and `live.json`, which your workflows keep up to date), delete the retired `photos/` folder, `photos.py`,
`live_now.py`, `ads.json`, `ads.txt`, `cron/`, `bff/` and the workflows `.github/workflows/photos.yml` and `live.yml`, and
run **Update BFS** once.

## One-time setup (about 10 minutes)
This is how the live site was set up on December 2, 2026 (repository `bengasparian/bff`):
1. Sign in at github.com. **github.com/new**: name `bff`, **Public** (free GitHub Pages needs it), no README, no
   .gitignore, no license; **Create repository**.
2. Put the files in it (Claude pushed them; by hand: **uploading an existing file** and drag in this folder, then create
   `.nojekyll` and the two workflow files `.github/workflows/update.yml` and `scores.yml` with **Add file > Create new
   file**, since the web upload skips hidden folders).
3. **Settings > Actions > General > Workflow permissions:** **Read and write permissions**, **Save**.
4. **Settings > Pages:** Source **Deploy from a branch**, branch `main`, folder `/ (root)`, **Save**. The site is at
   `https://bengasparian.github.io/bfs/` a minute later.
5. **Actions** tab: if GitHub asks, **I understand my workflows, go ahead and enable them**. Then **Update BFS > Run
   workflow** (about 10 to 15 minutes the first time), and **Scores, news and lines > Run workflow** once.
6. Accounts (optional): the Firebase project's **Authentication > Settings > Authorized domains** must list
   `bengasparian.github.io` (it does; the old site used the same domain). Ask BFS's AI server accepts pages from
   `https://bengasparian.github.io` (its `ORIGINS`), which includes `/bff/`.

## Switches (repository variables)
Settings > Secrets and variables > Actions > Variables. Each takes effect on the next run of the workflow named.

| Variable | Value | Effect |
|---|---|---|
| `BFF_FIREBASE` | the `firebaseConfig` snippet | accounts on (or `accounts.json`, which this repository has) |
| `BFF_TERMS_STATE`, `BFF_CONTACT` | a state; an email or link | the terms' governing law; how people reach you about their data |
| `BFF_NEWS_LINKS` | `off` | no outside headline links (the next score run empties them) |

## Good to know
- GitHub Pages has a soft limit of 10 site builds per hour; BFS saves at most about twice an hour (Sunday afternoons) and
  usually a few times a day. GitHub can also delay scheduled runs at busy times.
- Final scores and box scores appear when nflverse publishes them, usually a few hours after a game; play-by-play and
  player stats by the next morning. Live scores come from ESPN every 30 seconds during games; kickoff times, Vegas lines
  and official finals every 2 hours (hourly on Sunday afternoons); projections every 6 hours. The page checks for new
  data every few minutes without reloading.
- A free GitHub Pages site is public. Leagues people import are saved only in their own browser (and their account).
- GitHub pauses scheduled workflows in a public repository after 60 days with no activity; the daily health report
  keeps the repository active. If updates ever stop, open **Actions** and re-enable the workflows.
- If a run fails, open it in the **Actions** tab to see the error. The usual cause is a data file that has not been
  published yet. The site keeps the last good version until the next run succeeds.

## Sources
- [nflverse](https://github.com/nflverse/nflverse-data) (CC BY 4.0): play-by-play, weekly stats, snap counts, rosters,
  depth charts, injury reports, the player table, and the [schedules](https://github.com/nflverse/nflverse-data/releases/tag/schedules)
  with final scores and Vegas spreads and totals.
- ESPN: weekly projections, live scores and box scores, player headshots and team logos, league linking (public APIs).
- [Sleeper](https://docs.sleeper.com): weekly projections, trending adds, league linking (public API).
- FantasyPros expert consensus, via [DynastyProcess](https://github.com/dynastyprocess/data): weekly and rest-of-season
  positional ranks.
- Headline links: [CBS Sports](https://www.cbssports.com/nfl/), [Pro Football Talk](https://www.nbcsports.com/nfl/profootballtalk),
  [RotoBaller](https://www.rotoballer.com/nfl), [PFF](https://www.pff.com/nfl), [Sharp Football Analysis](https://www.sharpfootballanalysis.com/).
- Research: ESPN's and Sleeper's past public projections and the FantasyPros consensus history, for the accuracy tests;
  real prop lines read by hand (Oct 2026) from a public props page and [scoresandodds.com](https://www.scoresandodds.com/nfl/props).
- Kicker and D/ST scoring: the common default league settings, as [Yahoo's help page](https://help.yahoo.com/kb/SLN6489.html)
  lists them.
- BFS's AI: GLM-4.7-Flash (MIT; Gemma 4 and gpt-oss-20b as fallbacks) on [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) (`ai/worker.js`), or
  [WebLLM](https://github.com/mlc-ai/web-llm) 0.2.86 running [Qwen3.5](https://huggingface.co/mlc-ai) on your device (Apache 2.0).
- Gambling help: the National Problem Gambling Helpline, [1-800-MY-RESET](https://ncpgambling.org/help-treatment/national-helpline-1-800-522-4700/).
- BFS is a free, non-commercial fan site, not affiliated with the NFL, its teams, or any source listed here.
