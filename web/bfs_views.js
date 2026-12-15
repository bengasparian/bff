/* BFS pages: Scores, Power Rankings (with each sport's own formula explained), Standings, Fantasy, UFC, Boxing, and the
   team, game, story and fighter pages. Numbers come from data/*.json (the data job) and ESPN's public API; this file
   only lays them out. The home page, each sport's News page and search are in bfs_news.js. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const f1=(v,d=1)=>v==null?'–':BFSC.fmt(v,d),sg=BFSC.sgn,pc=p=>p==null?'–':Math.round(p*100)+'%';
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return m<60?Math.max(1,Math.round(m))+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const unit=s=>({nhl:'goals',mlb:'runs'})[s]||'points';
const hs=(sport,id)=>`https://a.espncdn.com/i/headshots/${SP[sport].hs}/players/full/${id}.png`;
const face=(src,n)=>`<span class="bface"><img src="${E(src)}" alt="" loading="lazy" onerror="this.remove()"><i>${E((n||'?').split(' ').map(x=>x[0]).join('').slice(0,2))}</i></span>`;
const md=t=>E(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
const live=fn=>{clearTimeout(st.timer);const req=st.req;st.timer=setTimeout(()=>{if(req===st.req&&!document.hidden&&document.body.dataset.tab==='hub')fn()},30000)};
const ord=n=>n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th');
function tName(D,id,long){const t=(D&&D.teams||{})[id]||{};return (long?t.n:t.s)||t.n||t.ab||id}
function tLogo(D,id){const t=(D&&D.teams||{})[id]||{};return B.logo(t.logo,t.ab)}
function offNote(D,sport){return D&&D.state==='off'?`<div class="bxnote">The ${E(SP[sport].n)} season is over: these are the final ${E(D.slabel)} numbers. Everything switches to the new season by itself when its first games are played.</div>`:''}
const head=(t,sub)=>`<div class="bday"><h2>${t}</h2>${sub?`<span class="bmut">${sub}</span>`:''}</div>`;

// ---------------------------------------------------------------- Scores: one sport, any day; or every sport today
function dayNav(day){return `<div class="bdaynav"><button class="ghost" data-d="-1" aria-label="Previous day">‹</button><div class="bdays">${[-2,-1,0,1,2].map(k=>{const d=B.addDays(day,k);return `<button class="${k?'':'on'}" data-d="${k}">${k===0&&d===B.etDay()?'Today':E(B.niceDay(d))}</button>`}).join('')}</div><button class="ghost" data-d="1" aria-label="Next day">›</button>${day!==B.etDay()?'<button class="ghost bdtoday" data-d="0t">Today</button>':''}</div>`}
function wireDays(){setTimeout(()=>document.querySelectorAll('#hubbody .bdaynav [data-d]').forEach(b=>b.onclick=()=>{const k=b.dataset.d;st.day=k==='0t'?B.etDay():B.addDays(st.day,+k);B.refresh()}),0)}
B.render.scores=async sport=>{
 if(sport==='all'){
  const day=B.etDay(),list=['nfl','nba','nhl','ncaaf','ncaam','mlb','epl','laliga','bund','seriea','ligue1','ucl','mls','wnba','mma'];
  const [boards,datas]=await Promise.all([Promise.all(list.map(s=>B.scoreboard(s,day).catch(()=>[]))),Promise.all(list.map(s=>s==='mma'||!SP[s].team?null:B.data(s)))]);
  let html=head(`Today · ${E(B.niceDay(day))}`,'Live scores from ESPN · BFS win chances from BFS Power'),anyLive=false,n=0;
  list.forEach((s,i)=>{let G=boards[i]||[];if(!G.length)return;const D=datas[i];
   if(SP[s].coll){const top=new Set((D&&D.order||[]).slice(0,s==='ncaam'?40:30));const f=G.filter(g=>g.h&&g.a&&(g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id)));G=f.length?f:G.slice(0,12)}
   G=G.slice().sort((a,b)=>(a.state==='in'?0:a.state==='pre'?1:2)-(b.state==='in'?0:b.state==='pre'?1:2)||new Date(a.date)-new Date(b.date));
   if(G.some(g=>g.state==='in'))anyLive=true;n+=G.length;
   const more=s==='mma'?'events':'scores';
   html+=`<section class="bsec"><div class="bsech"><h3><a href="#s/${s}/${more}">${E(SP[s].n)}</a></h3><a class="bmore" href="${s==='nfl'?'#live':`#s/${s}/${more}`}">All ${E(SP[s].s||SP[s].n)} →</a></div><div class="sglist">${G.slice(0,s==='ncaam'?16:24).map(g=>B.gameCard(s,g,D)).join('')}</div></section>`});
  if(!n)html+=`<div class="panel">No games on ESPN's schedule today.</div>`;
  if(anyLive)live(()=>B.render.scores('all').then(h=>{if(document.body.dataset.tab==='hub'&&st.view==='scores'&&st.sport==='all')$('hubbody').innerHTML=h}));
  return html}
 st.day=st.day||B.etDay();const day=st.day;
 const [G,D]=await Promise.all([B.scoreboard(sport,day).catch(e=>({err:e})),B.data(sport)]);
 wireDays();const nav=dayNav(day);
 if(G&&G.err)return nav+`<div class="panel">ESPN's scoreboard did not load (${E(G.err.message)}). <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`;
 let list=G;if(SP[sport].coll&&st.top25!==false){const top=new Set((D&&D.order||[]).slice(0,25));list=G.filter(g=>g.h&&g.a&&(g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id)))}
 list=list.slice().sort((a,b)=>(a.state==='in'?0:a.state==='pre'?1:2)-(b.state==='in'?0:b.state==='pre'?1:2)||new Date(a.date)-new Date(b.date));
 const tog=SP[sport].coll?`<div class="pills btog"><button class="${st.top25!==false?'on':''}" onclick="BFSV.top25(true)">Ranked teams</button><button class="${st.top25===false?'on':''}" onclick="BFSV.top25(false)">All ${G.length} games</button></div>`:'';
 if(G.some(g=>g.state==='in'))live(B.refresh);
 const acc=D&&D.acc&&D.acc.all;
 return nav+tog+(list.length?`<div class="sglist">${list.map(g=>B.gameCard(sport,g,D)).join('')}</div>`:`<div class="panel">No ${E(SP[sport].n)} games${SP[sport].coll&&st.top25!==false&&G.length?' with ranked teams':''} on this day.</div>`)
  +(acc&&acc.n?`<p class="bmut bfoot">BFS picks this season: <b>${acc.right}-${acc.n-acc.right}</b> (${acc.pct}%), each made before the game from earlier results only. <a href="#s/${sport}/power">How BFS Power works →</a></p>`:'')};
window.BFSV={top25(v){st.top25=v;B.refresh()}};

// ---------------------------------------------------------------- Power Rankings: each sport's own formula, explained
const LEAGUE={nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB',wnba:'WNBA',ncaaf:'FBS college football',ncaam:'Division I college basketball'};
function formula(sport,D){
 const M=D.model||{},w=M.w||{},rp=M.rp||{},el=M.elo||{},u=unit(sport),s=M.s||1;
 const cap=rp.cap>=40?'every point of margin counts the same (tests found no gain from shrinking blowouts in this sport)':`margins are squeezed past about ${f1(rp.cap,1)} ${u}, so running up the score counts little more than a comfortable win`;
 const half=rp.half>=400?'games count close to evenly through the season':`a game ${Math.round(rp.half)} days old counts half as much as tonight's`;
 const ridge=`<li><b>The BFS rating</b>: a regression of every game's scoring margin on the two teams plus a home edge. ${cap}${rp.win_w?`; a win also earns ${f1(rp.win_w,2)} ${u}, because winning close games is partly skill`:''}; ${half}; last season counts ${Math.round((rp.carry||0)*100)}% as much as this one, so early-season numbers do not swing wildly.</li>`;
 const elo=`<li><b>An Elo rating</b> (the system chess uses, as FiveThirtyEight adapted it for sports, K = ${el.K}): every result moves both teams by how surprising it was, scaled by the margin; each new season starts ${Math.round((el.revert||0)*100)}% of the way back to average.</li>`;
 const toP=v=>f1(v/s,2);
 const c=M.c||[];
 let comps='',note='';
 if(sport==='nfl'){
  comps=ridge+elo+`<li><b>A market rating</b>: the same kind of regression run on every earlier game's closing point spread instead of its score, so BFS knows how the betting market has priced each team lately. Testing showed it carries information the scores alone miss (injuries, quarterback changes).</li>`;
  note=`<p><b>Game picks with a betting line:</b> when a game has a line, BFS's win chance comes from the line plus its own ratings. Tested on every 2019–2025 game, the line alone was the most accurate single number, and adding BFS's ratings made it slightly sharper again on some games while staying honest on the rest (see the table). That is why BFS's NFL picks now track the market closely.</p>`}
 else if(sport==='nhl'){comps=ridge+elo+`<li><b>A shot rating</b>: the same regression on each game's shots-on-goal margin. Over a few weeks, goals carry a lot of luck (hot goalies, shooting streaks); shots show who is really controlling games, so they predict the next games better. A shootout win counts as a quarter-goal margin.</li>`}
 else if(sport==='mlb'){comps=elo+ridge;note=`<p><b>Baseball is different:</b> in testing on 2022–2026, the run-margin regression added almost nothing once Elo was in (weight ${f1(w.a,3)}), so BFS MLB Power is essentially a slow-moving Elo: one baseball game says little about a team, which is also why even the best teams lose 60 times a season.</p>`}
 else if(sport==='ncaam'){comps=ridge;note=`<p><b>College hoops:</b> Elo added nothing in testing (weight ${f1(w.b,3)}), so BFS CBB Power is the margin regression alone, plus rest. With 360-plus teams who mostly play their own conference, a margin-based rating is the best way to compare teams who never meet.</p>`}
 else if(sport==='ncaaf'){comps=ridge+elo;note=`<p><b>College football:</b> the margin regression does nearly all the work (Elo's weight is ${f1(w.b,4)}); with only 12 games, every result matters and blowouts of weak teams are told apart from wins over good ones through the schedule.</p>`}
 else if(sport==='wnba'){comps=ridge+elo;const TM=(M.test&&M.test.methods)||{},el2=TM.Elo,fn=TM['BFS Power (final)'];
  note=el2&&fn?`<p><b>The WNBA:</b> with only ${(D.order||[]).length} teams and a short season, the test was close. On ${fn.games.toLocaleString()} games from ${M.test.seasons[0]}–${M.test.seasons[1]}, Elo alone picked ${(el2.picked*100).toFixed(1)}% right (log loss ${el2.logloss.toFixed(4)}) and BFS Power ${(fn.picked*100).toFixed(1)}% (${fn.logloss.toFixed(4)}), a near tie, but BFS Power ranked teams better against how the rest of each season went (${fn.rank_acc.toFixed(3)} against ${el2.rank_acc.toFixed(3)}), so the site uses it.</p>`:''}
 else if(sport==='nba'){comps=ridge+elo;note=`<p><b>Who is out:</b> Power is a team's strength with its usual players. For each game coming up, BFS also checks ESPN's injury report: every regular listed as out (60% of his team's games, 15+ minutes a game) takes his average Game Score off his team's chances. Tested on 2015–2020 and checked on 2021–2025, this made the picks clearly better: on top of Elo, log loss fell from 0.628 to 0.618 and the share picked right rose from 64.8% to 65.6%. Players listed day-to-day are not counted until they are ruled out.</p>`}
 else comps=ridge+elo;
 if(sport==='nhl')note=(note||'')+`<p><b>Who is out:</b> for each game coming up, BFS checks ESPN's injury report: every regular skater listed as out (60% of his team's games, 12+ minutes a game) takes his average Game Score (goals, assists, shots, blocks, penalties and plus-minus, weighted as in Dom Luszczyszyn's hockey Game Score) off his team's chances. Tested on 2012–2019 and checked on 2022–2026, it helped a little but reliably: log loss 0.6665 → 0.6647 and 58.7% → 59.4% picked right on top of Elo. Starting goalies are not counted: they are announced too late, and backups did not test as a reliable signal.</p>`;
 const rest=sport==='nfl'||sport==='ncaaf'?`Rest: the difference in days off between the teams (a week off helps).`:`Rest: back-to-backs${c[0]!=null?` (worth ${toP(Math.abs(c[0]))} ${u} against a rested team)`:''} and extra days off${c[1]!=null?` (${toP(Math.abs(c[1]))} ${u} a day, up to 4)`:''}.`;
 const parts=[`${f1(w.a,4)} × BFS rating`,`${f1(w.b,4)} × Elo gap ÷ 25`].concat(w.k?[`${f1(w.k,4)} × ${M.aux==='shots'?'shot rating':'market rating'}`]:[]);
 return `<p><b>BFS ${E(SP[sport].s||SP[sport].n)} Power</b> is how many ${u} better than an average ${E(LEAGUE[sport])} team a team is on a neutral field. It is built from:</p><ol>${comps}</ol>
 <p>The weights come from a logistic regression fit on past seasons only (never the seasons used to test it): Power = (${parts.join(' + ')}) ÷ ${f1(s,4)}. A game's win chance is 1 / (1 + e<sup>−z</sup>) with z = ${f1(s,4)} × (Power gap + home edge of ${f1(M.hfa,2)} ${u}) plus rest. ${rest}</p>${note}`}
function accBox(sport,D){
 const T=D.model&&D.model.test,a=D.acc||{};const M=T&&T.methods||{};const names=Object.keys(M);
 const row=(k,m,me)=>`<tr class="${me?'bxme':''}"><td>${E(k)}</td><td>${m.picked!=null?(m.picked*100).toFixed(1)+'%':'–'}${m.bfs_same!=null?` <small class="bmut">(${m.games.toLocaleString()} games with a ranked team; BFS: ${(m.bfs_same*100).toFixed(1)}%)</small>`:''}</td><td>${m.logloss!=null?m.logloss.toFixed(3):'–'}</td><td class="hm">${m.rank_acc!=null?m.rank_acc.toFixed(3):'–'}</td></tr>`;
 const aux=D.model&&D.model.aux,X=(D.model&&D.model.extra)||{};
 let rows=names.map(k=>row(k==='BFS Power (final)'?(aux?'BFS Power without the '+(aux==='shots'?'shot':'market')+' rating':'BFS Power'):k,M[k],/BFS/.test(k)&&!aux)).join('');
 if(aux==='shots'&&X['BFS + shot rating'])rows+=row('BFS Power with the shot rating (used now)',X['BFS + shot rating'],1);
 if(aux==='market'){if(X['BFS + market rating'])rows+=row('BFS Power with the market rating (rankings)',X['BFS + market rating'],1);if(X['BFS + spread'])rows+=row("BFS with the game's betting line (game picks)",X['BFS + spread'],1)}
 return `<details class="panel bexp"><summary><b>How BFS ${E(SP[sport].s||SP[sport].n)} Power works, and how accurate it is</b></summary>
 ${formula(sport,D)}
 ${T&&T.seasons?`<p>Tested on the ${T.seasons[0]}–${T.seasons[1]} seasons, every game predicted from earlier games only. Lower log loss is better (it punishes confident misses). Ranking accuracy: how well each method's ranking matched each team's scoring margin over the rest of the season (1 = perfect).${SP[sport].coll?' In college, raw margins over the rest of a season depend a lot on each conference\'s schedule, so that measure says less there than the game-by-game test.':''}</p>
 <div class="btw"><table class="bxt"><thead><tr><th>Method</th><th>Picked right</th><th>Log loss</th><th class="hm">Ranking accuracy</th></tr></thead><tbody>${rows}</tbody></table></div>`:''}
 ${aux==='shots'&&X['BFS + shot rating']?`<p class="bmut">The shot rating was tested on the same ${X['BFS + shot rating'].games.toLocaleString()} games (2022–2026): log loss ${X['BFS (rating + Elo + rest)'].logloss.toFixed(4)} without it, ${X['BFS + shot rating'].logloss.toFixed(4)} with it.</p>`:''}
 ${aux==='market'&&X.Vegas?`<p class="bmut">For comparison, the betting line alone on the same ${X.Vegas.games.toLocaleString()} games: ${(X.Vegas.picked*100).toFixed(1)}% picked right, log loss ${X.Vegas.logloss.toFixed(3)}. BFS uses the market because, honestly, it is the best single predictor in the NFL.</p>`:''}
 ${a.all&&a.all.n?`<p>This season so far: <b>${a.all.right} of ${a.all.n}</b> games picked right (${a.all.pct}%), log loss ${a.all.ll}. Last 7 days: ${a.d7&&a.d7.n?`${a.d7.right} of ${a.d7.n}`:'no games'}.</p>`:''}</details>`}
B.render.power=async sport=>{
 if(sport==='all'){const L=B.TEAMS;const Ds=await Promise.all(L.map(s=>B.data(s)));
  return `<div class="bgrid2">${L.map((s,i)=>{const D=Ds[i];if(!D)return '';return `<div class="panel"><h3><a href="#s/${s}/power">${E(SP[s].n)}</a> <small class="bmut">${E(D.slabel)}${D.state==='off'?' final':''}</small></h3><ol class="bmini">${D.order.slice(0,10).map(t=>{const m=D.teams[t];return `<li><a href="#team/${s}/${E(t)}">${tLogo(D,t)}<span>${E(tName(D,t))}</span><small>${E(m.rec)}</small><b>${sg(m.P)}</b></a></li>`}).join('')}</ol><a class="bmore" href="#s/${s}/power">Full rankings →</a></div>`}).join('')}</div>`}
 const D=await B.data(sport);if(!D)return '<div class="panel">The rankings are not available right now.</div>';
 const ap=D.polls&&(D.polls['AP Top 25']||Object.values(D.polls)[0])||null;
 const confs=[...new Set(D.order.map(t=>D.teams[t].conf).filter(Boolean))].sort();
 const q=(st.pq||'').toLowerCase(),cf=st.pconf||'';
 const rows=D.order.filter(t=>{const m=D.teams[t];return (!q||(m.n||'').toLowerCase().includes(q))&&(!cf||m.conf===cf)}).slice(0,SP[sport].coll&&!q&&!cf?100:400).map(t=>{const m=D.teams[t],ch=m.rk7?m.rk7-m.rk:0;
  return `<tr><td class="bxr">${m.rk}<i class="bch ${ch>0?'bxup':ch<0?'bxdn':''}">${ch>0?'▲'+ch:ch<0?'▼'+(-ch):''}</i></td><td class="btm"><a href="#team/${sport}/${E(t)}">${tLogo(D,t)}<span><b class="hm2">${E(m.n||m.ab)}</b><b class="sm2">${E(m.s||m.n||m.ab)}</b>${m.conf?`<small>${E(m.conf)}</small>`:''}</span></a></td>${ap?`<td class="hm">${ap[t]||''}</td>`:''}<td>${E(m.rec)}</td><td class="bpw">${sg(m.P)}</td><td class="hm">${sg(m.off)}</td><td class="hm">${sg(m.def)}</td><td class="hm">${sg(m.sos)}</td><td class="hm">${E(m.l10||'')}</td><td class="hm">${E(m.strk||'')}</td><td class="hm">${BFSC.spark(m.hist,m.c)}</td></tr>`}).join('');
 setTimeout(()=>{const i=$('bpq');if(i){i.value=st.pq||'';i.oninput=()=>{st.pq=i.value;clearTimeout(st.pqt);st.pqt=setTimeout(()=>{B.render.power(sport).then(h=>{$('hubbody').innerHTML=h;const j=$('bpq');j.focus();j.setSelectionRange(j.value.length,j.value.length)})},250)}}
  const s=$('bpc');if(s)s.onchange=()=>{st.pconf=s.value;B.refresh()}},0);
 return `${offNote(D,sport)}${head(`BFS ${E(SP[sport].s||SP[sport].n)} Power Rankings <small class="bmut">${E(D.slabel)}</small>`,`Updated ${E(ago(D.at))}`)}
 ${accBox(sport,D)}
 ${SP[sport].coll?`<div class="bfilt"><input id="bpq" class="find" placeholder="Find a team" autocomplete="off"><select id="bpc"><option value="">All conferences</option>${confs.map(c=>`<option ${c===cf?'selected':''}>${E(c)}</option>`).join('')}</select></div>`:''}
 <div class="btw"><table class="bxt bpow"><thead><tr><th title="Rank, and the change from a week ago">Rk</th><th>Team</th>${ap?'<th class="hm">AP</th>':''}<th>Record</th><th title="${E(unit(sport))} better than an average team on a neutral field">Power</th><th class="hm" title="Scoring vs average, opponents and home edge removed">Off</th><th class="hm" title="Points allowed vs average (+ is better)">Def</th><th class="hm" title="Average BFS Power of opponents so far">SOS</th><th class="hm">L10</th><th class="hm">Strk</th><th class="hm">Season</th></tr></thead><tbody>${rows}</tbody></table></div>
 <p class="bmut bfoot sm2">Tap a team for its offense, defense, schedule and every game with BFS's pre-game odds.</p>`};

// ---------------------------------------------------------------- Team page
B.showTeam=async(sport,id)=>{
 B.ov('<div class="bload">Loading…</div>','team');const [D,S]=await Promise.all([B.data(sport),B.data('stories')]);const m=D&&D.teams[id];if(!m){B.ov('<div class="panel">Team not found.</div>');return}
 const G=D.games.filter(g=>g[2]===id||g[3]===id).map(g=>{const home=g[2]===id,ms=home?g[4]:g[5],ts=home?g[5]:g[4],p=g[6]==null?null:home?g[6]:1-g[6];return {id:g[0],t:g[1],opp:home?g[3]:g[2],home:home&&!g[8],ms,ts,p,post:g[7]}});
 const N=(D.next||[]).filter(g=>g.h===id||g.a===id);
 const d0=t=>new Date((t-0)*864e5+Date.UTC(2000,0,1)).toLocaleDateString(undefined,{month:'short',day:'numeric'});
 const right=G.filter(g=>g.p!=null&&g.ms!==g.ts&&((g.p>.5)===(g.ms>g.ts))).length,dec=G.filter(g=>g.p!=null&&g.ms!==g.ts).length;
 const chart=BFSC.draw({type:'line',title:`BFS Power through the ${D.slabel} season`,y:`${unit(sport)} vs average`,series:[{name:m.s||m.ab,color:m.c,pts:m.hist}]});
 const sts=(S&&S.stories||[]).filter(s=>s.sport===sport&&(s.team===id||(s.teams||[]).includes(id))).slice(0,4);
 B.ov(`<div class="tmh" style="--tc:${BFSC.vis(m.c,m.c2)}">${B.logo(m.logo,m.ab,'tlb')}<div><h2>${E(m.n)}</h2><div class="bmut">${E(m.conf||SP[sport].n)} · ${E(m.rec)}${m.strk?' · '+E(m.strk):''}</div></div><div class="tmp"><b>${sg(m.P)}</b><small>BFS Power · ${ord(m.rk)}</small></div></div>
 <div class="bstat">${[['Offense',sg(m.off)],['Defense',sg(m.def)],['Schedule faced',sg(m.sos)],['Margin per game',sg(m.mov)],['Expected win %',m.pyth!=null?pc(m.pyth):'–'],['Wins vs expected',m.luck!=null?sg(m.luck):'–']].map(x=>`<div><small>${x[0]}</small><b>${x[1]}</b></div>`).join('')}</div>
 <p class="bmut">Offense and defense: ${unit(sport)} scored and allowed per game compared with an average team, adjusted for opponents and home games. Expected win %: what the scoring margin usually produces (Pythagorean formula fit on past seasons). Wins vs expected: positive means more wins than the margin explains (often close-game luck).</p>
 ${chart}
 ${N.length?`<h3>Coming up</h3><div class="sglist">${N.map(g=>{const home=g.h===id,o=home?g.a:g.h,p=g.p==null?null:home?g.p:1-g.p;return `<a class="tmrow" href="#g/${sport}/${E(g.id)}"><span class="tmd">${d0(g.t)}</span><span class="btm2">${home?'vs':'at'} ${tLogo(D,o)} ${E(tName(D,o))}</span><b class="tmr">${pc(p)}</b><span class="tmo"><small>BFS win chance${g.line?` · line ${E(g.line)}`:''}${g.tv?` · ${E(g.tv)}`:''}</small></span></a>`}).join('')}</div>`:''}
 <h3>Results <small class="bmut">BFS picked ${right} of ${dec} right · tap a game for its box score</small></h3><div class="sglist">${G.slice().reverse().map(g=>{const r=g.ms>g.ts?'W':g.ms<g.ts?'L':'T';return `<a class="tmrow" href="#g/${sport}/${E(g.id)}"><span class="tmd">${d0(g.t)}</span><span class="btm2">${g.home?'vs':'at'} ${tLogo(D,g.opp)} ${E(tName(D,g.opp))}${g.post?' <small class="bmut">playoffs</small>':''}</span><b class="tmr r${r==='T'?'D':r}">${r} ${g.ms}-${g.ts}</b><span class="tmo"><small>BFS before: ${pc(g.p)} to win${g.p!=null&&g.ms!==g.ts?((g.p>.5)===(g.ms>g.ts)?' ✓':' ✗'):''}</small></span></a>`}).join('')||'<p class="bmut">No games yet this season.</p>'}</div>
 ${sts.length?`<h3>Stories</h3><div class="nlist">${sts.map(s=>BFS.storyRow(s)).join('')}</div>`:''}`,'team')};

// ---------------------------------------------------------------- Game page (ESPN summary, in the browser)
B.showGame=async(sport,id)=>{
 B.ov('<div class="bload">Loading the box score…</div>','game');
 let d;try{const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/summary?event=${encodeURIComponent(id)}`);d=await r.json()}catch(e){B.ov(`<div class="panel">ESPN's box score did not load. <button class="ghost" onclick="BFS.showGame('${sport}','${E(id)}')">Try again</button></div>`,'game');return}
 const D=sport==='mma'?null:await B.data(sport);const h=d.header||{},c=(h.competitions||[])[0]||{},ty=(c.status||{}).type||{};
 const cs=(c.competitors||[]).slice().sort((x,y)=>x.homeAway==='away'?-1:1);
 const g={id,h:null,a:null,neutral:c.neutralSite,date:c.date};cs.forEach(x=>{const t={id:B.tid(sport,x.team),ab:x.team.abbreviation,n:x.team.displayName,logo:(x.team.logos||[{}])[0].href||x.team.logo,c:x.team.color,c2:x.team.alternateColor,score:x.score,rec:((x.record||[])[0]||{}).summary};g[x.homeAway==='home'?'h':'a']=t});
 const p=B.bfsOdds(sport,g,D);
 const tl=t=>t&&D&&D.teams&&D.teams[t.id]?`#team/${sport}/${E(t.id)}`:'';
 let html=`<div class="gmh">${cs.map(x=>{const t=g[x.homeAway==='home'?'h':'a'],L=tl(t);return `<${L?`a href="${L}"`:'div'} class="gmt">${B.logo(t.logo,t.ab,'tlb')}<b>${E(t.n)}</b><small class="bmut">${E(t.rec||'')}</small><span class="gms">${E(x.score??'')}</span></${L?'a':'div'}>`}).join('<div class="gmv">'+E(ty.shortDetail||'')+'</div>')}</div>`;
 // players in the box score open their BFS player page (fantasy data for the NBA, NHL and MLB; the NFL tools for the NFL)
 const F=['nba','nhl','mlb'].includes(sport)?await B.data(sport+'_fantasy'):null,FI=new Set(F?F.players.map(p=>String(p.id)):[]);
 let NF=null;if(sport==='nfl'&&typeof PI!=='undefined'){NF={};Object.values(PI).forEach(p=>{if(p&&p.eid)NF[String(p.eid)]=p.id})}
 const plink=id=>id?`#p/${sport}/${E(id)}`:'';   // box scores open the player profile (the fantasy card is one tap from there)
 const top=html;let S='',BX='',PL='',TS='',MU='';
 // the line score: points by period
 const ls=cs.map(x=>(x.linescores||[]).map(l=>l.displayValue??l.value));const np=Math.max(0,...ls.map(a=>a.length));
 if(np){const pn=i=>sport==='nhl'?(i<3?['1st','2nd','3rd'][i]:i===3?'OT':'SO'):sport==='mlb'?String(i+1):['nba','wnba','nfl','ncaaf'].includes(sport)?(i<4?'Q'+(i+1):'OT'+(i>4?i-3:'')):sport==='ncaam'?(i<2?['1st','2nd'][i]:'OT'+(i>2?i-1:'')):String(i+1);
  const extra=sport==='mlb'?['H','E']:[];const ex=(x,k)=>{const s=((x.statistics||[]).find(t=>t.abbreviation===k||t.name===(k==='H'?'hits':'errors'))||{}).displayValue;return s??''};
  S+=`<h3>Line score</h3><div class="btw"><table class="bxt gls"><thead><tr><th></th>${Array.from({length:np},(_,i)=>`<th>${pn(i)}</th>`).join('')}<th>${sport==='mlb'?'R':'T'}</th>${extra.map(k=>`<th>${k}</th>`).join('')}</tr></thead><tbody>${cs.map((x,j)=>`<tr><td><b>${E(x.team.abbreviation)}</b></td>${Array.from({length:np},(_,i)=>`<td>${E(ls[j][i]??'')}</td>`).join('')}<td><b>${E(x.score??'')}</b></td>${extra.map(k=>`<td>${E(ex(x,k))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
 // MLB: who is pitching
 const prob=cs.map(x=>((x.probables||[])[0]||{}).athlete).filter(Boolean);if(prob.length&&ty.state==='pre')S+=`<h3>Probable pitchers</h3><div class="glead">${cs.map(x=>{const a=((x.probables||[])[0]||{}).athlete;return a?`<a href="${plink(a.id)}">${face((a.headshot&&a.headshot.href)||hs(sport,a.id),a.displayName)}<span><b>${E(a.displayName)}</b><small class="bmut">${E(x.team.abbreviation)}${(x.probables[0].statistics||[]).length?' · '+E(x.probables[0].statistics.map(s=>s.displayValue+' '+(s.abbreviation||'')).join(', ')):''}</small></span></a>`:''}).join('')}</div>`;
 // the win-probability chart (ESPN's play-by-play model), when ESPN has one
 const wp=(d.winprobability||[]).filter(x=>x.homeWinPercentage!=null);
 if(wp.length>5){const n=wp.length,W=640,H=190,X=i=>8+(W-16)*i/(n-1),Y=v=>10+(H-20)*(1-v);const pts=wp.map((x,i)=>`${X(i).toFixed(1)},${Y(x.homeWinPercentage).toFixed(1)}`).join(' ');
  const hc='#'+(g.h.c||'3ddc97'),ac='#'+(g.a.c||'ff6b6b'),last=wp[n-1].homeWinPercentage,cid='wpc'+Math.random().toString(36).slice(2,7);
  S+=`<div class="panel gwinp"><h3>Win probability <small class="bmut">ESPN's in-game model</small></h3><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${E(g.h.ab)} win probability over the game, now ${Math.round(100*last)}%"><defs><clipPath id="${cid}a"><rect x="0" y="0" width="${W}" height="${Y(.5)}"/></clipPath><clipPath id="${cid}b"><rect x="0" y="${Y(.5)}" width="${W}" height="${H}"/></clipPath></defs>
   <polygon points="${X(0)},${Y(.5)} ${pts} ${X(n-1)},${Y(.5)}" fill="${E(hc)}" opacity=".55" clip-path="url(#${cid}a)"/><polygon points="${X(0)},${Y(.5)} ${pts} ${X(n-1)},${Y(.5)}" fill="${E(ac)}" opacity=".55" clip-path="url(#${cid}b)"/>
   <line x1="0" x2="${W}" y1="${Y(.5)}" y2="${Y(.5)}" class="bz" stroke-dasharray="4 4"/><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.6"/>
   <text x="12" y="24" class="bv">${E(g.h.ab)} 100%</text><text x="12" y="${H-14}" class="bv">${E(g.a.ab)} 100%</text><text x="${W-12}" y="${Math.min(H-14,Math.max(24,Y(last)-8))}" text-anchor="end" class="bv"><tspan font-weight="800">${E(last>=.5?g.h.ab:g.a.ab)} ${Math.round(100*Math.max(last,1-last))}%</tspan></text></svg>
   <p class="bmut">Left to right is the game. Above the dashed middle line the ${E(g.h.n)} were favored, below it the ${E(g.a.n)}; the farther from the line, the surer it looked. Big jumps are the swing plays.</p></div>`}
 if(p!=null)S+=BFSC.draw({type:'odds',title:ty.state==='pre'?'BFS win chances':'BFS win chances before the game',rows:[{k:g.a.ab,v:1-p,c:g.a.c},{k:g.h.ab,v:p,c:g.h.c}]});
 const nx=D&&(D.next||[]).find(x=>String(x.id)===String(id));if(p!=null&&nx&&nx.out&&((nx.out.h||[]).length||(nx.out.a||[]).length))S+=`<p class="bmut gout">BFS's chance counts who is out (ESPN's injury report): ${[[g.a,nx.out.a],[g.h,nx.out.h]].filter(x=>(x[1]||[]).length).map(([t,L])=>`${E(t.ab)} without ${E(L.join(', '))}`).join('; ')}. ${sport==='nhl'?'In BFS\'s tests on 2022-2026 NHL games, counting the regular skaters who sat made the picks a little better (log loss 0.6665 → 0.6647 on top of Elo).':'In BFS\'s tests on 2021-2025 NBA games, counting the regulars who sat made the picks better (log loss 0.628 → 0.618 on top of Elo).'}</p>`;
 const pc0=(d.pickcenter||[])[0];if(pc0&&(pc0.details||pc0.overUnder!=null))S+=`<p class="bmut">Betting line: ${E(pc0.details||'')}${pc0.overUnder!=null?` · total ${E(pc0.overUnder)}`:''}${pc0.provider&&pc0.provider.name?` (${E(pc0.provider.name)})`:''}</p>`;
 // game leaders
 const LD=(d.leaders||[]).filter(t=>(t.leaders||[]).some(c=>(c.leaders||[]).length));
 if(LD.length)S+=`<h3>Game leaders</h3><div class="gleads">${LD.map(t=>`<div class="panel"><h4>${B.logo((t.team&&(t.team.logo||((t.team.logos||[{}])[0]||{}).href))||'',t.team&&t.team.abbreviation)} ${E(t.team&&(t.team.displayName||t.team.abbreviation)||'')}</h4>${(t.leaders||[]).filter(c=>(c.leaders||[]).length).slice(0,4).map(c=>{const l=c.leaders[0],a=l.athlete||{};return `<a class="glrow" href="${plink(a.id)}">${face((a.headshot&&a.headshot.href)||hs(sport,a.id),a.displayName)}<span><small class="bmut">${E(c.displayName||c.name)}</small><b>${E(a.shortName||a.displayName||'')}</b><small>${E(l.displayValue||'')}</small></span></a>`}).join('')}</div>`).join('')}</div>`;
 const art=d.article||(d.news&&(d.news.articles||[])[0]);if(art&&art.headline)S+=`<div class="panel grecap"><small class="bmut">${ty.state==='post'?'Recap':'Preview'} · ESPN</small><b>${E(art.headline)}</b>${art.description?`<p>${E(art.description)}</p>`:''}${art.links&&art.links.web&&art.links.web.href?`<a href="${E(art.links.web.href)}" target="_blank" rel="noopener">Read on ESPN →</a>`:''}</div>`;
 const bx=d.boxscore||{};
 if((bx.teams||[]).length===2){const T=bx.teams,labels=(T[0].statistics||[]).map(s=>s.label||s.name);
  const num=v=>{const m=String(v??'').match(/^-?[\d.]+/);return m?parseFloat(m[0]):null};
  TS+=`<div class="btw"><table class="bxt bts"><thead><tr><th>${E(T[0].team.abbreviation)}</th><th></th><th>${E(T[1].team.abbreviation)}</th></tr></thead><tbody>${labels.map((l,i)=>{const a=((T[0].statistics||[])[i]||{}).displayValue,b=((T[1].statistics||[])[i]||{}).displayValue,x=num(a),y=num(b),w=x!=null&&y!=null&&x+y>0&&!/%|-/.test(String(a))?x/(x+y):null;
   return `<tr><td>${E(a)}</td><td class="bmut">${E(l)}${w!=null?`<div class="tsb"><i style="width:${(100*w).toFixed(1)}%"></i></div>`:''}</td><td>${E(b)}</td></tr>`}).join('')}</tbody></table></div><p class="bmut">The bar under each count splits the two teams' totals (left team on the left).</p>`}
 (bx.players||[]).forEach(tp=>{(tp.statistics||[]).forEach(sx=>{const ath=(sx.athletes||[]).filter(a=>a.stats&&a.stats.length&&!a.didNotPlay);if(!ath.length)return;
  BX+=`<h3>${B.logo((tp.team.logos||[{}])[0].href||tp.team.logo,tp.team.abbreviation)} ${E(tp.team.displayName)}${sx.name&&sx.name!=='passing'||sx.text?` <small class="bmut">${E(sx.text||sx.name||'')}</small>`:''}</h3><div class="btw bstick"><table class="bxt bbox"><thead><tr><th>Player</th>${(sx.labels||[]).map(l=>`<th>${E(l)}</th>`).join('')}</tr></thead><tbody>${ath.map(a=>{const at=a.athlete||{},L=plink(at.id);return `<tr><td class="bpl">${face((at.headshot&&at.headshot.href)||hs(sport,at.id),at.displayName)}<span>${L?`<a href="${L}">${E(at.shortName||at.displayName)}</a>`:E(at.shortName||at.displayName)}<small class="bmut">${E((at.position||{}).abbreviation||'')}</small></span></td>${a.stats.map(v=>`<td>${E(v)}</td>`).join('')}</tr>`}).join('')}</tbody></table></div>`})});
 if(!BX&&ty.state==='pre')BX='<p class="bmut">The box score appears once the game starts.</p>';
 // plays: scoring plays (football, hockey, baseball), and the latest plays while a game is on
 const tab_=id=>{const t=cs.find(x=>String(x.team.id)===String(id));return t?t.team.abbreviation:''};
 const SP_=(d.scoringPlays||[]).length?d.scoringPlays:(d.plays||[]).filter(x=>x.scoringPlay&&sport!=='nba'&&sport!=='wnba'&&sport!=='ncaam');
 if(SP_.length)PL+=`<h3>Scoring plays</h3><div class="gplays">${SP_.map(x=>`<div class="gplay"><span class="gpt">${E((x.period&&(x.period.displayValue||x.period.number))||'')} ${E((x.clock&&x.clock.displayValue)||'')}</span><b>${E(tab_(x.team&&x.team.id)||'')}</b><span>${E(x.text||(x.type&&x.type.text)||'')}</span><span class="gsc">${E(x.awayScore??'')}-${E(x.homeScore??'')}</span></div>`).join('')}</div>`;
 const LP=(d.plays||[]).slice(-15).reverse();if(LP.length)PL+=`<h3>${ty.state==='in'?'Latest plays':'Last plays'}</h3><div class="gplays">${LP.map(x=>`<div class="gplay${x.scoringPlay?' sc':''}"><span class="gpt">${E((x.period&&(x.period.displayValue||x.period.number))||'')} ${E((x.clock&&x.clock.displayValue)||'')}</span><b>${E(tab_(x.team&&x.team.id)||'')}</b><span>${E(x.text||'')}</span><span class="gsc">${E(x.awayScore??'')}-${E(x.homeScore??'')}</span></div>`).join('')}</div>`;
 // matchup: injuries, form, season series, the venue
 const IJ=(d.injuries||[]).filter(t=>(t.injuries||[]).length);
 if(IJ.length)MU+=`<h3>Injuries</h3><div class="gleads">${IJ.map(t=>`<div class="panel"><h4>${E((t.team&&(t.team.displayName||t.team.abbreviation))||'')}</h4><ul class="ginj">${t.injuries.slice(0,10).map(i=>`<li><a href="${plink(i.athlete&&i.athlete.id)}">${E((i.athlete&&i.athlete.displayName)||'')}</a> <b class="bxl">${E(i.status||(i.type&&i.type.description)||'')}</b>${i.details&&i.details.type?` <small class="bmut">${E(i.details.type)}</small>`:''}</li>`).join('')}</ul></div>`).join('')}</div>`;
 const L5=(d.lastFiveGames||[]).filter(t=>(t.events||[]).length);
 if(L5.length)MU+=`<h3>Last five games</h3><div class="gleads">${L5.map(t=>`<div class="panel"><h4>${E((t.team&&(t.team.displayName||t.team.abbreviation))||'')}</h4><div class="gl5">${t.events.map(e=>`<span class="r${e.gameResult==='W'?'W':e.gameResult==='L'?'L':'D'}" title="${E((e.atVs||'')+' '+((e.opponent||{}).abbreviation||'')+' '+(e.score||''))}"><b>${E(e.gameResult||'')}</b><small>${E((e.atVs||'')+' '+((e.opponent||{}).abbreviation||''))}</small><small>${E(e.score||'')}</small></span>`).join('')}</div></div>`).join('')}</div>`;
 const SS=(d.seasonseries||[])[0];if(SS&&SS.summary)MU+=`<h3>Season series</h3><p>${E(SS.summary)}${SS.description?` <small class="bmut">${E(SS.description)}</small>`:''}</p>`;
 const GI=d.gameInfo||{},vn=GI.venue||{};
 const info=[vn.fullName?`${vn.fullName}${vn.address&&vn.address.city?`, ${vn.address.city}${vn.address.state?', '+vn.address.state:''}`:''}`:'',GI.attendance?`Attendance ${Number(GI.attendance).toLocaleString()}`:'',g.date?new Date(g.date).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'',(c.broadcasts||[]).map(b=>(b.names||[]).join('/')).filter(Boolean).join(', '),GI.weather&&GI.weather.temperature?`${GI.weather.temperature}°F${GI.weather.displayValue?' '+GI.weather.displayValue:''}`:''].filter(Boolean);
 const off=(GI.officials||[]).map(o=>o.displayName||o.fullName).filter(Boolean);
 if(info.length||off.length)MU+=`<h3>Game info</h3><ul class="ginfo">${info.map(x=>`<li>${E(x)}</li>`).join('')}${off.length?`<li>Officials: ${E(off.join(', '))}</li>`:''}</ul>`;
 const tabs=[['sum','Summary',S],['box','Box score',BX],['plays','Plays',PL],['team','Team stats',TS],['match','Matchup',MU]].filter(t=>t[2]);
 const cur=tabs.some(t=>t[0]===GTAB)?GTAB:(tabs[0]||[])[0];
 html=top+(tabs.length>1?`<div class="gtabs" role="tablist">${tabs.map(t=>`<button type="button" role="tab" data-gtab="${t[0]}" class="${t[0]===cur?'on':''}">${t[1]}</button>`).join('')}</div>`:'')+tabs.map(t=>`<div class="gpane" data-gp="${t[0]}"${t[0]===cur||tabs.length===1?'':' hidden'}>${t[2]}</div>`).join('');
 html+='<p class="bmut bfoot">Live data: ESPN. Photos: ESPN.</p>';
 B.ov(html,'game');
 // a game in progress refreshes itself every 30 seconds while it is open
 clearTimeout(GTIMER);if(ty.state==='in')GTIMER=setTimeout(()=>{const o=document.getElementById('bfsov');if(o&&!o.hidden&&location.hash===`#g/${sport}/${id}`&&!(document.activeElement&&document.activeElement.closest&&document.activeElement.closest('#bfs_gt')))B.showGame(sport,id)},30000)};
let GTAB='sum',GTIMER=0;
document.addEventListener('click',e=>{const b=e.target.closest('[data-gtab]');if(!b)return;GTAB=b.dataset.gtab;const box=b.closest('#bfsovc')||document;box.querySelectorAll('[data-gtab]').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-selected',String(x===b))});box.querySelectorAll('[data-gp]').forEach(x=>x.hidden=x.dataset.gp!==GTAB)});

// ---------------------------------------------------------------- Standings (ESPN, in the browser)
B.render.standings=async sport=>{
 const q=['nhl','nba','nfl','mlb'].includes(sport)?'?level=3':'';
 const [r,D]=await Promise.all([fetch(`https://site.api.espn.com/apis/v2/sports/${SP[sport].e}/standings${q}`).then(x=>x.json()).catch(()=>null),B.data(sport)]);
 if(!r)return `<div class="panel">ESPN's standings did not load. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`;
 const groups=[];(function walk(n,par){if(n.standings&&n.standings.entries&&n.standings.entries.length)groups.push({n:n.name,par,e:n.standings.entries});(n.children||[]).forEach(c=>walk(c,n.name))})(r,null);
 const val=(en,k)=>{const s=(en.stats||[]).find(x=>x.name===k||x.type===k);return s?s.displayValue:''};
 const hasOT=sport==='nhl',isCol=SP[sport].coll;
 return `${head(`${E(SP[sport].n)} standings`,'From ESPN · BFS Power rank for comparison')}<div class="bgrid2">${groups.map(gp=>`<div class="panel bstd"><h3>${E(gp.n)}${gp.par&&gp.par!==r.name?` <small class="bmut">${E(gp.par)}</small>`:''}</h3><div class="btw"><table class="bxt"><thead><tr><th>Team</th><th>${isCol?'Conf':'W'}</th><th>${isCol?'Overall':'L'}</th>${hasOT?'<th>OTL</th><th>PTS</th>':isCol?'':'<th>PCT</th><th class="hm">GB</th>'}<th class="hm">Strk</th><th title="BFS Power rank">BFS</th></tr></thead><tbody>${gp.e.slice().sort((a,b)=>(+val(a,'playoffSeed')||99)-(+val(b,'playoffSeed')||99)).map(en=>{const t=en.team,id=B.tid(sport,t),m=D&&D.teams[id];
  return `<tr><td class="btm"><a href="#team/${sport}/${E(id)}">${B.logo((t.logos||[{}])[0].href,t.abbreviation)}<span>${E(t.shortDisplayName||t.displayName)}</span></a></td>${isCol?`<td>${E(val(en,'vsconf')||((en.stats||[]).find(x=>/conf/i.test(x.name||x.type||''))||{}).displayValue||'')}</td><td>${E(val(en,'overall')||val(en,'total'))}</td>`:`<td>${E(val(en,'wins'))}</td><td>${E(val(en,'losses'))}</td>`}${hasOT?`<td>${E(val(en,'otLosses'))}</td><td>${E(val(en,'points'))}</td>`:isCol?'':`<td>${E(val(en,'winPercent'))}</td><td class="hm">${E(val(en,'gamesBehind'))}</td>`}<td class="hm">${E(val(en,'streak'))}</td><td>${m?m.rk:''}</td></tr>`}).join('')}</tbody></table></div></div>`).join('')}</div>`};

// ---------------------------------------------------------------- Fantasy
const CATS={nba:['PTS','REB','AST','STL','BLK','3PM','FG%','FT%','TO'],nhl_sk:['G','A','+/-','PIM','PPP','SOG','ATOI'],nhl_g:['W','GAA','SV%'],mlb_bat:['R','HR','RBI','SB','AVG'],mlb_pit:['W','SV','K','ERA','WHIP']};
// ---------------------------------------------------------------- Fantasy tools beyond the rankings (NBA, NHL, MLB): the same sections the NFL has
const FVIEWS={in:[['rank','Rankings'],['week','This week'],['wire','Waivers'],['hot','Hot & cold'],['trade','Trade values']],pre:[['rank','Rankings'],['draft','Draft board'],['tiers','Tiers']]};
const T0D=Date.UTC(2000,0,1)/864e5;
function weekSlate(D){const t0=Date.now()/864e5-T0D,R=((D&&D.rest)||[]).filter(r=>!r[3]&&r[0]>=t0-.2&&r[0]<=t0+7),n={};R.forEach(([,h,a])=>{n[h]=(n[h]||0)+1;n[a]=(n[a]||0)+1});return n}
function fRow(sport,p,i,right,sub){return `<a class="frow" href="#pl/${sport}/${E(p.id)}"><span class="frk">${i+1}</span>${face(hs(sport,p.id),p.n)}<span class="fn"><b>${E(p.n)}</b><small class="bmut">${E(p.tm||'')} · ${E((p.el&&p.el.length?p.el:[p.pos]).join('/'))}${p.inj?` · <b class="bxl">${E(String(p.inj).replace(/_/g,' ').toLowerCase())}</b>`:''}${sub?' · '+sub:''}</small></span><span class="fv">${right}</span></a>`}
async function fantasyView(sport,F,v){const D=await B.data(sport),inS=F.mode==='in',P=F.players.filter(p=>p.fp!=null);let html='';
 const fpl=sport==='nba'?'fantasy points a game':'fantasy points a game';
 if(v==='week'){const n=weekSlate(D),L=P.filter(p=>!/OUT|INJURY_RESERVE/.test(p.inj||'')).map(p=>({p,g:n[String(p.tid)]||0,w:(n[String(p.tid)]||0)*p.fp})).filter(x=>x.g).sort((a,b)=>b.w-a.w).slice(0,100);
  const cnt=Object.values(n);const mx=Math.max(0,...cnt),mn=cnt.length?Math.min(...cnt):0;
  html=`<p class="bmut">Games in the next 7 days × BFS projection. In weekly leagues, volume wins: a player with ${mx} games${mn<mx?` beats an equal one with ${mn}`:''}. Players listed as out are left off.</p><div class="flist">${L.map((x,i)=>fRow(sport,x.p,i,`<b>${f1(x.w,0)}</b><small>${x.g} game${x.g>1?'s':''} × ${f1(x.p.fp)}</small>`,x.g>=4?'<b class="bxw">volume week</b>':x.g<=2?'light week':'')).join('')}</div>`}
 else if(v==='wire'){const n=weekSlate(D),L=P.filter(p=>(p.own??100)<50&&!/OUT|INJURY_RESERVE/.test(p.inj||'')).sort((a,b)=>b.fp-a.fp).slice(0,60);
  html=`<p class="bmut">Rostered in fewer than half of ESPN leagues, best BFS projection first. The reason to add each one is listed under his name.</p><div class="flist">${L.map((p,i)=>{const why=[];if(p.fp_l15!=null&&p.fp_s!=null&&p.fp_l15-p.fp_s>=(sport==='nba'?3:.5))why.push(`hot: ${f1(p.fp_l15)} over 15 days`);if((n[String(p.tid)]||0)>=4)why.push(`${n[String(p.tid)]} games this week`);if(p.rk_p&&p.rk_p<=150)why.push(`No. ${p.rk_p} in BFS value`);if(p.fp_e!=null&&p.fp_e>p.fp+1)why.push(`ESPN projects ${f1(p.fp_e)}`);
   return fRow(sport,p,i,`<b>${f1(p.fp)}</b><small>${Math.round(p.own||0)}% rostered</small>`,why.join(' · '))}).join('')}</div>`}
 else if(v==='hot'){const big=sport==='nba'?3:.5,ok=P.filter(p=>p.fp_l15!=null&&p.fp_s!=null&&(p.gp||0)>=8&&(p.own??0)>=5),d=p=>p.fp_l15-p.fp_s;
  const up=ok.filter(p=>d(p)>=big).sort((a,b)=>d(b)-d(a)).slice(0,20),dn=ok.filter(p=>d(p)<=-big).sort((a,b)=>d(a)-d(b)).slice(0,20);
  const col=(t,L,cls)=>`<div class="panel"><h3>${t}</h3><div class="flist">${L.map((p,i)=>fRow(sport,p,i,`<b class="${cls}">${sg(d(p),1)}</b><small>${f1(p.fp_l15)} vs ${f1(p.fp_s)}</small>`,'')).join('')||'<p class="bmut">Nobody right now.</p>'}</div></div>`;
  html=`<p class="bmut">The last 15 days against the whole season, ${fpl}. In BFS's tests most streaks faded, so the projection gives the last 15 days only ${Math.round(100*((F.model||{}).r||0))}% of the say: treat a hot streak as a reason to look, not to pay full price.</p><div class="bgrid2">${col('Heating up',up,'bxw')}${col('Cooling off',dn,'bxl')}</div>`}
 else if(v==='trade'){const L=P.filter(p=>p.ros!=null).sort((a,b)=>b.ros-a.ros).slice(0,150);const tiers=[[12,'Tier 1 · franchise'],[30,'Tier 2 · stars'],[60,'Tier 3 · strong starters'],[100,'Tier 4 · starters'],[150,'Tier 5 · depth']];let i0=0;
  html=`<p class="bmut">Rest-of-season value: BFS projection × games left, in ESPN's default points. Trade within a tier and you swap like for like; moving up a tier usually costs two players from the tier below.</p>${tiers.map(([n,t])=>{const S=L.slice(i0,n),st0=i0;i0=n;return S.length?`<h3>${t}</h3><div class="flist">${S.map((p,i)=>fRow(sport,p,st0+i,`<b>${f1(p.ros,0)}</b><small>${p.left??'–'} games left × ${f1(p.fp)}</small>`,'')).join('')}</div>`:''}).join('')}`}
 else if(v==='draft'){const L=P.filter(p=>p.adp!=null&&p.rk_p).map(p=>({p,d:p.adp-p.rk_p}));const val=L.filter(x=>x.d>=15&&x.p.rk_p<=200).sort((a,b)=>b.d-a.d).slice(0,25),over=L.filter(x=>x.d<=-15&&x.p.adp<=200).sort((a,b)=>a.d-b.d).slice(0,25);
  const col=(t,S,cls,note)=>`<div class="panel"><h3>${t}</h3><p class="bmut">${note}</p><div class="flist">${S.map((x,i)=>fRow(sport,x.p,i,`<b class="${cls}">${x.d>0?'+':''}${Math.round(x.d)}</b><small>BFS No. ${x.p.rk_p} · ADP ${f1(x.p.adp,1)}</small>`,'')).join('')||'<p class="bmut">None.</p>'}</div></div>`;
  html=`<p class="bmut">ADP is where a player goes on average in ESPN drafts. The difference from BFS's rank tells you who to wait on and who to grab early.</p><div class="bgrid2">${col('Values: BFS likes more than drafters',val,'bxw','Drafted later than BFS ranks them: let them come to you, then pounce.')}${col('Overdrafted: BFS likes less',over,'bxl','Drafted earlier than BFS ranks them: let someone else pay that price.')}</div>`}
 else if(v==='tiers'){const L=P.filter(p=>p.rk_p).sort((a,b)=>a.rk_p-b.rk_p).slice(0,200);const cuts=[[12,'Round 1'],[24,'Round 2'],[48,'Rounds 3-4'],[96,'Rounds 5-8'],[200,'Rounds 9 and later']];let i0=0;
  html=`<p class="bmut">BFS's board in 12-team-league rounds, by projected season points.</p>${cuts.map(([n,t])=>{const S=L.slice(i0,n),s0=i0;i0=n;return S.length?`<h3>${t}</h3><div class="flist">${S.map((p,i)=>fRow(sport,p,s0+i,`<b>${f1(p.fp)}</b><small>${p.adp!=null?'ADP '+f1(p.adp,1):''}</small>`,'')).join('')}</div>`:''}).join('')}`}
 return html}
const fantasyRank=async sport=>{

 const F=await B.data(sport+'_fantasy');if(!F)return '<div class="panel">Fantasy rankings are not available right now.</div>';
 const grps=[...new Set(F.players.map(p=>p.grp))],grp=grps.includes(st.fgrp)?st.fgrp:grps[0];const mode=st.fmode||'pts',q=(st.fq||'').toLowerCase(),pos=st.fpos||'';
 const GN={all:'All players',sk:'Skaters',g:'Goalies',bat:'Hitters',pit:'Pitchers'};
 const cats=CATS[sport==='nba'?'nba':sport+'_'+grp]||[];const nine=sport==='nba'&&st.f8===true?cats.filter(c=>c!=='TO'):cats;
 let P=F.players.filter(p=>p.grp===grp&&(!q||p.n.toLowerCase().includes(q))&&(!pos||(p.el||[]).includes(pos)||p.pos===pos));
 const cv=p=>nine.reduce((s,c)=>s+((p.z||{})[c]||0),0);
 P.sort(mode==='pts'?(a,b)=>b.fp-a.fp:(a,b)=>cv(b)-cv(a));P=P.slice(0,300);
 const posl=[...new Set(F.players.filter(p=>p.grp===grp).flatMap(p=>p.el&&p.el.length?p.el:[p.pos]))];
 setTimeout(()=>{const i=$('bfq');if(i){i.value=st.fq||'';i.oninput=()=>{st.fq=i.value;clearTimeout(st.fqt);st.fqt=setTimeout(()=>B.render.fantasy(sport).then(h=>{$('hubbody').innerHTML=h;const j=$('bfq');j.focus();j.setSelectionRange(j.value.length,j.value.length)}),250)}}
  document.querySelectorAll('#hubbody [data-fm]').forEach(b=>b.onclick=()=>{const[k,v]=b.dataset.fm.split(':');st[k]=v==='true'?true:v==='false'?false:v;B.refresh()});const s=$('bfp');if(s)s.onchange=()=>{st.fpos=s.value;B.refresh()}},0);
 const pts=(F.scoring&&F.scoring.points&&F.scoring.points.items)||[];
 const T=F.model||{},rm=T.rmse_test;
 const hd=`${head(`BFS ${E(SP[sport].n)} fantasy rankings <small class="bmut">${E(F.label)}</small>`,`Updated ${E(ago(F.at))}`)}
 <details class="panel bexp"><summary><b>How these rankings work</b></summary>${F.mode==='in'?`<p>Each player's projection, per game and for every stat, blends three things: this season so far, the last 15 days, and ESPN's projection: <i>(1 − r) × (n·season + k·ESPN) / (n + k) + r × last 15 days</i>, where n is games played. k = ${T.k} and r = ${T.r} were fit on the 2024 and 2025 seasons.</p>${rm?`<p>Tested on 2026 (not used to fit): BFS missed each player's rest-of-season fantasy points per game by ${rm.BFS} on average (root-mean-square), against ${rm['season so far']} for using the season so far, ${rm['last 15 days']} for the last 15 days and ${rm['last season']} for last season's average.</p>`:''}`:`<p>Before the season: the last three seasons weighted 5-4-3 and pulled toward the league average (the Marcel method), playing time from the last two seasons; when ESPN publishes its ${E(F.season+1)} projections they are blended in 50/50.</p>`}
 <p><b>Points</b> use ESPN's default ${E(SP[sport].n)} points scoring (${pts.length} scoring rules, read from ESPN every update). <b>Categories</b> use the standard z-score method: for each category, how far a player is above the average rostered player (10-team leagues), in standard deviations; percentages are weighted by attempts.</p></details>`;
 const ctl=`<div class="bfilt">${grps.length>1?`<div class="pills">${grps.map(x=>`<button data-fm="fgrp:${x}" class="${x===grp?'on':''}">${GN[x]||x}</button>`).join('')}</div>`:''}<div class="pills"><button data-fm="fmode:pts" class="${mode==='pts'?'on':''}">Points</button><button data-fm="fmode:cat" class="${mode==='cat'?'on':''}">Categories</button></div>${sport==='nba'&&mode==='cat'?`<div class="pills"><button data-fm="f8:false" class="${st.f8!==true?'on':''}">9-cat</button><button data-fm="f8:true" class="${st.f8===true?'on':''}">8-cat</button></div>`:''}<select id="bfp"><option value="">All positions</option>${posl.map(x=>`<option ${x===pos?'selected':''}>${E(x)}</option>`).join('')}</select><input id="bfq" class="find" placeholder="Find a player" autocomplete="off"></div>`;
 const inj=p=>p.inj?`<i class="binj" title="${E(p.inj.replace(/_/g,' ').toLowerCase())}">${E(p.inj==='DAY_TO_DAY'?'DTD':p.inj==='INJURY_RESERVE'?'IR':p.inj==='OUT'?'O':p.inj.slice(0,3))}</i>`:'';
 const zchips=p=>`<span class="zch sm2">${nine.map(c=>{const z=(p.z||{})[c];return `<i style="--z:${Math.max(-2.5,Math.min(2.5,z||0))}">${E(c)} ${z==null?'–':sg(z)}</i>`}).join('')}</span>`;
 const who=(p,i,cat)=>`<td class="bxr">${i+1}</td><td class="bpl">${face(hs(sport,p.id),p.n)}<span><a href="#pl/${sport}/${E(p.id)}">${E(p.n)}</a> ${inj(p)}<small class="bmut">${E(p.tm||'')} ${E((p.el&&p.el.length?p.el:[p.pos]).join(', '))}${p.own!=null?`<span class="sm2">${Math.round(p.own)}% owned</span>`:''}</small>${cat?zchips(p):''}</span></td><td class="hm">${p.own!=null?Math.round(p.own)+'%':''}</td>`;
 let table;
 if(mode==='pts'){const inS=F.mode==='in';
  table=`<table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th class="hm" title="Rostered in ESPN leagues">Own</th>${inS?'<th title="BFS projected fantasy points per game, rest of season">BFS FP/G</th><th class="hm">Season</th><th class="hm">Last 15 d</th><th class="hm">ESPN proj</th><th class="hm" title="Projected points over the team\'s remaining games">ROS pts</th>':'<th title="BFS projected season total">BFS proj</th><th class="hm">Last season</th>'}</tr></thead><tbody>${P.map((p,i)=>`<tr>${who(p,i)}${inS?`<td class="bpw">${f1(p.fp)}</td><td class="hm">${f1(p.fp_s)}</td><td class="hm">${f1(p.fp_l15)}</td><td class="hm">${f1(p.fp_e)}</td><td class="hm">${p.ros!=null?Math.round(p.ros):'–'}</td>`:`<td class="bpw">${Math.round(p.fp)}</td><td class="bmut hm">${Object.entries(p.season||{}).filter(x=>x[1]!=null).map(([k,v])=>`${k} ${v}`).join(' · ')}</td>`}</tr>`).join('')}</tbody></table>`}
 else table=`<table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th class="hm">Own</th><th title="Total z-score">Value</th>${nine.map(c=>`<th class="hm">${E(c)}</th>`).join('')}</tr></thead><tbody>${P.map((p,i)=>`<tr>${who(p,i,1)}<td class="bpw">${sg(cv(p))}</td>${nine.map(c=>{const z=(p.z||{})[c];return `<td class="z hm" style="--z:${Math.max(-2.5,Math.min(2.5,z||0))}">${z==null?'–':sg(z)}</td>`}).join('')}</tr>`).join('')}</tbody></table>`;
 return hd+ctl+`<div class="btw">${table}</div><p class="bmut bfoot">Stats, projections, ownership and injury status: ESPN's public fantasy data. Photos: ESPN.</p>`};
B.render.fantasy=async sport=>{const F=await B.data(sport+'_fantasy');if(!F)return '<div class="panel">Fantasy rankings are not available right now.</div>';
 const VS=FVIEWS[F.mode==='in'?'in':'pre'],v=VS.some(x=>x[0]===st.fview)?st.fview:'rank';
 const bar=`<nav class="pills fvbar" aria-label="Fantasy tools">${VS.map(([k,n])=>`<button type="button" data-fv="${k}" class="${k===v?'on':''}">${E(n)}</button>`).join('')}</nav>`;
 if(v==='rank'){const h=await fantasyRank(sport);const i=h.indexOf('</div>');return i>=0?h.slice(0,i+6)+bar+h.slice(i+6):bar+h}
 return `${head(`BFS ${E(SP[sport].n)} fantasy · ${E(VS.find(x=>x[0]===v)[1])} <small class="bmut">${E(F.label)}</small>`,`Updated ${E(ago(F.at))}`)}${bar}${await fantasyView(sport,F,v)}<p class="bmut bfoot">Projections: BFS (tested blend of the season, the last 15 days and ESPN's projection). Ownership, ADP and injuries: ESPN. Tap a player for his fantasy card.</p>`};
document.addEventListener('click',e=>{const b=e.target.closest('[data-fv]');if(!b)return;st.fview=b.dataset.fv;B.refresh()});

// ---------------------------------------------------------------- a BFS story, opened
const KIND={perf:'Big game',power:'Power Rankings',streak:'Streak check',skid:'Streak check',luck:'Luck report',upset:'Upset',preview:'Game preview',poll:'BFS vs the poll',player:'Player form',recap:'Fight recap',belts:'Belt tracker',sim:'Season projection',calib:'Accuracy check',corr:'What wins',home:'Home and road',quad:'Offense vs defense',turn:'Turning point',sched:'Schedule ahead',market:'BFS vs Vegas',conf:'Conference strength',profile:'Player profile'};
B.KIND=KIND;
B.showStory=async id=>{B.ov('<div class="bload">Loading…</div>','story');const S=await B.data('stories');const s=(S&&S.stories||[]).find(x=>x.id===id);
 if(!s){B.ov('<div class="panel">That story is no longer available.</div>','story');return}
 const D=SP[s.sport]&&SP[s.sport].team?await B.data(s.sport):null;
 const blk=b=>{if(b.h)return b.lvl===4?`<h4 class="btalk">${E(b.h)}</h4>`:`<h3>${E(b.h)}</h3>`;
  if(b.learn)return b.learn.fold?`<details class="blearn"><summary>${E(b.learn.t)}</summary>${(b.learn.p||[]).map(x=>`<p>${md(x)}</p>`).join('')}</details>`:`<aside class="blearn"><b>${E(b.learn.t)}</b>${(b.learn.p||[]).map(x=>`<p>${md(x)}</p>`).join('')}</aside>`;
  if(b.hook)return `<p class="bhook">${md(b.p)}</p>`;if(b.kick)return `<p class="bkick">${md(b.p)}</p>`;
  if(b.terms)return `<dl class="bterms"><div class="btt">Key terms</div>${b.terms.map(([k,v])=>`<div><dt>${E(k)}</dt><dd>${E(v)}</dd></div>`).join('')}</dl>`;if(b.p)return `<p>${md(b.p)}</p>`;if(b.q)return `<blockquote class="bq">${md(b.q)}</blockquote>`;if(b.chart)return BFSC.draw(b.chart);
  if(b.stats)return `<div class="bstat">${b.stats.map(x=>`<div><small>${E(x[0])}</small><b>${E(x[1])}</b>${x[2]?`<small>${E(x[2])}</small>`:''}</div>`).join('')}</div>`;
  if(b.table)return `<div class="btw"><table class="bxt"><thead><tr>${b.table.cols.map((c,j)=>`<th class="${(b.table.hm||[]).includes(j)?'hm':''}">${E(c)}</th>`).join('')}</tr></thead><tbody>${b.table.rows.map((r,i)=>`<tr>${r.map((v,j)=>`<td class="${(b.table.hm||[]).includes(j)?'hm':''}">${j===(b.table.tcol==null?2:b.table.tcol)&&b.table.teams&&D&&D.teams[b.table.teams[i]]?`<a class="btm2" href="#team/${s.sport}/${E(b.table.teams[i])}">${tLogo(D,b.table.teams[i])} ${E(v)}</a>`:E(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;return ''};
 const tm=s.team&&D&&D.teams[s.team];const words=(s.blocks||[]).map(b=>b.p||(b.learn?(b.learn.p||[]).join(' '):'')).filter(Boolean).reduce((n,t)=>n+t.split(/\s+/).length,0);
 B.ov(`<article class="bart"><div class="bsp">${E((SP[s.sport]||{}).n||s.sport)} · ${E(KIND[s.kind]||'Analysis')}</div><h1>${E(s.title)}</h1>${s.dek?`<p class="bdek">${E(s.dek)}</p>`:''}
 <div class="bby"><span class="bbyl">BFS</span><span><b>${s.voice?E(s.voice.n):'BFS Data Desk'}</b>${s.voice?`<small class="bvoice">a BFS voice: ${E(s.voice.d)}</small>`:''}<small class="bmut">${E(new Date(s.first||s.at).toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'}))} · ${Math.max(1,Math.round(words/220))} min read${s.at!==(s.first||s.at)?` · updated ${E(ago(s.at))}`:''}</small></span></div>
 ${s.player?`<div class="bph">${face(s.player.hs,s.player.n)}<b>${E(s.player.n)}</b></div>`:tm?`<a class="bph" href="#team/${s.sport}/${E(s.team)}">${tLogo(D,s.team)}<b>${E(tm.n)}</b><small class="bmut">BFS Power ${sg(tm.P)} · ${ord(tm.rk)}</small></a>`:''}
 ${(s.blocks||[]).map(blk).join('')}<p class="bmut bfoot">Every number here was computed by BFS from the game data and checked against it before publishing. Charts are drawn from the same numbers.</p></article>`,'story')};

// ---------------------------------------------------------------- UFC
const fhs=id=>`https://a.espncdn.com/i/headshots/mma/players/full/${id}.png`;
function fighter(M,id,p){const f=M.fighters[id]||{n:'?'};return `<a class="bfx" href="#fighter/${E(id)}">${face(fhs(id),f.n)}<span><b>${E(f.n)}</b><small class="bmut">${f.flag?`<img class="bflag" src="${E(f.flag)}" alt="${E(f.country||'')}">`:''}${E(f.rec||'')} · ${Math.round(f.elo||1500)}</small></span>${p!=null?`<em>${pc(p)}</em>`:''}</a>`}
B.render.events=async()=>{const M=await B.data('mma');if(!M)return '<div class="panel">UFC data is not available right now.</div>';const t=M.model.test||{};
 const card=(e,done)=>`<div class="panel bevent"><h3>${E(e.name)} <small class="bmut">${E(new Date(e.date).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}))}${e.venue?' · '+E(e.venue):''}</small></h3>${e.bouts.map(b=>`<div class="bbout${done?(b.res===1?' bxwa':b.res===0?' bxwb':''):''}"><small class="bmut">${E(b.wc||'')}${done&&b.m?` · ${b.m==='FIN'?'Finish':'Decision'}${b.rnd?` R${b.rnd} ${E(b.clock||'')}`:''}`:''}</small><div class="bbr">${fighter(M,b.a,b.p)}<span class="bvs">vs</span>${fighter(M,b.b,b.p==null?null:1-b.p)}</div>${done&&b.p!=null&&b.res!=null&&b.res!==.5?`<small class="bmut">BFS ${((b.p>.5)===(b.res===1))?'✓ picked the winner':'✗ upset'}</small>`:''}</div>`).join('')}</div>`;
 return `${head('UFC fights',`BFS win chances from its UFC ratings · Updated ${E(ago(M.at))}`)}
 <details class="panel bexp"><summary><b>How the BFS UFC ratings work</b></summary><p>Every UFC fighter gets an Elo rating, updated after every bout since 2010 (a fighter's first UFC bout starts at 1500). A win moves a rating up by how surprising it was; finishes (KO/TKO, submission) count ${M.model.fin}× a decision, and new fighters' ratings move faster. The settings were chosen on 2014–2020 bouts only.</p>
 <p>Test, ${M.model.test_from}–now (${t['BFS Elo']?t['BFS Elo'].bouts:'–'} bouts never used to fit): BFS picked ${t['BFS Elo']?(t['BFS Elo'].picked*100).toFixed(1):'–'}% right (log loss ${t['BFS Elo']?t['BFS Elo'].logloss:'–'}), the fighter with the better UFC record so far ${t['Better UFC record so far']?(t['Better UFC record so far'].picked*100).toFixed(1):'–'}%, a coin flip 50%. UFC fights are hard to call: even the betting favorite loses about a third of the time.${M.year&&M.year.bouts?` This year: ${(M.year.picked*100).toFixed(1)}% of ${M.year.bouts} bouts.`:''}</p></details>
 ${(M.upcoming||[]).length?'<h3>Coming up</h3>'+M.upcoming.map(e=>card(e,false)).join(''):'<div class="panel">No upcoming UFC events on ESPN\'s schedule yet.</div>'}<h3>Recent results</h3>${(M.recent||[]).map(e=>card(e,true)).join('')}`};
B.render.rankings=async()=>{const M=await B.data('mma');if(!M)return '<div class="panel">UFC data is not available right now.</div>';const divs=Object.keys(M.divisions);const dv=divs.includes(st.mdiv)?st.mdiv:'p4p';
 setTimeout(()=>document.querySelectorAll('#hubbody [data-dv]').forEach(b=>b.onclick=()=>{st.mdiv=b.dataset.dv;B.refresh()}),0);
 const L=dv==='p4p'?M.p4p:M.divisions[dv];
 return `${head('BFS UFC rankings','Active fighters (a UFC bout in the last two years), by BFS rating')}<div class="pills bwrap"><button data-dv="p4p" class="${dv==='p4p'?'on':''}">Pound for pound</button>${divs.map(d=>`<button data-dv="${E(d)}" class="${d===dv?'on':''}">${E(d)}</button>`).join('')}</div>
 <div class="btw"><table class="bxt"><thead><tr><th>#</th><th>Fighter</th><th>Record</th><th>Rating</th><th class="hm">UFC</th><th class="hm">Streak</th><th class="hm">Last fight</th>${dv==='p4p'?'<th class="hm">Division</th>':''}</tr></thead><tbody>${L.map((id,i)=>{const f=M.fighters[id]||{};return `<tr><td class="bxr">${i+1}</td><td class="bpl"><a href="#fighter/${E(id)}">${face(fhs(id),f.n)}<span>${E(f.n)}${f.flag?` <img class="bflag" src="${E(f.flag)}" alt="${E(f.country||'')}">`:''}</span></a></td><td>${E(f.rec||'')}</td><td class="bpw">${Math.round(f.elo)}</td><td class="hm">${f.w}-${f.l}</td><td class="hm">${E(f.strk||'')}</td><td class="hm">${E(f.last||'')}</td>${dv==='p4p'?`<td class="hm">${E(f.wc||'')}</td>`:''}</tr>`}).join('')}</tbody></table></div>
 <p class="bmut bfoot">Pound for pound compares ratings across divisions, which only meet when fighters move weight, so read it as a guide. Data: ESPN. Photos: ESPN.</p>`};
B.showFighter=async id=>{const M=await B.data('mma');const f=M&&M.fighters[id];if(!f){B.ov('<div class="panel">Fighter not found.</div>');return}
 B.ov(`<div class="tmh">${face(fhs(id),f.n)}<div><h2>${E(f.n)}</h2><div class="bmut">${f.flag?`<img class="bflag" src="${E(f.flag)}" alt="">`:''} ${E(f.country||'')} · ${E(f.wc||'')} · ${E(f.rec||'')}</div></div><div class="tmp"><b>${Math.round(f.elo)}</b><small>BFS rating</small></div></div>
 <div class="bstat"><div><small>UFC record</small><b>${f.w}-${f.l}</b></div><div><small>Streak</small><b>${E(f.strk||'–')}</b></div><div><small>Last fight</small><b>${E(f.last||'–')}</b></div></div>
 ${(f.hist||[]).length>1?BFSC.draw({type:'line',title:'BFS rating after each UFC bout',y:'rating',series:[{name:f.n.split(' ').slice(-1)[0],color:'#d24',pts:f.hist}]}):''}`,'team')};

// ---------------------------------------------------------------- Boxing
B.render.champs=async()=>{const X=await B.data('boxing');if(!X)return '<div class="panel">Boxing data is not available right now.</div>';const w=st.bw==='women'?'women':'men';
 setTimeout(()=>document.querySelectorAll('#hubbody [data-bw]').forEach(b=>b.onclick=()=>{st.bw=b.dataset.bw;B.refresh()}),0);
 const L=X[w]||[];const badge={undisputed:'Undisputed',unified:'Unified',split:'Split'};
 return `<div class="bday"><h2>World champions</h2><div class="pills"><button data-bw="men" class="${w==='men'?'on':''}">Men</button><button data-bw="women" class="${w==='women'?'on':''}">Women</button></div></div>
 <p class="bmut">The four major sanctioning bodies (WBA, WBC, IBF, WBO) and The Ring magazine. Undisputed = one fighter holds all four major belts; unified = two or three.</p>
 <div class="bgrid2">${L.map(d=>`<div class="panel bdiv"><h3>${E(d.div)} <i class="bst ${d.status}">${badge[d.status]}</i></h3>${['WBA','WBC','IBF','WBO','The Ring'].map(b=>`<div class="bbelt"><small>${b}</small><span>${(d.champs[b]||[]).map(c=>`<b>${E(c.name)}</b>${c.note?` <small class="bmut">${E(c.note)}</small>`:''}${c.rec?` <small class="bmut">${E(c.rec)}</small>`:''}`).join('<br>')||'<span class="bmut">Vacant</span>'}</span></div>`).join('')}</div>`).join('')}</div>
 <p class="bmut bfoot">${E(X.credit||'')} Boxing has no free, open results database, so BFS publishes no boxing rating model rather than a less accurate one.</p>`};
})();
