/* BFS pages: Today, Scores, Power Rankings, Standings, Fantasy, Stories, UFC, Boxing, and the team, game, story and
   fighter pages. Numbers come from data/*.json (the data job) and ESPN's public API; this file only lays them out. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const f1=(v,d=1)=>v==null?'–':(+v).toFixed(d),sg=BFSC.sgn,pc=p=>p==null?'–':Math.round(p*100)+'%';
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return m<60?Math.max(1,Math.round(m))+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' d ago'};
const unit=s=>({nhl:'goals',mlb:'runs'})[s]||'points';
const hs=(sport,id)=>`https://a.espncdn.com/i/headshots/${SP[sport].hs}/players/full/${id}.png`;
const face=(src,n)=>`<span class="bface"><img src="${E(src)}" alt="" loading="lazy" onerror="this.remove()"><i>${E((n||'?').split(' ').map(x=>x[0]).join('').slice(0,2))}</i></span>`;
const md=t=>E(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
const live=fn=>{clearTimeout(st.timer);const req=st.req;st.timer=setTimeout(()=>{if(req===st.req&&!document.hidden&&document.body.dataset.tab==='hub')fn()},30000)};
function tName(D,id,long){const t=(D&&D.teams||{})[id]||{};return (long?t.n:t.s)||t.n||t.ab||id}
function tLogo(D,id){const t=(D&&D.teams||{})[id]||{};return B.logo(t.logo,t.ab)}
function offNote(D,sport){return D&&D.state==='off'?`<div class="bxnote">The ${E(SP[sport].n)} season is over: these are the final ${E(D.slabel)} numbers. Everything switches to the new season by itself when its first games are played.</div>`:''}

// ---------------------------------------------------------------- Today (every sport)
B.render.today=async sport=>{
 const day=B.etDay(),list=['nfl','nba','nhl','ncaaf','ncaam','mlb','mma'];
 const [boards,datas,S]=await Promise.all([Promise.all(list.map(s=>B.scoreboard(s,day).catch(()=>[]))),Promise.all(list.map(s=>s==='mma'?null:B.data(s))),B.data('stories')]);
 let html=`<div class="bday"><h2>Today · ${E(B.niceDay(day))}</h2><span class="bmut">Live scores from ESPN · BFS win chances from BFS Power</span></div>`,anyLive=false,n=0;
 list.forEach((s,i)=>{let G=boards[i]||[];if(!G.length)return;const D=datas[i];
  if(s==='ncaam'||s==='ncaaf'){const top=new Set((D&&D.order||[]).slice(0,s==='ncaam'?40:30));const f=G.filter(g=>g.h&&g.a&&(g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id)));G=f.length?f:G.slice(0,12)}
  if(G.some(g=>g.state==='in'))anyLive=true;n+=G.length;
  html+=`<section class="bsec"><div class="bsech"><h3><a href="#s/${s}/${s==='mma'?'events':s==='nfl'?'power':'scores'}">${E(SP[s].n)}</a></h3><a class="bmore" href="#s/${s}/${s==='mma'?'events':s==='nfl'?'power':'scores'}">${s==='ncaam'||s==='ncaaf'?'All games →':'More →'}</a></div><div class="bgrid">${G.slice(0,s==='ncaam'?16:24).map(g=>B.gameCard(s,g,D)).join('')}</div></section>`});
 if(!n)html+=`<div class="panel">No games on ESPN's schedule today. The latest stories and rankings are below.</div>`;
 const top=(S&&S.stories||[]).slice(0,8);
 if(top.length)html+=`<section class="bsec"><div class="bsech"><h3>Latest BFS stories</h3><a class="bmore" href="#s/all/stories">All stories →</a></div><div class="bstories">${top.map(storyCard).join('')}</div></section>`;
 if(anyLive)live(()=>B.render.today(sport).then(h=>{if(document.body.dataset.tab==='hub'&&st.view==='today')$('hubbody').innerHTML=h}));
 return html};

// ---------------------------------------------------------------- Scores (one sport, any day)
B.render.scores=async sport=>{
 st.day=st.day||B.etDay();const day=st.day;
 const [G,D]=await Promise.all([B.scoreboard(sport,day).catch(e=>({err:e})),B.data(sport)]);
 const nav=`<div class="bday"><button class="ghost" data-d="-1">‹ ${E(B.niceDay(B.addDays(day,-1)))}</button><h2>${E(B.niceDay(day))}</h2><button class="ghost" data-d="1">${E(B.niceDay(B.addDays(day,1)))} ›</button>${day!==B.etDay()?'<button class="ghost" data-d="0">Today</button>':''}</div>`;
 setTimeout(()=>document.querySelectorAll('#hubbody .bday [data-d]').forEach(b=>b.onclick=()=>{const k=+b.dataset.d;st.day=k?B.addDays(st.day,k):B.etDay();B.refresh()}),0);
 if(G&&G.err)return nav+`<div class="panel">ESPN's scoreboard did not load (${E(G.err.message)}). <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`;
 let list=G;if(SP[sport].coll&&st.top25!==false){const top=new Set((D&&D.order||[]).slice(0,25));list=G.filter(g=>g.h&&g.a&&(g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id)))}
 const tog=SP[sport].coll?`<div class="pills btog"><button class="${st.top25!==false?'on':''}" onclick="BFSV.top25(true)">Ranked teams</button><button class="${st.top25===false?'on':''}" onclick="BFSV.top25(false)">All ${G.length} games</button></div>`:'';
 if(G.some(g=>g.state==='in'))live(B.refresh);
 const acc=D&&D.acc&&D.acc.all;
 return nav+tog+(list.length?`<div class="bgrid">${list.map(g=>B.gameCard(sport,g,D)).join('')}</div>`:`<div class="panel">No ${E(SP[sport].n)} games${SP[sport].coll&&st.top25!==false&&G.length?' with ranked teams':''} on this day.</div>`)
  +(acc&&acc.n?`<p class="bmut bfoot">BFS picks this season: <b>${acc.right}-${acc.n-acc.right}</b> (${acc.pct}%), each made before the game from earlier results only. <a href="#s/${sport}/power">How BFS Power works →</a></p>`:'')};
window.BFSV={top25(v){st.top25=v;B.refresh()}};

// ---------------------------------------------------------------- Power Rankings
function accBox(sport,D){
 const T=D.model&&D.model.test,a=D.acc||{};const M=T&&T.methods||{};const names=Object.keys(M);
 const rows=names.map(k=>{const m=M[k];return `<tr class="${/BFS/.test(k)?'bxme':''}"><td>${E(k==='BFS Power (final)'?'BFS Power':k)}</td><td>${m.picked!=null?(m.picked*100).toFixed(1)+'%':'–'}${m.bfs_same!=null?` <small class="bmut">(only the ${m.games.toLocaleString()} games with a ranked team; BFS on those: ${(m.bfs_same*100).toFixed(1)}%)</small>`:''}</td><td>${m.logloss!=null?m.logloss.toFixed(3):'–'}</td><td>${m.rank_acc!=null?m.rank_acc.toFixed(3):'–'}</td></tr>`}).join('');
 return `<details class="panel bexp"><summary><b>How BFS Power works, and how accurate it is</b></summary>
 <p><b>BFS Power</b> is how many ${unit(sport)} better than an average ${E(SP[sport].n)} team a team is on a neutral field. It combines two ratings, each tested on past seasons before it was used:</p>
 <ol><li><b>The BFS rating</b>: a regression of every game's scoring margin on the two teams (plus a home edge), with blowouts capped (a 40-point win counts little more than a 25-point one), recent games weighted more, and last season counted a little so early-season numbers are stable.</li>
 <li><b>An Elo rating</b> (the system chess uses, as FiveThirtyEight adapted it for sports): every result moves both teams up or down by how surprising it was.</li></ol>
 <p>A logistic regression fit on the training seasons decides how much each counts and adds rest (back-to-backs, extra days off). The win chance for a game is 1 / (1 + e<sup>−z</sup>), with z = ${(+(D.model.s||0)).toFixed(3)} × (Power gap + home edge of ${f1(D.model.hfa,2)}) plus rest.</p>
 ${T&&T.seasons?`<p>Test on the ${T.seasons[0]}–${T.seasons[1]} seasons (never used to fit anything), every game predicted from earlier games only. Lower log loss is better (it punishes confident misses); ranking accuracy is how well each method's ranking at points in the season matched each team's scoring margin over the rest of the season (Spearman correlation, 1 = perfect).${SP[sport].coll?' In college, raw margins over the rest of a season depend a lot on each conference\'s schedule, so that measure says less there than the game-by-game test.':''}</p>
 <div class="btw"><table class="bxt"><thead><tr><th>Method</th><th>Picked right</th><th>Log loss</th><th>Ranking accuracy</th></tr></thead><tbody>${rows}</tbody></table></div>`:''}
 ${a.all&&a.all.n?`<p>This season so far: <b>${a.all.right} of ${a.all.n}</b> games picked right (${a.all.pct}%), log loss ${a.all.ll}. Last 7 days: ${a.d7&&a.d7.n?`${a.d7.right} of ${a.d7.n}`:'no games'}.</p>`:''}
 ${M['Vegas (closing spread)']?'<p>Honest note: the betting market (Vegas closing lines) is still more accurate than BFS in the NFL. BFS beats the other public methods.</p>':''}</details>`}
B.render.power=async sport=>{
 if(sport==='all'){const L=['nfl','nba','nhl','mlb','ncaaf','ncaam'];const Ds=await Promise.all(L.map(s=>B.data(s)));
  return `<div class="bgrid2">${L.map((s,i)=>{const D=Ds[i];if(!D)return '';return `<div class="panel"><h3><a href="#s/${s}/power">${E(SP[s].n)}</a> <small class="bmut">${E(D.slabel)}${D.state==='off'?' final':''}</small></h3><ol class="bmini">${D.order.slice(0,10).map(t=>{const m=D.teams[t];return `<li><a href="#team/${s}/${E(t)}">${tLogo(D,t)}<span>${E(tName(D,t))}</span><small>${E(m.rec)}</small><b>${sg(m.P)}</b></a></li>`}).join('')}</ol><a class="bmore" href="#s/${s}/power">Full rankings →</a></div>`}).join('')}</div>`}
 const D=await B.data(sport);if(!D)return '<div class="panel">The rankings are not available right now.</div>';
 const ap=D.polls&&(D.polls['AP Top 25']||Object.values(D.polls)[0])||null;
 const confs=[...new Set(D.order.map(t=>D.teams[t].conf).filter(Boolean))].sort();
 const q=(st.pq||'').toLowerCase(),cf=st.pconf||'';
 const rows=D.order.filter(t=>{const m=D.teams[t];return (!q||(m.n||'').toLowerCase().includes(q))&&(!cf||m.conf===cf)}).slice(0,SP[sport].coll&&!q&&!cf?100:400).map(t=>{const m=D.teams[t],ch=m.rk7?m.rk7-m.rk:0;
  return `<tr><td class="bxr">${m.rk}</td><td class="bch ${ch>0?'bxup':ch<0?'bxdn':''}">${ch>0?'▲'+ch:ch<0?'▼'+(-ch):'–'}</td><td class="btm"><a href="#team/${sport}/${E(t)}">${tLogo(D,t)}<span>${E(m.n||m.ab)}${m.conf?`<small>${E(m.conf)}</small>`:''}</span></a></td>${ap?`<td>${ap[t]||''}</td>`:''}<td>${E(m.rec)}</td><td class="bpw">${sg(m.P)}</td><td>${sg(m.off)}</td><td>${sg(m.def)}</td><td>${sg(m.sos)}</td><td>${E(m.l10||'')}</td><td>${E(m.strk||'')}</td><td>${BFSC.spark(m.hist,m.c)}</td></tr>`}).join('');
 setTimeout(()=>{const i=$('bpq');if(i){i.value=st.pq||'';i.oninput=()=>{st.pq=i.value;clearTimeout(st.pqt);st.pqt=setTimeout(()=>{B.render.power(sport).then(h=>{$('hubbody').innerHTML=h;const j=$('bpq');j.focus();j.setSelectionRange(j.value.length,j.value.length)})},250)}}
  const s=$('bpc');if(s)s.onchange=()=>{st.pconf=s.value;B.refresh()}},0);
 return `${offNote(D,sport)}<div class="bday"><h2>BFS ${E(SP[sport].s||SP[sport].n)} Power Rankings <small class="bmut">${E(D.slabel)}</small></h2><span class="bmut">Updated ${E(ago(D.at))}</span></div>
 ${accBox(sport,D)}
 ${SP[sport].coll?`<div class="bfilt"><input id="bpq" class="find" placeholder="Find a team" autocomplete="off"><select id="bpc"><option value="">All conferences</option>${confs.map(c=>`<option ${c===cf?'selected':''}>${E(c)}</option>`).join('')}</select></div>`:''}
 <div class="btw"><table class="bxt bpow"><thead><tr><th>Rk</th><th title="Change from a week ago">Wk</th><th>Team</th>${ap?'<th>AP</th>':''}<th>Record</th><th title="${E(unit(sport))} better than an average team on a neutral field">Power</th><th title="Scoring vs average, opponents and home edge removed">Off</th><th title="Points allowed vs average (+ is better)">Def</th><th title="Average BFS Power of opponents so far">SOS</th><th>L10</th><th>Strk</th><th>Season</th></tr></thead><tbody>${rows}</tbody></table></div>`};

// ---------------------------------------------------------------- Team page
B.showTeam=async(sport,id)=>{
 B.ov('<div class="bload">Loading…</div>','team');const [D,S]=await Promise.all([B.data(sport),B.data('stories')]);const m=D&&D.teams[id];if(!m){B.ov('<div class="panel">Team not found.</div>');return}
 const G=D.games.filter(g=>g[2]===id||g[3]===id).map(g=>{const home=g[2]===id,ms=home?g[4]:g[5],ts=home?g[5]:g[4],p=g[6]==null?null:home?g[6]:1-g[6];return {id:g[0],t:g[1],opp:home?g[3]:g[2],home:home&&!g[8],ms,ts,p,post:g[7]}});
 const N=(D.next||[]).filter(g=>g.h===id||g.a===id);
 const d0=t=>new Date((t-0)*864e5+Date.UTC(2000,0,1)).toLocaleDateString(undefined,{month:'short',day:'numeric'});
 const right=G.filter(g=>g.p!=null&&g.ms!==g.ts&&((g.p>.5)===(g.ms>g.ts))).length,dec=G.filter(g=>g.p!=null&&g.ms!==g.ts).length;
 const chart=BFSC.draw({type:'line',title:`BFS Power through the ${D.slabel} season`,y:`${unit(sport)} vs average`,series:[{name:m.s||m.ab,color:m.c,pts:m.hist}]});
 const sts=(S&&S.stories||[]).filter(s=>s.sport===sport&&(s.team===id||(s.teams||[]).includes(id))).slice(0,4);
 B.ov(`<div class="tmh" style="--tc:${BFSC.vis(m.c,m.c2)}">${B.logo(m.logo,m.ab,'tlb')}<div><h2>${E(m.n)}</h2><div class="bmut">${E(m.conf||SP[sport].n)} · ${E(m.rec)}${m.strk?' · '+E(m.strk):''}</div></div><div class="tmp"><b>${sg(m.P)}</b><small>BFS Power · ${m.rk}${m.rk===1?'st':m.rk===2?'nd':m.rk===3?'rd':'th'}</small></div></div>
 <div class="bstat">${[['Offense',sg(m.off)],['Defense',sg(m.def)],['Schedule faced',sg(m.sos)],['Margin per game',sg(m.mov)],['Expected win %',m.pyth!=null?pc(m.pyth):'–'],['Wins vs expected',m.luck!=null?sg(m.luck):'–']].map(x=>`<div><small>${x[0]}</small><b>${x[1]}</b></div>`).join('')}</div>
 <p class="bmut">Offense and defense: ${unit(sport)} scored and allowed per game compared with an average team, adjusted for opponents and home games. Expected win %: what the scoring margin usually produces (Pythagorean formula fit on past seasons). Wins vs expected: positive means more wins than the margin explains (often close-game luck).</p>
 ${chart}
 ${N.length?`<h3>Coming up</h3><div class="btw"><table class="bxt"><tbody>${N.map(g=>{const home=g.h===id,o=home?g.a:g.h,p=g.p==null?null:home?g.p:1-g.p;return `<tr><td>${d0(g.t)}</td><td>${home?(g.neu?'vs':'vs'):'at'} ${tLogo(D,o)} ${E(tName(D,o))}</td><td>BFS: ${pc(p)}</td></tr>`}).join('')}</tbody></table></div>`:''}
 <h3>Results <small class="bmut">BFS picked ${right} of ${dec} right</small></h3><div class="btw"><table class="bxt"><thead><tr><th>Date</th><th>Opponent</th><th>Result</th><th title="BFS win chance before the game">BFS before</th></tr></thead><tbody>${G.slice().reverse().map(g=>`<tr><td>${d0(g.t)}</td><td>${g.home?'vs':'at'} ${tLogo(D,g.opp)} ${E(tName(D,g.opp))}</td><td class="${g.ms>g.ts?'bxw':g.ms<g.ts?'bxl':''}">${g.ms>g.ts?'W':g.ms<g.ts?'L':'T'} ${g.ms}-${g.ts}</td><td>${pc(g.p)}${g.p!=null&&g.ms!==g.ts?((g.p>.5)===(g.ms>g.ts)?' ✓':' ✗'):''}</td></tr>`).join('')}</tbody></table></div>
 ${sts.length?`<h3>Stories</h3><div class="bstories">${sts.map(storyCard).join('')}</div>`:''}`,'team')};

// ---------------------------------------------------------------- Game page (ESPN summary, in the browser)
B.showGame=async(sport,id)=>{
 B.ov('<div class="bload">Loading the box score…</div>','game');
 let d;try{const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/summary?event=${encodeURIComponent(id)}`);d=await r.json()}catch(e){B.ov(`<div class="panel">ESPN's box score did not load. <button class="ghost" onclick="BFS.showGame('${sport}','${E(id)}')">Try again</button></div>`,'game');return}
 const D=sport==='mma'?null:await B.data(sport);const h=d.header||{},c=(h.competitions||[])[0]||{},ty=(c.status||{}).type||{};
 const cs=(c.competitors||[]).slice().sort((x,y)=>x.homeAway==='away'?-1:1);
 const g={id,h:null,a:null,neutral:c.neutralSite,date:c.date};cs.forEach(x=>{const t={id:B.tid(sport,x.team),ab:x.team.abbreviation,n:x.team.displayName,logo:(x.team.logos||[{}])[0].href||x.team.logo,c:x.team.color,c2:x.team.alternateColor,score:x.score,rec:((x.record||[])[0]||{}).summary};g[x.homeAway==='home'?'h':'a']=t});
 const p=B.bfsOdds(sport,g,D);
 let html=`<div class="gmh">${cs.map(x=>{const t=g[x.homeAway==='home'?'h':'a'];return `<div class="gmt">${B.logo(t.logo,t.ab,'tlb')}<b>${E(t.n)}</b><small class="bmut">${E(t.rec||'')}</small><span class="gms">${E(x.score??'')}</span></div>`}).join('<div class="gmv">'+E(ty.shortDetail||'')+'</div>')}</div>`;
 if(p!=null)html+=BFSC.draw({type:'odds',title:ty.state==='pre'?'BFS win chances':'BFS win chances before the game',rows:[{k:g.a.ab,v:1-p,c:g.a.c},{k:g.h.ab,v:p,c:g.h.c}]});
 const bx=d.boxscore||{};
 if((bx.teams||[]).length===2){const T=bx.teams,labels=(T[0].statistics||[]).map(s=>s.label||s.name);
  html+=`<h3>Team stats</h3><div class="btw"><table class="bxt bts"><thead><tr><th>${E(T[0].team.abbreviation)}</th><th></th><th>${E(T[1].team.abbreviation)}</th></tr></thead><tbody>${labels.map((l,i)=>`<tr><td>${E(((T[0].statistics||[])[i]||{}).displayValue)}</td><td class="bmut">${E(l)}</td><td>${E(((T[1].statistics||[])[i]||{}).displayValue)}</td></tr>`).join('')}</tbody></table></div>`}
 (bx.players||[]).forEach(tp=>{(tp.statistics||[]).forEach(sx=>{const ath=(sx.athletes||[]).filter(a=>a.stats&&a.stats.length&&!a.didNotPlay);if(!ath.length)return;
  html+=`<h3>${B.logo((tp.team.logos||[{}])[0].href||tp.team.logo,tp.team.abbreviation)} ${E(tp.team.displayName)}${sx.name&&sx.name!=='passing'||sx.text?` <small class="bmut">${E(sx.text||sx.name||'')}</small>`:''}</h3><div class="btw"><table class="bxt bbox"><thead><tr><th>Player</th>${(sx.labels||[]).map(l=>`<th>${E(l)}</th>`).join('')}</tr></thead><tbody>${ath.map(a=>{const at=a.athlete||{};return `<tr><td class="bpl">${face((at.headshot&&at.headshot.href)||hs(sport,at.id),at.displayName)}<span>${E(at.shortName||at.displayName)}<small class="bmut">${E((at.position||{}).abbreviation||'')}</small></span></td>${a.stats.map(v=>`<td>${E(v)}</td>`).join('')}</tr>`}).join('')}</tbody></table></div>`})});
 if(!(bx.players||[]).length&&ty.state==='pre')html+='<p class="bmut">The box score appears once the game starts.</p>';
 html+='<p class="bmut bfoot">Live data: ESPN. Photos: ESPN.</p>';B.ov(html,'game')};

// ---------------------------------------------------------------- Standings (ESPN, in the browser)
B.render.standings=async sport=>{
 const q=['nhl','nba','nfl','mlb'].includes(sport)?'?level=3':'';
 const [r,D]=await Promise.all([fetch(`https://site.api.espn.com/apis/v2/sports/${SP[sport].e}/standings${q}`).then(x=>x.json()).catch(()=>null),B.data(sport)]);
 if(!r)return `<div class="panel">ESPN's standings did not load. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`;
 const groups=[];(function walk(n,par){if(n.standings&&n.standings.entries&&n.standings.entries.length)groups.push({n:n.name,par,e:n.standings.entries});(n.children||[]).forEach(c=>walk(c,n.name))})(r,null);
 const val=(en,k)=>{const s=(en.stats||[]).find(x=>x.name===k||x.type===k);return s?s.displayValue:''};
 const hasOT=sport==='nhl',isCol=SP[sport].coll;
 return `<div class="bday"><h2>${E(SP[sport].n)} standings</h2><span class="bmut">From ESPN · BFS rank shown for comparison</span></div><div class="bgrid2">${groups.map(gp=>`<div class="panel"><h3>${E(gp.n)}${gp.par&&gp.par!==r.name?` <small class="bmut">${E(gp.par)}</small>`:''}</h3><div class="btw"><table class="bxt"><thead><tr><th>Team</th><th>${isCol?'Conf':'W'}</th><th>${isCol?'Overall':'L'}</th>${hasOT?'<th>OTL</th><th>PTS</th>':isCol?'':'<th>PCT</th><th>GB</th>'}<th>Strk</th><th title="BFS Power rank">BFS</th></tr></thead><tbody>${gp.e.slice().sort((a,b)=>(+val(a,'playoffSeed')||99)-(+val(b,'playoffSeed')||99)).map(en=>{const t=en.team,id=B.tid(sport,t),m=D&&D.teams[id];
  return `<tr><td class="btm"><a href="#team/${sport}/${E(id)}">${B.logo((t.logos||[{}])[0].href,t.abbreviation)}<span>${E(t.shortDisplayName||t.displayName)}</span></a></td>${isCol?`<td>${E(val(en,'vsconf')||((en.stats||[]).find(x=>/conf/i.test(x.name||x.type||''))||{}).displayValue||'')}</td><td>${E(val(en,'overall')||val(en,'total'))}</td>`:`<td>${E(val(en,'wins'))}</td><td>${E(val(en,'losses'))}</td>`}${hasOT?`<td>${E(val(en,'otLosses'))}</td><td>${E(val(en,'points'))}</td>`:isCol?'':`<td>${E(val(en,'winPercent'))}</td><td>${E(val(en,'gamesBehind'))}</td>`}<td>${E(val(en,'streak'))}</td><td>${m?m.rk:''}</td></tr>`}).join('')}</tbody></table></div></div>`).join('')}</div>`};

// ---------------------------------------------------------------- Fantasy
const CATS={nba:['PTS','REB','AST','STL','BLK','3PM','FG%','FT%','TO'],nhl_sk:['G','A','+/-','PIM','PPP','SOG','ATOI'],nhl_g:['W','GAA','SV%'],mlb_bat:['R','HR','RBI','SB','AVG'],mlb_pit:['W','SV','K','ERA','WHIP']};
B.render.fantasy=async sport=>{
 const F=await B.data(sport+'_fantasy');if(!F)return '<div class="panel">Fantasy rankings are not available right now.</div>';
 const grps=[...new Set(F.players.map(p=>p.grp))],grp=grps.includes(st.fgrp)?st.fgrp:grps[0];const mode=st.fmode||'pts',q=(st.fq||'').toLowerCase(),pos=st.fpos||'';
 const GN={all:'All players',sk:'Skaters',g:'Goalies',bat:'Hitters',pit:'Pitchers'};
 const cats=CATS[sport==='nba'?'nba':sport+'_'+grp]||[];const nine=sport==='nba'&&st.f8===true?cats.filter(c=>c!=='TO'):cats;
 let P=F.players.filter(p=>p.grp===grp&&(!q||p.n.toLowerCase().includes(q))&&(!pos||(p.el||[]).includes(pos)||p.pos===pos));
 const cv=p=>nine.reduce((s,c)=>s+((p.z||{})[c]||0),0);
 P.sort(mode==='pts'?(a,b)=>(F.mode==='in'?(b.fp-a.fp):(b.fp-a.fp)):(a,b)=>cv(b)-cv(a));P=P.slice(0,300);
 const posl=[...new Set(F.players.filter(p=>p.grp===grp).flatMap(p=>p.el&&p.el.length?p.el:[p.pos]))];
 setTimeout(()=>{const i=$('bfq');if(i){i.value=st.fq||'';i.oninput=()=>{st.fq=i.value;clearTimeout(st.fqt);st.fqt=setTimeout(()=>B.render.fantasy(sport).then(h=>{$('hubbody').innerHTML=h;const j=$('bfq');j.focus();j.setSelectionRange(j.value.length,j.value.length)}),250)}}
  document.querySelectorAll('#hubbody [data-fm]').forEach(b=>b.onclick=()=>{const[k,v]=b.dataset.fm.split(':');st[k]=v==='true'?true:v==='false'?false:v;B.refresh()});const s=$('bfp');if(s)s.onchange=()=>{st.fpos=s.value;B.refresh()}},0);
 const pts=(F.scoring&&F.scoring.points&&F.scoring.points.items)||[];
 const T=F.model||{},rm=T.rmse_test;
 const head=`<div class="bday"><h2>BFS ${E(SP[sport].n)} fantasy rankings <small class="bmut">${E(F.label)}</small></h2><span class="bmut">Updated ${E(ago(F.at))}</span></div>
 <details class="panel bexp"><summary><b>How these rankings work</b></summary>${F.mode==='in'?`<p>Each player's projection, per game and for every stat, blends three things: this season so far, the last 15 days, and ESPN's projection: <i>(1 − r) × (n·season + k·ESPN) / (n + k) + r × last 15 days</i>, where n is games played. k = ${T.k} and r = ${T.r} were fit on the 2024 and 2025 seasons.</p>${rm?`<p>Tested on 2026 (not used to fit): BFS missed each player's rest-of-season fantasy points per game by ${rm.BFS} on average (root-mean-square), against ${rm['season so far']} for using the season so far, ${rm['last 15 days']} for the last 15 days and ${rm['last season']} for last season's average.</p>`:''}`:`<p>Before the season: the last three seasons weighted 5-4-3 and pulled toward the league average (the Marcel method), playing time from the last two seasons; when ESPN publishes its ${E(F.season+1)} projections they are blended in 50/50.</p>`}
 <p><b>Points</b> use ESPN's default ${E(SP[sport].n)} points scoring (${pts.length} scoring rules, read from ESPN every update). <b>Categories</b> use the standard z-score method: for each category, how far a player is above the average rostered player (10-team leagues), in standard deviations; percentages are weighted by attempts.</p></details>`;
 const ctl=`<div class="bfilt">${grps.length>1?`<div class="pills">${grps.map(x=>`<button data-fm="fgrp:${x}" class="${x===grp?'on':''}">${GN[x]||x}</button>`).join('')}</div>`:''}<div class="pills"><button data-fm="fmode:pts" class="${mode==='pts'?'on':''}">Points</button><button data-fm="fmode:cat" class="${mode==='cat'?'on':''}">Categories</button></div>${sport==='nba'&&mode==='cat'?`<div class="pills"><button data-fm="f8:false" class="${st.f8!==true?'on':''}">9-cat</button><button data-fm="f8:true" class="${st.f8===true?'on':''}">8-cat (no TO)</button></div>`:''}<select id="bfp"><option value="">All positions</option>${posl.map(x=>`<option ${x===pos?'selected':''}>${E(x)}</option>`).join('')}</select><input id="bfq" class="find" placeholder="Find a player" autocomplete="off"></div>`;
 const inj=p=>p.inj?`<i class="binj" title="${E(p.inj.replace(/_/g,' ').toLowerCase())}">${E(p.inj==='DAY_TO_DAY'?'DTD':p.inj==='INJURY_RESERVE'?'IR':p.inj==='OUT'?'O':p.inj.slice(0,3))}</i>`:'';
 const who=(p,i)=>`<td class="bxr">${i+1}</td><td class="bpl">${face(hs(sport,p.id),p.n)}<span>${E(p.n)} ${inj(p)}<small class="bmut">${E(p.tm||'')} ${E((p.el&&p.el.length?p.el:[p.pos]).join(', '))}</small></span></td><td>${p.own!=null?Math.round(p.own)+'%':''}</td>`;
 let table;
 if(mode==='pts'){const inS=F.mode==='in';
  table=`<table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th title="Rostered in ESPN leagues">Own</th>${inS?'<th title="BFS projected fantasy points per game, rest of season">BFS FP/G</th><th>Season</th><th>Last 15 d</th><th>ESPN proj</th><th title="Projected points over the team\'s remaining games">ROS pts</th>':'<th title="BFS projected season total">BFS proj</th><th>Last season</th>'}</tr></thead><tbody>${P.map((p,i)=>`<tr>${who(p,i)}${inS?`<td class="bpw">${f1(p.fp)}</td><td>${f1(p.fp_s)}</td><td>${f1(p.fp_l15)}</td><td>${f1(p.fp_e)}</td><td>${p.ros!=null?Math.round(p.ros):'–'}</td>`:`<td class="bpw">${Math.round(p.fp)}</td><td class="bmut">${Object.entries(p.season||{}).filter(x=>x[1]!=null).map(([k,v])=>`${k} ${v}`).join(' · ')}</td>`}</tr>`).join('')}</tbody></table>`}
 else table=`<table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th>Own</th><th title="Total z-score">Value</th>${nine.map(c=>`<th>${E(c)}</th>`).join('')}</tr></thead><tbody>${P.map((p,i)=>`<tr>${who(p,i)}<td class="bpw">${sg(cv(p))}</td>${nine.map(c=>{const z=(p.z||{})[c];return `<td class="z" style="--z:${Math.max(-2.5,Math.min(2.5,z||0))}">${z==null?'–':sg(z)}</td>`}).join('')}</tr>`).join('')}</tbody></table>`;
 return head+ctl+`<div class="btw">${table}</div><p class="bmut bfoot">Stats, projections, ownership and injury status: ESPN's public fantasy data. Photos: ESPN.</p>`};

// ---------------------------------------------------------------- Stories
function storyCard(s){const ch=(s.blocks||[]).find(b=>b.chart);return `<a class="bstory" href="#story/${E(s.id)}"><span class="bsp">${E((SP[s.sport]||{}).s||(SP[s.sport]||{}).n||s.sport)}</span><b>${E(s.title)}</b><span class="bmut">${E(s.dek||'')}</span><small class="bmut">${E(ago(s.first||s.at))}${ch?' · chart':''}</small></a>`}
B.render.stories=async sport=>{const S=await B.data('stories');let L=(S&&S.stories||[]);if(sport!=='all')L=L.filter(s=>s.sport===sport);
 return `<div class="bday"><h2>BFS stories${sport!=='all'?' · '+E(SP[sport].n):''}</h2><span class="bmut">Written from the numbers, with their own charts</span></div>`+(L.length?`<div class="bstories">${L.slice(0,80).map(storyCard).join('')}</div>`:'<div class="panel">No stories yet for this sport. They are written as games are played.</div>')};
B.showStory=async id=>{B.ov('<div class="bload">Loading…</div>','story');const S=await B.data('stories');const s=(S&&S.stories||[]).find(x=>x.id===id);
 if(!s){B.ov('<div class="panel">That story is no longer available.</div>','story');return}
 const D=SP[s.sport]&&SP[s.sport].team?await B.data(s.sport):null;
 const blk=b=>{if(b.p)return `<p>${md(b.p)}</p>`;if(b.chart)return BFSC.draw(b.chart);
  if(b.table)return `<div class="btw"><table class="bxt"><thead><tr>${b.table.cols.map(c=>`<th>${E(c)}</th>`).join('')}</tr></thead><tbody>${b.table.rows.map((r,i)=>`<tr>${r.map((v,j)=>`<td>${j===2&&b.table.teams&&D?`<a href="#team/${s.sport}/${E(b.table.teams[i])}">${tLogo(D,b.table.teams[i])} ${E(v)}</a>`:E(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;return ''};
 const tm=s.team&&D&&D.teams[s.team];
 B.ov(`<article class="bart"><div class="bsp">${E((SP[s.sport]||{}).n||s.sport)} · ${E(new Date(s.first||s.at).toLocaleDateString(undefined,{month:'long',day:'numeric',year:'numeric'}))}</div><h1>${E(s.title)}</h1>${s.dek?`<p class="bdek">${E(s.dek)}</p>`:''}
 ${s.player?`<div class="bph">${face(s.player.hs,s.player.n)}<b>${E(s.player.n)}</b></div>`:tm?`<a class="bph" href="#team/${s.sport}/${E(s.team)}">${tLogo(D,s.team)}<b>${E(tm.n)}</b></a>`:''}
 ${(s.blocks||[]).map(blk).join('')}<p class="bmut bfoot">Every number here was computed by BFS from the game data${s.at!==(s.first||s.at)?`; updated ${E(ago(s.at))}`:''}. Charts and words are generated automatically and checked against the same data.</p></article>`,'story')};

// ---------------------------------------------------------------- UFC
const fhs=id=>`https://a.espncdn.com/i/headshots/mma/players/full/${id}.png`;
function fighter(M,id,p){const f=M.fighters[id]||{n:'?'};return `<a class="bfx" href="#fighter/${E(id)}">${face(fhs(id),f.n)}<span><b>${E(f.n)}</b><small class="bmut">${f.flag?`<img class="bflag" src="${E(f.flag)}" alt="${E(f.country||'')}">`:''}${E(f.rec||'')} · ${Math.round(f.elo||1500)}</small></span>${p!=null?`<em>${pc(p)}</em>`:''}</a>`}
B.render.events=async()=>{const M=await B.data('mma');if(!M)return '<div class="panel">UFC data is not available right now.</div>';const t=M.model.test||{};
 const card=(e,done)=>`<div class="panel bevent"><h3>${E(e.name)} <small class="bmut">${E(new Date(e.date).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}))}${e.venue?' · '+E(e.venue):''}</small></h3>${e.bouts.map(b=>`<div class="bbout${done?(b.res===1?' bxwa':b.res===0?' bxwb':''):''}"><small class="bmut">${E(b.wc||'')}${done&&b.m?` · ${b.m==='FIN'?'Finish':'Decision'}${b.rnd?` R${b.rnd} ${E(b.clock||'')}`:''}`:''}</small><div class="bbr">${fighter(M,b.a,b.p)}<span class="bvs">vs</span>${fighter(M,b.b,b.p==null?null:1-b.p)}</div>${done&&b.p!=null&&b.res!=null&&b.res!==.5?`<small class="bmut">BFS ${((b.p>.5)===(b.res===1))?'✓ picked the winner':'✗ upset'}</small>`:''}</div>`).join('')}</div>`;
 return `<div class="bday"><h2>UFC fights</h2><span class="bmut">BFS win chances from its UFC ratings · Updated ${E(ago(M.at))}</span></div>
 <details class="panel bexp"><summary><b>How the BFS UFC ratings work</b></summary><p>Every UFC fighter gets an Elo rating, updated after every bout since 2010 (a fighter's first UFC bout starts at 1500). A win moves a rating up by how surprising it was; finishes (KO/TKO, submission) count ${M.model.fin}× a decision, and new fighters' ratings move faster. The settings were chosen on 2014–2020 bouts only.</p>
 <p>Test, ${M.model.test_from}–now (${t['BFS Elo']?t['BFS Elo'].bouts:'–'} bouts never used to fit): BFS picked ${t['BFS Elo']?(t['BFS Elo'].picked*100).toFixed(1):'–'}% right (log loss ${t['BFS Elo']?t['BFS Elo'].logloss:'–'}), the fighter with the better UFC record so far ${t['Better UFC record so far']?(t['Better UFC record so far'].picked*100).toFixed(1):'–'}%, a coin flip 50%. UFC fights are hard to call: even the betting favorite loses about a third of the time.${M.year&&M.year.bouts?` This year: ${(M.year.picked*100).toFixed(1)}% of ${M.year.bouts} bouts.`:''}</p></details>
 ${(M.upcoming||[]).length?'<h3>Coming up</h3>'+M.upcoming.map(e=>card(e,false)).join(''):'<div class="panel">No upcoming UFC events on ESPN\'s schedule yet.</div>'}<h3>Recent results</h3>${(M.recent||[]).map(e=>card(e,true)).join('')}`};
B.render.rankings=async()=>{const M=await B.data('mma');if(!M)return '<div class="panel">UFC data is not available right now.</div>';const divs=Object.keys(M.divisions);const dv=divs.includes(st.mdiv)?st.mdiv:'p4p';
 setTimeout(()=>document.querySelectorAll('#hubbody [data-dv]').forEach(b=>b.onclick=()=>{st.mdiv=b.dataset.dv;B.refresh()}),0);
 const L=dv==='p4p'?M.p4p:M.divisions[dv];
 return `<div class="bday"><h2>BFS UFC rankings</h2><span class="bmut">Active fighters (a UFC bout in the last two years), by BFS rating</span></div><div class="pills bwrap"><button data-dv="p4p" class="${dv==='p4p'?'on':''}">Pound for pound</button>${divs.map(d=>`<button data-dv="${E(d)}" class="${d===dv?'on':''}">${E(d)}</button>`).join('')}</div>
 <div class="btw"><table class="bxt"><thead><tr><th>#</th><th>Fighter</th><th>Record</th><th>BFS rating</th><th>UFC</th><th>Streak</th><th>Last fight</th>${dv==='p4p'?'<th>Division</th>':''}</tr></thead><tbody>${L.map((id,i)=>{const f=M.fighters[id]||{};return `<tr><td class="bxr">${i+1}</td><td class="bpl"><a href="#fighter/${E(id)}">${face(fhs(id),f.n)}<span>${E(f.n)}${f.flag?` <img class="bflag" src="${E(f.flag)}" alt="${E(f.country||'')}">`:''}</span></a></td><td>${E(f.rec||'')}</td><td class="bpw">${Math.round(f.elo)}</td><td>${f.w}-${f.l}</td><td>${E(f.strk||'')}</td><td>${E(f.last||'')}</td>${dv==='p4p'?`<td>${E(f.wc||'')}</td>`:''}</tr>`}).join('')}</tbody></table></div>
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
B.render.news=async()=>{const X=await B.data('boxing');const N=(X&&X.news)||[];return `<div class="bday"><h2>Boxing headlines</h2><span class="bmut">From ESPN · links open ESPN</span></div><div class="bnews">${N.map(n=>`<a class="panel bnw" href="${E(n.u)}" target="_blank" rel="noopener">${n.img?`<img src="${E(n.img)}" alt="" loading="lazy">`:''}<span><b>${E(n.t)}</b><small class="bmut">${E(n.d)}</small><small class="bmut">${n.at?E(ago(n.at)):''}${n.by?' · '+E(n.by):''}</small></span></a>`).join('')||'<div class="panel">No headlines right now.</div>'}</div>`};
})();
