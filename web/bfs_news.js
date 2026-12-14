/* BFS News and Search. The home page is a news page for every sport (a live scores strip, BFS's own stories, the NFL's
   BFS Originals and headlines from around the leagues); each sport's News page is the same, for that sport. Search
   looks through everything on BFS: teams, players, fighters, champions, stories, articles, community posts, people
   and pages; Enter opens every result. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;if(!(m>=0))return '';return m<60?Math.max(1,Math.round(m))+'m':m<1440?Math.round(m/60)+'h':Math.round(m/1440)+'d'};
const SPS=s=>(SP[s]||{}).s||(SP[s]||{}).n||String(s||'').toUpperCase();
const KIND=()=>B.KIND||{};
const hasNFL=()=>typeof ART!=='undefined'&&Array.isArray(ART);
const CHI={line:'<path d="M3 17l5-6 4 3 6-8 3 2"/>',bars:'<path d="M5 20V10M10 20V4M15 20v-7M20 20V8"/>',scatter:'<circle cx="6" cy="16" r="1.6"/><circle cx="10" cy="9" r="1.6"/><circle cx="15" cy="13" r="1.6"/><circle cx="18" cy="6" r="1.6"/>',
 dumbbell:'<path d="M5 8h10M8 16h11"/><circle cx="5" cy="8" r="2"/><circle cx="15" cy="8" r="2"/><circle cx="8" cy="16" r="2"/><circle cx="19" cy="16" r="2"/>',range:'<path d="M5 7h12M8 12h11M4 17h9"/>',calib:'<path d="M4 20L20 4"/><circle cx="8" cy="15" r="1.6"/><circle cx="15" cy="9" r="1.6"/>',
 cbar:'<path d="M12 3v18M12 7h7M12 12H6M12 17h5"/>',pctl:'<path d="M4 7h14M4 12h9M4 17h12"/>',odds:'<rect x="3" y="9" width="18" height="6" rx="2"/>',versus:'<path d="M12 4v16M5 8h6M13 8h4M7 13h4M13 13h7"/>',fight:'<path d="M12 4v16M6 8h6M12 13h6"/>',odds2:'<path d="M4 7h14M4 12h9M4 17h12"/>',table:'<path d="M4 5h16v14H4zM4 10h16M4 15h16M10 5v14"/>'};
function chIcon(s){const c=(s.blocks||[]).find(b=>b.chart);const t=c?c.chart.type:(s.blocks||[]).some(b=>b.table)?'table':null;return t?`<svg class="nchi" viewBox="0 0 24 24" aria-hidden="true">${CHI[t]||CHI.line}</svg>`:''}
async function teamOf(s){if(!s.team&&!(s.teams||[]).length)return null;const D=SP[s.sport]&&SP[s.sport].team?await B.data(s.sport):null;const t=D&&D.teams[s.team||s.teams[0]];return t||null}
function visual(s,D){const t=D&&D.teams&&D.teams[s.team||(s.teams||[])[0]];if(s.player)return `<span class="nvis pl"><img src="${E(s.player.hs)}" alt="" loading="lazy" onerror="this.remove()"></span>`;
 if(t)return `<span class="nvis" style="--tc:${BFSC.vis(t.c,t.c2)}">${t.logo?`<img src="${E(t.logo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</span>`;
 return `<span class="nvis sp"><svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[s.sport]||B.ICON.all}</svg></span>`}
// a BFS story in a list
function storyRow(s,D){return `<a class="nwrow" href="#story/${E(s.id)}">${visual(s,D)}<span class="nrb"><span class="nk2"><b>${E(SPS(s.sport))}</b> · ${E(KIND()[s.kind]||'Analysis')}</span><b class="nh">${E(s.title)}</b><span class="nd">${E(s.dek||'')}</span><small>${chIcon(s)}${E(ago(s.first||s.at))}${s.first&&s.at&&s.at!==s.first?' · updated':''}</small></span></a>`}
B.storyRow=s=>storyRow(s,B.st.D[s.sport]);
function artRow(a){const img=typeof artImg==='function'?artImg(a):null;return `<a class="nwrow" href="#news/a/${E(a.id)}">${img?`<span class="nvis ph"><img src="${E(img)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></span>`:`<span class="nvis sp"><svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON.nfl}</svg></span>`}<span class="nrb"><span class="nk2"><b>NFL</b> · BFS Original${a.kind?' · '+E(({breaking:'Breaking',preview:'Game preview',outlook:'Game outlook',slate:'Sunday outlook',recap:'Recap',injuries:'Injury report',landscape:'Fantasy landscape'})[a.kind]||''):''}</span><b class="nh">${E(a.title)}</b><span class="nd">${E(a.dek||'')}</span><small>${E(ago(a.upd||a.pub))}</small></span></a>`}
function hlRow(h){return `<a class="hrow" href="${E(h.u)}" target="_blank" rel="noopener">${h.img?`<img src="${E(h.img)}" alt="" loading="lazy" onerror="this.remove()">`:''}<span><small><b>${E(SPS(h.sport))}</b> · ESPN · ${E(ago(h.at))}</small><b>${E(h.t)}</b></span></a>`}
// the lead story: big, with its first chart drawn
const CPRI={line:6,scatter:6,range:6,calib:5,bars:5,cbar:5,dumbbell:4,pctl:4,versus:3,fight:3,odds2:2,odds:1};
function lead(s,D){const t=D&&D.teams&&D.teams[s.team||(s.teams||[])[0]];const ch=(s.blocks||[]).filter(b=>b.chart).sort((a,b)=>(CPRI[b.chart.type]||0)-(CPRI[a.chart.type]||0))[0];const p=(s.blocks||[]).find(b=>b.p);
 return `<a class="nlead" href="#story/${E(s.id)}" style="--tc:${t?BFSC.vis(t.c,t.c2):'var(--acc)'}"><div class="nlt"><span class="nk2"><b>${E(SPS(s.sport))}</b> · ${E(KIND()[s.kind]||'Analysis')} · ${E(ago(s.first||s.at))}</span><h2>${E(s.title)}</h2><p class="nd">${E(s.dek||'')}</p>${p?`<p class="nlp">${E(p.p.replace(/\*\*/g,'').slice(0,240))}${p.p.length>240?'…':''}</p>`:''}<span class="nread">Read the story →</span></div>${ch?`<div class="nlc">${BFSC.draw(ch.chart)}</div>`:t&&t.logo?`<div class="nlc nll"><img src="${E(t.logo)}" alt=""></div>`:''}</a>`}
function second(s,D){const t=D&&D.teams&&D.teams[s.team||(s.teams||[])[0]];return `<a class="nsec" href="#story/${E(s.id)}" style="--tc:${t?BFSC.vis(t.c,t.c2):'var(--acc)'}">${visual(s,D)}<span class="nk2"><b>${E(SPS(s.sport))}</b> · ${E(KIND()[s.kind]||'Analysis')}</span><b class="nh">${E(s.title)}</b><span class="nd">${E(s.dek||'')}</span><small>${chIcon(s)}${E(ago(s.first||s.at))}</small></a>`}

// ---------------------------------------------------------------- the scores strip
async function strip(sports){
 const day=B.etDay();const L=await Promise.all(sports.map(async s=>{let G=await B.scoreboard(s,day).catch(()=>[]);
  if(!G.length&&s!=='mma'){const t=await B.scoreboard(s,B.addDays(day,1)).catch(()=>[]);G=t.slice(0,8)}
  const D=s==='mma'?null:await B.data(s);if(SP[s].coll){const top=new Set((D&&D.order||[]).slice(0,25));G=G.filter(g=>g.h&&g.a&&(g.h.rank||g.a.rank||top.has(g.h.id)||top.has(g.a.id)))}
  return G.map(g=>({s,g,D}))}));
 const all=L.flat().sort((a,b)=>(a.g.state==='in'?0:a.g.state==='pre'?1:2)-(b.g.state==='in'?0:b.g.state==='pre'?1:2)||new Date(a.g.date)-new Date(b.g.date)).slice(0,40);
 if(!all.length)return '';
 if(all.some(x=>x.g.state==='in'))setTimeout(()=>{const req=st.req;setTimeout(async()=>{if(req!==st.req||document.hidden||document.body.dataset.tab!=='hub'||st.view!=='news')return;const el=$('nstrip');if(el){const h=await strip(sports);if(req===st.req&&$('nstrip'))$('nstrip').outerHTML=h}},30000)},0);
 return `<div class="nstrip" id="nstrip" aria-label="Scores"><div class="nstrc">${all.map(x=>B.chip(x.s,x.g,x.D)).join('')}</div><a class="nstrm" href="${sports.length>1?'#s/all/scores':sports[0]==='nfl'?'#live':sports[0]==='mma'?'#s/mma/events':`#s/${sports[0]}/scores`}">All scores →</a></div>`}

// ---------------------------------------------------------------- News (home = every sport)
const ALLS=B.TEAMS.concat(['ucl','mma','boxing']);
// the sports filter on the home page: one entry per sport bar item (soccer opens the last league used)
const NAVS=()=>B.ORDER.filter(k=>k!=='all').map(k=>k==='soccer'?[B.lastSoc(),'Soccer']:[k,SPS(k)]);
B.render.news=async(sport,req)=>{
 const sports=sport==='all'?ALLS:[sport];
 const [S,Ds,strp]=await Promise.all([B.data('stories'),Promise.all(sports.map(s=>SP[s]&&SP[s].team?B.data(s):null)),strip(sports.filter(s=>s!=='boxing'))]);
 const DM={};sports.forEach((s,i)=>DM[s]=Ds[i]);
 let L=(S&&S.stories||[]).filter(s=>sports.includes(s.sport));
 // what leads: the newest important story (fresh power rankings, upsets, previews and streaks ahead of evergreen pieces)
 const W={upset:1.6,preview:1.5,power:1.4,streak:1.3,skid:1.3,sim:1.3,market:1.3,recap:1.2,player:1.1,turn:1.1};
 const age=s=>(Date.now()-new Date(s.first||s.at))/36e5;
 L=L.slice().sort((a,b)=>new Date(b.first||b.at)-new Date(a.first||a.at));
 const pick=L.slice(0,30).sort((a,b)=>(W[b.kind]||1)/(1+age(b)/18)-(W[a.kind]||1)/(1+age(a)/18));
 // under it: two more, each a different kind of story (and sport, on the home page) from the lead and each other
 const ld=pick[0],sec=[];for(const s of pick){if(sec.length>=2)break;if(s===ld)continue;const seen=[ld,...sec].filter(Boolean);if(seen.some(x=>x.kind===s.kind)||(sport==='all'&&seen.some(x=>x.sport===s.sport)))continue;sec.push(s)}
 for(const s of pick){if(sec.length>=2)break;if(s!==ld&&!sec.includes(s))sec.push(s)}
 const used=new Set([ld,...sec].filter(Boolean).map(s=>s.id));
 let feed=L.filter(s=>!used.has(s.id)).map(s=>({t:new Date(s.first||s.at),h:storyRow(s,DM[s.sport])}));
 if((sport==='all'||sport==='nfl')&&hasNFL())feed=feed.concat(ART.slice(0,sport==='nfl'?40:12).map(a=>({t:new Date(a.upd||a.pub||0),h:artRow(a)})));
 feed.sort((a,b)=>b.t-a.t);
 const n0=st.nmore||30,shown=feed.slice(0,n0);
 const filt=sport==='all'?`<nav class="nwfilt" aria-label="Sports">${NAVS().map(([s,n])=>`<a href="#s/${s}/news">${E(n)}</a>`).join('')}</nav>`:'';
 const side=`<aside class="nwside"><div class="panel nhl" id="nheads"><h3>Around the ${sport==='all'?'leagues':E(SPS(sport))}</h3><div class="bload">Loading headlines…</div></div><div id="nside2"></div></aside>`;
 const fav=await B.favStrip(sports).catch(()=>'');
 const html=`${fav}${strp}${filt}<div class="nwrap2"><div class="nmain">${ld?lead(ld,DM[ld.sport]):''}${sec.length?`<div class="nsecs">${sec.map(s=>second(s,DM[s.sport])).join('')}</div>`:''}
  <h3 class="nfh">Latest from BFS</h3><div class="nlist">${shown.map(x=>x.h).join('')||'<div class="panel">No stories yet. BFS writes them as games are played.</div>'}</div>${feed.length>n0?'<button class="ghost nwmore" type="button" onclick="BFS.st.nmore=(BFS.st.nmore||30)+30;BFS.refresh()">More stories</button>':''}</div>${side}</div>`;
 // after the page is in: headlines and the side panels (they load from ESPN and the data files)
 setTimeout(async()=>{if(req!==st.req)return;
  const H=(await Promise.all(sports.filter(s=>sport!=='all'||(s!=='ncaam'&&(!B.isSoc(s)||s==='epl'))).map(s=>B.headlines(s,sport==='all'?3:12).catch(()=>[])))).flat().sort((a,b)=>new Date(b.at)-new Date(a.at)).slice(0,sport==='all'?14:12);
  const el=$('nheads');if(el&&req===st.req)el.innerHTML=`<h3>Around the ${sport==='all'?'leagues':E(SPS(sport))}</h3>${H.length?H.map(hlRow).join(''):'<p class="bmut">No headlines right now.</p>'}<small class="bmut nsrc">Headlines link to ESPN.</small>`},0);
 setTimeout(async()=>{const s2=$('nside2');if(!s2||req!==st.req)return;let h='';
  if(sport==='all'){h=`<div class="panel"><h3>No. 1 in BFS Power</h3>${B.TEAMS.map(s=>{const D=DM[s];if(!D||!D.order||!D.order.length)return '';const t=D.teams[D.order[0]];return `<a class="ntop" href="#s/${s}/power"><small>${E(SPS(s))}</small>${B.logo(t.logo,t.ab)}<b>${E(t.s||t.n)}</b><span>${E(t.rec)}</span></a>`}).join('')}</div>`}
  else if(DM[sport]&&DM[sport].order){const D=DM[sport];h=`<div class="panel"><h3>BFS Power top 10</h3><ol class="bmini">${D.order.slice(0,10).map(t=>{const m=D.teams[t];return `<li><a href="#team/${sport}/${E(t)}">${B.logo(m.logo,m.ab)}<span>${E(m.s||m.n)}</span><small>${E(m.rec)}</small><b>${BFSC.sgn(m.P)}</b></a></li>`}).join('')}</ol><a class="bmore" href="#s/${sport}/power">Full rankings →</a></div>`}
  else if(sport==='mma'){const M=await B.data('mma');const e=M&&(M.upcoming||[])[0];if(e)h=`<div class="panel"><h3>Next: ${E(e.name)}</h3>${e.bouts.slice(0,5).map(b=>`<div class="nfight"><span>${E((M.fighters[b.a]||{}).n||'?')}</span><b>${b.p!=null?Math.round(b.p*100)+'%':''}</b><span>${E((M.fighters[b.b]||{}).n||'?')}</span></div>`).join('')}<a class="bmore" href="#s/mma/events">BFS picks for every fight →</a></div>`}
  else if(sport==='boxing'){const X=await B.data('boxing');const U=((X&&X.men)||[]).filter(d=>d.status==='undisputed');if(U.length)h=`<div class="panel"><h3>Undisputed champions</h3>${U.map(d=>`<div class="nfight"><span>${E(d.div)}</span><b>${E(d.top||'')}</b></div>`).join('')}<a class="bmore" href="#s/boxing/champs">Every belt →</a></div>`}
  if(req===st.req&&$('nside2'))$('nside2').innerHTML=h;
  try{const T=window.BFSSOC&&BFSSOC.trending?await BFSSOC.trending(sport==='all'?'':sport):null;if(T&&T.length&&req===st.req&&$('nside2'))$('nside2').insertAdjacentHTML('beforeend',`<div class="panel"><h3>Trending in Community</h3><ol class="cmtr">${T.map(([t,n])=>`<li><a href="#tag/${E(t)}">#${E(t)}</a><span class="bmut">${n} post${n>1?'s':''}</span></li>`).join('')}</ol><a class="bmore" href="#community">Open Community →</a></div>`)}catch(e){}},0);
 return html};

// ---------------------------------------------------------------- a fantasy player (NBA, NHL, MLB) from search
B.showPlayer=async(sport,id)=>{const [F,D]=await Promise.all([B.data(sport+'_fantasy'),B.data(sport)]);const p=F&&F.players.find(x=>String(x.id)===String(id));if(!p){B.ov('<div class="panel">Player not found.</div>','team');return}
 const z=Object.entries(p.z||{}).filter(x=>x[1]!=null),T=(D&&D.teams)||{},tid=String(p.tid||'');
 const rk=[p.rk_p?`No. ${p.rk_p} in points leagues`:'',p.rk_c?`No. ${p.rk_c} in category leagues`:'',p.adp!=null?`ADP ${Math.round(p.adp)}`:''].filter(Boolean);
 // the season line (ESPN's per-game averages), with the shooting percentages worked out
 const S=p.season||{},pct=(m,a)=>S[m]!=null&&S[a]?(S[m]/S[a]*100).toFixed(1)+'%':null;
 const line=Object.entries(S).filter(([k,v])=>v!=null).map(([k,v])=>[k,k==='ATOI'?`${Math.floor(v/60)}:${String(Math.round(v%60)).padStart(2,'0')}`:typeof v==='number'?(Math.abs(v)<1&&v!==0&&/AVG|OBP|SLG|OPS|SV%/.test(k)?v.toFixed(3).replace(/^0/,''):BFSC.fmt(v,['ERA','WHIP','GAA'].includes(k)?2:1)):v]);
 if(sport==='nba'){const fg=pct('FGM','FGA'),ft=pct('FTM','FTA'),tp=pct('3PM','3PA');if(fg)line.push(['FG%',fg]);if(ft)line.push(['FT%',ft]);if(tp)line.push(['3P%',tp])}
 // the next games, each against the opponent's BFS defensive rating (a tough or soft matchup = 0.75 standard deviations from average)
 const defs=Object.values(T).map(t=>t.def).filter(v=>v!=null),dm=defs.reduce((a,b)=>a+b,0)/(defs.length||1),dsd=Math.sqrt(defs.reduce((a,b)=>a+(b-dm)**2,0)/(defs.length||1))||1;
 const nx=tid?(D&&D.next||[]).filter(g=>g.h===tid||g.a===tid).slice(0,6):[];
 const sched=nx.length?`<section class="panel plx"><h3>Next games</h3><div class="plsch">${nx.map(g=>{const home=g.h===tid,o=T[home?g.a:g.h]||{},q=o.def==null?0:(o.def-dm)/dsd,tag=q>=.75?'tough':q<=-.75?'soft':'avg';
   return `<a class="${tag}" href="#g/${sport}/${E(g.id)}"><small>${E(new Date(g.date).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}))}</small><b>${home?'vs':'@'} ${E(o.ab||'')}</b><em>${tag==='tough'?'Tough D':tag==='soft'?'Soft D':'Average D'}</em></a>`}).join('')}</div>
   <p class="bmut">Matchups use the opponent's BFS defensive rating; tough or soft means at least 0.75 standard deviations better or worse than an average ${E(SP[sport].n)} defense.</p></section>`:'';
 B.ov(`<div class="tmh"><span class="bface" style="width:72px;height:72px"><img src="https://a.espncdn.com/i/headshots/${SP[sport].hs}/players/full/${E(p.id)}.png" alt="" onerror="this.remove()"></span><div><h2>${E(p.n)}</h2><div class="bmut">${p.tid?`<a href="#team/${sport}/${E(p.tid)}">${E(p.tm||'')}</a>`:E(p.tm||'')} · ${E((p.el&&p.el.length?p.el:[p.pos]).join(', '))}${p.own!=null?` · ${Math.round(p.own)}% rostered`:''}${p.inj?` · ${E(p.inj.replace(/_/g,' ').toLowerCase())}`:''}</div>${rk.length?`<div class="bmut">${E(rk.join(' · '))}</div>`:''}</div><div class="tmp"><b>${BFSC.fmt(p.fp,1)}</b><small>BFS ${F.mode==='in'?'fantasy points a game':'projected points'}</small></div></div>
 ${F.mode==='in'?`<div class="bstat">${[['Season',p.fp_s],['Last 15 days',p.fp_l15],['ESPN projection',p.fp_e],['Rest of season',p.ros!=null?Math.round(p.ros):null]].map(x=>`<div><small>${x[0]}</small><b>${x[1]==null?'–':typeof x[1]==='number'&&x[0]!=='Rest of season'?BFSC.fmt(x[1],1):x[1]}</b></div>`).join('')}</div>`:''}
 ${line.length?`<section class="panel plx"><h3>${F.mode==='in'?'Per game this season':'Last season'}</h3><div class="plline">${line.map(([k,v])=>`<div><small>${E(k)}</small><b>${E(v)}</b></div>`).join('')}</div></section>`:''}
 ${sched}<div id="plglog"></div>
 ${z.length?BFSC.draw({type:'cbar',title:'Category value (z-score vs the average rostered player)',rows:z.map(([k,v])=>({k,v})),d:1,note:'Right of the line helps your team in that category; left hurts. 1.0 = one standard deviation better than average.'}):''}
 <p class="bmut">Points: ESPN's default ${E(SP[sport].n)} scoring. Stats and game log: ESPN. <a href="#s/${sport}/fantasy">All ${E(SP[sport].n)} fantasy rankings →</a></p>`,'team');
 glog(sport,p.id)};
// the player's last games, straight from ESPN (left out quietly if ESPN does not answer)
const GLC=(sport,lab)=>sport==='nba'?['MIN','PTS','REB','AST','STL','BLK','TO','FG','3PT']:sport==='nhl'?(lab.includes('SA')||lab.includes('GA')?['GA','SA','SV','SV%','TOI']:['G','A','PTS','+/-','S','PIM','PPG','TOI/G'])
 :sport==='mlb'?(lab.includes('IP')?['IP','H','R','ER','BB','K','HR','ERA']:['AB','R','H','HR','RBI','BB','SO','SB','AVG']):lab;
async function glog(sport,id){const el=document.getElementById('plglog');if(!el)return;
 try{const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),8000);
  const r=await fetch(`https://site.web.api.espn.com/apis/common/v3/sports/${SP[sport].e}/athletes/${encodeURIComponent(id)}/gamelog`,{signal:ctl.signal});clearTimeout(tm);if(!r.ok)return;const j=await r.json();
  const lab=j.labels||[],EV=j.events||{},stp=(j.seasonTypes||[]).find(x=>/regular/i.test(x.displayName||''))||(j.seasonTypes||[])[0];if(!stp||!lab.length)return;
  const rows=[];(stp.categories||[]).forEach(c=>(c.events||[]).forEach(e=>{if(e&&e.eventId&&Array.isArray(e.stats))rows.push(e)}));if(!rows.length)return;
  const want=GLC(sport,lab).map(k=>lab.indexOf(k)).filter(i=>i>=0).slice(0,9),cols=want.length?want:lab.map((_,i)=>i).slice(0,8);
  const last=rows.slice(0,8);if(!document.getElementById('plglog'))return;
  el.innerHTML=`<section class="panel plx"><h3>Last ${last.length} games</h3><div class="btw"><table class="bxt"><thead><tr><th>Date</th><th>Opp</th><th>Result</th>${cols.map(i=>`<th>${E(lab[i])}</th>`).join('')}</tr></thead><tbody>${last.map(e=>{const g=EV[e.eventId]||{},o=g.opponent||{};
   return `<tr><td>${g.gameDate?E(new Date(g.gameDate).toLocaleDateString(undefined,{month:'numeric',day:'numeric'})):''}</td><td>${E((g.atVs||'')+' '+(o.abbreviation||''))}</td><td class="${g.gameResult==='W'?'bxw':g.gameResult==='L'?'bxl':''}">${E((g.gameResult||'')+' '+(g.score||''))}</td>${cols.map(i=>`<td>${E(e.stats[i]??'')}</td>`).join('')}</tr>`}).join('')}</tbody></table></div></section>`}
 catch(e){/* no game log: the page stands without it */}}

// ---------------------------------------------------------------- search
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9#@ ]+/g,' ').replace(/\s+/g,' ').trim();
const PAGES=[['Scores today','#s/all/scores','scores live games today results schedule'],['Power rankings','#s/all/power','power rankings best teams'],['Community','#community','community posts social feed people'],['Messages','#dm','messages dm direct inbox'],
 ['NFL fantasy rankings','#players','fantasy football rankings start sit projections'],['NFL trade values','#players/values','trade values trade chart dynasty'],['My league','#league','my league lineup waivers matchup roster'],['Mock draft','#draft','mock draft draft board spin draft'],
 ['Fantasy help: trade analyzer','#help','trade analyzer waivers trends matchups betting props parlays'],['How BFS works','#learn','learn how it works accuracy sources'],['NFL standings','#s/nfl/standings','nfl standings'],['NBA standings','#s/nba/standings','nba standings'],['NHL standings','#s/nhl/standings','nhl standings'],['MLB standings','#s/mlb/standings','mlb standings'],
 ['NBA fantasy','#s/nba/fantasy','nba fantasy basketball rankings categories'],['NHL fantasy','#s/nhl/fantasy','nhl fantasy hockey rankings'],['MLB fantasy','#s/mlb/fantasy','mlb fantasy baseball rankings'],['UFC fights and picks','#s/mma/events','ufc mma fights picks card'],['UFC rankings','#s/mma/rankings','ufc rankings pound for pound p4p'],['Boxing champions','#s/boxing/champs','boxing champions belts undisputed'],
 ['College football top 25','#s/ncaaf/power','college football cfb top 25 rankings poll'],["Men's college basketball top 25",'#s/ncaam/power','college basketball cbb march madness top 25 rankings']];
let IDX=null,IDXAT=0;
async function index(){if(IDX&&Date.now()-IDXAT<6e5)return IDX;const out=[];
 const T=B.TEAMS;const [Ds,Fs,M,X,S]=await Promise.all([Promise.all(T.map(s=>B.data(s))),Promise.all(['nba','nhl','mlb'].map(s=>B.data(s+'_fantasy'))),B.data('mma'),B.data('boxing'),B.data('stories')]);
 T.forEach((s,i)=>{const D=Ds[i];if(!D)return;D.order.forEach(t=>{const m=D.teams[t];out.push({k:'team',s,id:t,n:m.n,x:[m.s,m.ab,m.conf].filter(Boolean).join(' '),sub:`${SPS(s)} · ${m.rec} · BFS No. ${m.rk}`,img:m.logo,h:`#team/${s}/${t}`,w:SP[s].coll?.9:1.2})})});
 ['nba','nhl','mlb'].forEach((s,i)=>{const F=Fs[i];if(!F)return;F.players.forEach(p=>out.push({k:'player',s,id:p.id,n:p.n,x:[p.tm,p.pos].filter(Boolean).join(' '),sub:`${SPS(s)} · ${p.tm||''} ${p.pos||''} · ${BFSC.fmt(p.fp,1)} ${F.mode==='in'?'FP/G':'proj'}`,img:`https://a.espncdn.com/i/headshots/${SP[s].hs}/players/full/${p.id}.png`,h:`#pl/${s}/${p.id}`,w:1+(p.own||0)/200}))});
 if(typeof P!=='undefined'&&Array.isArray(P))P.forEach(p=>out.push({k:'player',s:'nfl',id:p.id,n:p.n,x:[p.t,p.p,typeof TNAME!=='undefined'?TNAME[p.t]:''].filter(Boolean).join(' '),sub:`NFL · ${p.t} ${p.p}`,nfl:1,w:1.1}));
 if(M)Object.entries(M.fighters||{}).forEach(([id,f])=>{if(f.n&&(f.active||f.last))out.push({k:'fighter',s:'mma',id,n:f.n,x:[f.wc,f.country].filter(Boolean).join(' '),sub:`UFC · ${f.rec||''} · ${f.wc||''}`,img:`https://a.espncdn.com/i/headshots/mma/players/full/${id}.png`,h:`#fighter/${id}`,w:.9})});
 if(X)['men','women'].forEach(w=>(X[w]||[]).forEach(d=>Object.entries(d.champs||{}).forEach(([b,L])=>(L||[]).forEach(c=>out.push({k:'boxer',s:'boxing',n:c.name,x:`${d.div} ${b} champion`,sub:`Boxing · ${d.div}${w==='women'?' (women)':''} · ${b}`,h:'#s/boxing/champs',w:.9})))));
 if(S)(S.stories||[]).forEach(s=>out.push({k:'story',s:s.sport,id:s.id,n:s.title,x:(s.dek||'')+' '+(s.blocks||[]).filter(b=>b.p&&!b.x).map(b=>b.p).join(' ').slice(0,600),sub:`${SPS(s.sport)} · ${(B.KIND||{})[s.kind]||'Story'} · ${ago(s.first||s.at)} ago`,h:`#story/${s.id}`,t:s.first||s.at,w:1}));
 if(hasNFL())ART.forEach(a=>out.push({k:'story',s:'nfl',id:a.id,n:a.title,x:a.dek||'',sub:`NFL · BFS Original · ${ago(a.upd||a.pub)} ago`,h:`#news/a/${a.id}`,t:a.upd||a.pub,w:1}));
 PAGES.forEach(([n,h,x])=>out.push({k:'page',n,x,sub:'Page',h,w:.8}));
 out.forEach(o=>{o.nn=norm(o.n);o.nx=norm(o.x)});IDX=out;IDXAT=Date.now();return out}
function score(o,q,toks){const n=o.nn;let sc=0;
 if(n===q)sc=100;else if(n.startsWith(q))sc=80;else if(n.split(' ').some(w=>w.startsWith(q)))sc=65;else if(n.includes(q))sc=50;
 else if(toks.every(t=>n.includes(t)||o.nx.includes(t)))sc=toks.every(t=>n.includes(t))?45:o.k==='story'?25:30;
 else return 0;
 if(o.k==='story'&&o.t)sc+=Math.max(0,8-(Date.now()-new Date(o.t))/864e5);return sc*(o.w||1)}
async function find(q,lim){const Q=norm(q);if(Q.length<2)return [];const toks=Q.split(' ').filter(t=>t.length>1);const I=await index();
 return I.map(o=>[score(o,Q,toks),o]).filter(x=>x[0]>0).sort((a,b)=>b[0]-a[0]).slice(0,lim||400).map(x=>x[1])}
const KL={team:'Teams',player:'Players',fighter:'UFC fighters',boxer:'Boxing champions',story:'Stories',page:'Pages',post:'Community posts',person:'People',tag:'Hashtags'};
function resRow(o){const img=o.img?`<img src="${E(o.img)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`:o.nfl&&typeof PI!=='undefined'&&typeof avatar==='function'&&PI[o.id]?avatar(PI[o.id],34):`<span class="srk">${o.k==='story'?'¶':o.k==='page'?'→':o.k==='tag'?'#':o.k==='person'?'@':'•'}</span>`;
 const a=o.nfl?`href="#" data-pl="${E(o.id)}"`:`href="${E(o.h)}"`;return `<a class="srow" ${a}>${img}<span><b>${E(o.n)}</b><small>${E(o.sub||'')}</small></span></a>`}
async function social(q){const S=window.BFSSOC;if(!S||!S.search)return [];try{return await S.search(q)}catch(e){return []}}
B.search.results=async q=>{q=String(q||'').trim();
 B.ov(`<div class="sform2"><form id="sform2" role="search"><input id="sq2" type="search" value="${E(q)}" placeholder="Search BFS" aria-label="Search BFS" autocomplete="off"><button class="btn" type="submit">Search</button></form></div><div id="sres"><div class="bload">Searching…</div></div>`,'search');
 const f=$('sform2');if(f)f.onsubmit=e=>{e.preventDefault();const v=$('sq2').value.trim();if(v)location.hash='search/'+encodeURIComponent(v)};
 if(!q){$('sres').innerHTML='<p class="bmut">Type a team, player, fighter, story, hashtag or person.</p>';return}
 const [R,SOC]=await Promise.all([find(q),social(q)]);const all=R.concat(SOC);
 const groups={};all.forEach(o=>(groups[o.k]=groups[o.k]||[]).push(o));
 const order=['team','player','fighter','boxer','story','person','tag','post','page'];
 const el=$('sres');if(!el)return;
 el.innerHTML=all.length?`<p class="bmut">${all.length} result${all.length>1?'s':''} for “${E(q)}”</p>`+order.filter(k=>groups[k]).map(k=>`<section class="sgrp"><h3>${KL[k]} <small class="bmut">${groups[k].length}</small></h3><div class="slist">${groups[k].slice(0,k==='story'||k==='post'?30:k==='player'?40:20).map(resRow).join('')}</div></section>`).join('')
  :`<div class="panel">Nothing on BFS matches “${E(q)}”. Try a team or player name, a sport, or a #hashtag.</div>`};
// typing: suggestions under the box; Enter: every result
let acT=null;
async function suggest(inp,box){const q=inp.value.trim();if(q.length<2){box.hidden=true;return}const R=(await find(q,8));if(inp.value.trim()!==q)return;
 box.innerHTML=(R.length?R.map(resRow).join(''):'')+`<a class="srow sall" href="#search/${encodeURIComponent(q)}"><span class="srk">↵</span><span><b>See everything for “${E(q)}”</b><small>Teams, players, stories, posts, people</small></span></a>`;box.hidden=false}
function wire(form,inp,box){if(!form||form.dataset.w)return;form.dataset.w='1';
 inp.addEventListener('input',()=>{clearTimeout(acT);acT=setTimeout(()=>suggest(inp,box),120)});
 inp.addEventListener('focus',()=>{index().catch(()=>{});if(inp.value.trim().length>1)suggest(inp,box)});
 inp.addEventListener('keydown',e=>{if(e.key==='Escape'){box.hidden=true;inp.blur()}});
 form.addEventListener('submit',e=>{e.preventDefault();const q=inp.value.trim();if(!q)return;box.hidden=true;inp.blur();document.body.classList.remove('sopen');location.hash='search/'+encodeURIComponent(q)});
 document.addEventListener('click',e=>{if(!form.contains(e.target))box.hidden=true;else if(e.target.closest('.srow'))setTimeout(()=>{box.hidden=true;document.body.classList.remove('sopen')},0)})}
B.search.open=()=>{const f=$('gsform'),i=$('gsq');if(!f)return;document.body.classList.add('sopen');wire(f,i,$('gsac'));setTimeout(()=>i.focus(),30)};
function init(){const f=$('gsform');if(f)wire(f,$('gsq'),$('gsac'));
 // the header's search button opens this search (it used to open the NFL player finder)
 document.addEventListener('click',e=>{const b=e.target.closest('#qsbtn');if(b){e.preventDefault();e.stopImmediatePropagation();if(document.body.classList.contains('sopen')){document.body.classList.remove('sopen')}else B.search.open()}
  if(e.target.closest('.sclose'))document.body.classList.remove('sopen')},true);
 // an NFL player picked from search opens his card; close the search first
 document.addEventListener('click',e=>{if(e.target.closest('#bfsov [data-pl], #gsac [data-pl]')){B.closeOv();document.body.classList.remove('sopen')}},true);
 addEventListener('keydown',e=>{if(e.key==='/'&&!/input|textarea|select/i.test((document.activeElement||{}).tagName||'')){e.preventDefault();B.search.open()}})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else setTimeout(init,0);
// fantasy player pages: #pl/<sport>/<id>
(()=>{const r0=B.route;B.route=h=>{const [k,a,b]=String(h||'').split('/');if(k==='pl'&&SP[a]&&b){if(!['hub','community'].includes(document.body.dataset.tab))B.openHub(a,'fantasy');B.showPlayer(a,b);return true}return r0(h)}})();

// ---------------------------------------------------------------- favorites: star a team or a player; they lead the home page
// stored as {t:["nba:24",…],p:["nhl:3895074",…]} under bfs_fav, which follows a signed-in account to every device
const FV=()=>{try{const o=JSON.parse(localStorage.getItem('bfs_fav')||'{}');return {t:Array.isArray(o.t)?o.t:[],p:Array.isArray(o.p)?o.p:[]}}catch(e){return {t:[],p:[]}}};
const favHas=(k,key)=>FV()[k].includes(key);
function favSet(k,key,on){const o=FV();o[k]=o[k].filter(x=>x!==key);if(on)o[k].unshift(key);o[k]=o[k].slice(0,40);
 try{localStorage.setItem('bfs_fav',JSON.stringify(o))}catch(e){}if(window.__accDirty)window.__accDirty('bfs_fav')}
const STAR='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>';
function starBtn(k,key,what){const on=favHas(k,key);return `<button type="button" class="favbtn${on?' on':''}" data-bfav="${E(k+'|'+key)}" aria-pressed="${on}" title="${on?'Unfollow':'Follow'} ${E(what)}">${STAR}<span>${on?'Following':'Follow'}</span></button>`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-bfav]');if(!b)return;const [k,key]=b.dataset.bfav.split('|'),on=!favHas(k,key);favSet(k,key,on);
 document.querySelectorAll(`[data-bfav="${CSS.escape(b.dataset.bfav)}"]`).forEach(x=>{x.classList.toggle('on',on);x.setAttribute('aria-pressed',on);const sp=x.querySelector('span');if(sp)sp.textContent=on?'Following':'Follow'});
 if(document.body.dataset.tab==='hub'&&B.st.view==='news')B.refresh()});   // the Following strip behind the page updates
const addStar=(k,key,what)=>{const h=document.querySelector('#bfsovc .tmh');if(h&&!h.querySelector('.favbtn'))h.insertAdjacentHTML('beforeend',starBtn(k,key,what))};
const T1=B.showTeam;B.showTeam=async(s,id)=>{await T1(s,id);const D=B.st.D[s],m=D&&D.teams&&D.teams[id];if(m)addStar('t',`${s}:${id}`,m.n||m.ab||'this team')};
const P1=B.showPlayer;B.showPlayer=async(s,id)=>{await P1(s,id);const F=B.st.D[s+'_fantasy'],p=F&&F.players.find(x=>String(x.id)===String(id));if(p)addStar('p',`${s}:${id}`,p.n)};
B.fav={get:FV,has:favHas,set:favSet};
// the home page's "Following" strip: each team's last result and next game, each player's BFS points
B.favStrip=async sports=>{const o=FV();const T=o.t.filter(x=>sports.includes(x.split(':')[0])),P=o.p.filter(x=>sports.includes(x.split(':')[0]));if(!T.length&&!P.length)return '';
 const Ds={};await Promise.all([...new Set(T.map(x=>x.split(':')[0]))].map(async s=>Ds[s]=await B.data(s)));
 const Fs={};await Promise.all([...new Set(P.map(x=>x.split(':')[0]))].map(async s=>Fs[s]=await B.data(s+'_fantasy')));
 const day=t=>new Date((t-0)*864e5+Date.UTC(2000,0,1)).toLocaleDateString(undefined,{month:'short',day:'numeric'});
 const cards=T.map(x=>{const [s,id]=x.split(':'),D=Ds[s],m=D&&D.teams&&D.teams[id];if(!m)return '';
  const G=(D.games||[]).filter(g=>(g[2]===id||g[3]===id)&&g[4]!=null&&g[5]!=null).sort((a,b)=>b[1]-a[1])[0];
  let last='';if(G){const home=G[2]===id,ms=home?G[4]:G[5],ts=home?G[5]:G[4],o=D.teams[home?G[3]:G[2]]||{};last=`<a href="#g/${s}/${E(G[0])}" class="${ms>ts?'bxw':ms<ts?'bxl':''}">${ms>ts?'W':ms<ts?'L':'D'} ${ms}-${ts} ${home?'vs':'@'} ${E(o.ab||'')}</a>`}
  const N=(D.next||[]).find(g=>g.h===id||g.a===id);let nx='';if(N){const home=N.h===id,o=D.teams[home?N.a:N.h]||{},pw=N.p!=null?(home?N.p:1-N.p):N.pH!=null?(home?N.pH:N.pA):null;nx=`<a href="#g/${s}/${E(N.id)}">${E(new Date(N.date).toLocaleDateString(undefined,{month:'short',day:'numeric'}))} ${home?'vs':'@'} ${E(o.ab||'')}${pw!=null?` · ${Math.round(pw*100)}%`:''}</a>`}
  return `<div class="fvc"><a class="fvh" href="#team/${s}/${E(id)}">${B.logo(m.logo,m.ab)}<span><b>${E(m.s||m.n)}</b><small>${E(SP[s].s||SP[s].n)} · ${E(m.rec||'')}</small></span></a><div class="fvg">${last?`<small>Last</small>${last}`:''}${nx?`<small>Next</small>${nx}`:''}</div></div>`}).join('');
 const pl=P.map(x=>{const [s,id]=x.split(':'),F=Fs[s],p=F&&F.players.find(y=>String(y.id)===id);return p?`<a class="fvp" href="#pl/${s}/${E(id)}"><b>${E(p.n)}</b><small>${E(p.tm||'')} · ${BFSC.fmt(p.fp,1)} BFS pts</small></a>`:''}).join('');
 return cards||pl?`<section class="fvs"><div class="bsech"><h3>Following</h3><span class="bmut">Star any team or player to add them here</span></div><div class="fvrow">${cards}${pl}</div></section>`:''};
})();
