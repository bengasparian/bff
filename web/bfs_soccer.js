/* BFS soccer pages: Power & Odds (BFS Power, the season projection: title, Champions League places, relegation; MLS:
   Supporters' Shield and playoffs), the league table, team pages and match pages (goals, cards, lineups, team stats,
   BFS's win/draw/loss chances and the betting market's for comparison). Data: data/<league>.json from sports/soccer.py
   and ESPN's public API in the browser. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const sg=BFSC.sgn,pc=p=>p==null?'–':p>0&&p<.005?'<1%':p<1&&p>.995?'>99%':Math.round(p*100)+'%';
const f2=(v,d=2)=>v==null?'–':BFSC.fmt(v,d);
const ord=n=>n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th');
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return m<60?Math.max(1,Math.round(m))+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago'};
const head=(t,sub)=>`<div class="bday"><h2>${t}</h2>${sub?`<span class="bmut">${sub}</span>`:''}</div>`;
const tName=(D,id,long)=>{const t=(D&&D.teams||{})[id]||{};return (long?t.n:t.s)||t.n||t.ab||id};
const tLogo=(D,id)=>{const t=(D&&D.teams||{})[id]||{};return B.logo(t.logo,t.ab)};
const d0=t=>new Date(t*864e5+Date.UTC(2000,0,1)).toLocaleDateString(undefined,{month:'short',day:'numeric'});
const face=(src,n)=>`<span class="bface"><img src="${E(src)}" alt="" loading="lazy" onerror="this.remove()"><i>${E((n||'?').split(' ').map(x=>x[0]).slice(0,2).join(''))}</i></span>`;
const form=s=>`<span class="sform">${[...String(s||'')].map(c=>`<i class="f${c}" title="${c==='W'?'Win':c==='D'?'Draw':'Loss'}">${c}</i>`).join('')}</span>`;
const isEU=D=>!(D.model&&D.model.mls);

// ---------------------------------------------------------------- the formula and how it tested
function socFormula(sport,D){
 const M=D.model||{},w=M.w||{},rp=M.rp||{},el=M.elo||{},T=M.test||{},X=T.methods||{},fin=X['BFS Power (rating + Elo)'],elo=X.Elo,base=X['Base rates'],rat=X['BFS rating'];
 const row=(k,m,me)=>m?`<tr class="${me?'bxme':''}"><td>${E(k)}</td><td>${(m.picked*100).toFixed(1)}%</td><td>${m.rps.toFixed(4)}</td><td>${m.logloss.toFixed(4)}</td><td class="hm">${(m.draws_pred*100).toFixed(1)}% / ${(m.draws_real*100).toFixed(1)}%</td></tr>`:'';
 const a=D.acc&&D.acc.all;
 return `<details class="panel bexp"><summary><b>How BFS ${E(SP[sport].s||SP[sport].n)} Power and the odds work, and how accurate they are</b></summary>
 <p><b>BFS Power</b> is how many goals better than an average ${E(SP[sport].n)} team a team is on a neutral field. It combines:</p>
 <ol><li><b>The BFS rating</b>: a regression of every match's goal margin on the two teams plus a home edge. Every goal counts (no blowout cap helped in testing); a match ${Math.round(rp.half||600)} days old counts half as much as today's, and last season counts ${Math.round((rp.carry||0)*100)}% as much as this one, because in soccer a team's level moves slowly.</li>
 <li><b>An Elo rating</b> (K = ${E(el.K)}): every result moves both teams by how surprising it was; a draw counts as half a win, bigger wins move it more, promoted teams start below average, and each season starts ${Math.round((el.revert||0)*100)}% of the way back to average.</li></ol>
 <p><b>Win, draw and loss chances</b> come from an ordered logistic model: z = ${f2(w.a,4)} × (rating gap + home edge) + ${f2(w.b,4)} × (Elo gap + Elo home edge) ÷ 25. The home team wins with chance 1 / (1 + e<sup>${f2(M.c,4)} − z</sup>), the away team with 1 / (1 + e<sup>${f2(M.c,4)} + z</sup>), and the rest is the draw. Power = (${f2(w.a,4)} × rating + ${f2(w.b,4)} × Elo ÷ 25) ÷ ${f2(M.s,4)}, so a team ${f2(M.hfa,2)} goals better at home is the home edge.</p>
 <p><b>The season projection</b> plays the rest of the season 10,000 times with those chances. Teams level on points are split by goal difference (today's plus what Power expects from the remaining games), an approximation of each league's tie-breakers.</p>
 ${fin?`<p>Tested on ${(fin.games||0).toLocaleString()} Premier League, La Liga, Bundesliga, Serie A and Ligue 1 matches from ${T.test[0]-1}-${String(T.test[0]).slice(2)} to ${T.test[1]-1}-${String(T.test[1]).slice(2)}, every match predicted from earlier matches only, with settings chosen on ${T.train[0]-1}–${T.train[1]} only. RPS (ranked probability score) is the usual soccer measure: lower is better, and it rewards putting chance near the real result (a draw is closer to a home win than an away win is).</p>
 <div class="btw"><table class="bxt"><thead><tr><th>Method</th><th>Most likely result happened</th><th>RPS</th><th>Log loss</th><th class="hm">Draws predicted / real</th></tr></thead><tbody>${row('Same chances for every match (home, draw, away rates)',base)}${row('Elo alone',elo)}${row('BFS rating alone',rat)}${row('BFS Power (used)',fin,1)}</tbody></table></div>`:''}
 ${M.mls?`<p class="bmut"><b>MLS:</b> openfootball has no MLS history, so the MLS model uses the settings tested on the European leagues and ESPN's results since ${E(2023)}. Its own record this season is below.</p>`:''}
 ${a&&a.n?`<p>This season: the most likely result happened in <b>${a.right} of ${a.n}</b> matches (${a.pct}%), RPS ${a.rps}, log loss ${a.ll}. ${D.acc.d30&&D.acc.d30.n?`Last 30 days: ${D.acc.d30.right} of ${D.acc.d30.n}.`:''}</p>`:''}
 ${srcLine(D)}</details>`}
function srcLine(D){const s=D.src||{};const p=[];
 if(s.openfootball_matches)p.push(`${(s.openfootball_matches||0).toLocaleString()} past matches from openfootball`);
 if(s.espn_matches)p.push(`${(s.espn_matches||0).toLocaleString()} from ESPN`);
 let ck='';if(s.scores_checked)ck=` Scores in both sources: <b>${s.scores_agree} of ${s.scores_checked} agree</b>${s.scores_checked>s.scores_agree?' (ESPN\'s is used where they differ)':''}.`;
 if(s.table_checked)ck+=` Points checked against ESPN's table: ${s.table_agree} of ${s.table_checked} teams match${s.table_checked>s.table_agree?' (a difference is usually a points deduction, which the table includes)':''}.`;
 return `<p class="bmut">Data: ${p.join(', ')||'ESPN'}.${ck}</p>`}

// ---------------------------------------------------------------- Power & Odds
async function power(sport){
 const D=await B.data(sport);if(!D)return `<div class="panel">BFS ${E(SP[sport].n)} ratings are not available right now.</div>`;
 const eu=isEU(D),R=D.rules||{},n=D.order.length;
 const cols=eu?[['p1','Title'],['ptop',`Top ${R.top}`],['prel','Relegated']]:[['p1',"Shield"],['ppo','Playoffs']];
 const rows=D.order.map(t=>{const m=D.teams[t],ch=m.rk7?m.rk7-m.rk:0;
  return `<tr><td class="bxr">${m.rk}<i class="bch ${ch>0?'bxup':ch<0?'bxdn':''}">${ch>0?'▲'+ch:ch<0?'▼'+(-ch):''}</i></td><td class="btm"><a href="#team/${sport}/${E(t)}">${tLogo(D,t)}<span><b class="hm2">${E(m.n)}</b><b class="sm2">${E(m.s||m.n)}</b>${m.conf&&!eu?`<small>${E(m.conf)}</small>`:''}</span></a></td>
  <td class="bpw">${sg(m.P,2)}</td><td>${m.pts}</td><td class="hm">${E(m.rec)}</td><td class="hm">${sg(m.gd,0)}</td><td>${m.xpts!=null?Math.round(m.xpts):'–'}</td>${cols.map(([k])=>`<td class="${k==='prel'?'bzr':''}">${m[k]!=null?pc(m[k]):'–'}</td>`).join('')}<td class="hm">${form(m.form)}</td></tr>`}).join('');
 return `${D.state==='off'?`<div class="bxnote">The ${E(SP[sport].n)} season is over: these are the final ${E(D.slabel)} numbers.</div>`:''}${head(`BFS ${E(SP[sport].s||SP[sport].n)} Power &amp; Odds <small class="bmut">${E(D.slabel)}</small>`,`Updated ${E(ago(D.at))}`)}
 ${socFormula(sport,D)}
 <div class="btw"><table class="bxt bpow bsoc"><thead><tr><th title="Rank by Power, and the change from a week ago">Rk</th><th>Team</th><th title="Goals better than an average team on a neutral field">Power</th><th>Pts</th><th class="hm">W-D-L</th><th class="hm">GD</th><th title="Projected final points">Proj</th>${cols.map(([k,l])=>`<th title="Chance from 10,000 simulations of the rest of the season">${E(l)}</th>`).join('')}<th class="hm">Form</th></tr></thead><tbody>${rows}</tbody></table></div>
 <p class="bmut bfoot">Power: goals better than an average ${E(SP[sport].n)} team on a neutral field. Proj: average final points in 10,000 simulations of the remaining ${(D.rest||[]).length} matches.${eu?` Top ${R.top}: the Champions League places (UEFA can add one more for the strongest leagues). Relegated: the bottom ${R.rel}${R.po?` (the ${ord(n-R.rel)}-placed team goes to a play-off)`:''}.`:' Playoffs: top 9 in each conference.'}</p>`}

// ---------------------------------------------------------------- League table (ESPN, live in the browser)
async function standings(sport){
 const [r,D]=await Promise.all([fetch(`https://site.api.espn.com/apis/v2/sports/${SP[sport].e}/standings`).then(x=>x.json()).catch(()=>null),SP[sport].team?B.data(sport):null]);
 if(!r)return `<div class="panel">ESPN's table did not load. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`;
 const groups=[];(function walk(n){if(n.standings&&n.standings.entries&&n.standings.entries.length)groups.push({n:n.name,e:n.standings.entries});(n.children||[]).forEach(walk)})(r);
 const v=(en,k)=>{const s=(en.stats||[]).find(x=>x.name===k||x.type===k);return s?(s.displayValue!=null&&s.displayValue!==''?s.displayValue:s.value):''};
 const R=(D&&D.rules)||{};
 const zone=(pos,len)=>{if(!D||!isEU(D)||groups.length>1)return '';if(pos<=R.top)return 'zt';if(pos>len-R.rel)return 'zr';if(R.po&&pos===len-R.rel)return 'zp';return ''};
 return `${head(`${E(SP[sport].n)} table`,'From ESPN'+(D?' · BFS Power rank and projected points for comparison':''))}<div class="${groups.length>1?'bgrid2':''}">${groups.map(gp=>`<div class="panel bstd"><h3>${E(gp.n)}</h3><div class="btw"><table class="bxt bsoct"><thead><tr><th>#</th><th>Team</th><th>GP</th><th class="hm">W</th><th class="hm">D</th><th class="hm">L</th><th class="hm">GF</th><th class="hm">GA</th><th>GD</th><th>Pts</th>${D?'<th title="BFS Power rank">BFS</th><th class="hm" title="Projected final points">Proj</th>':''}</tr></thead><tbody>${gp.e.slice().sort((a,b)=>(+v(a,'rank')||99)-(+v(b,'rank')||99)).map((en,i,arr)=>{const t=en.team||{},id=String(t.id),m=D&&D.teams[id],pos=+v(en,'rank')||i+1;
  return `<tr class="${zone(pos,arr.length)}"><td>${pos}</td><td class="btm"><a href="${m?`#team/${sport}/${E(id)}`:`#s/${sport}/scores`}">${B.logo((t.logos||[{}])[0].href||t.logo,t.abbreviation)}<span>${E(t.shortDisplayName||t.displayName)}</span></a></td><td>${E(v(en,'gamesPlayed'))}</td><td class="hm">${E(v(en,'wins'))}</td><td class="hm">${E(v(en,'ties'))}</td><td class="hm">${E(v(en,'losses'))}</td><td class="hm">${E(v(en,'pointsFor'))}</td><td class="hm">${E(v(en,'pointsAgainst'))}</td><td>${E(v(en,'pointDifferential'))}</td><td><b>${E(v(en,'points'))}</b></td>${D?`<td>${m?m.rk:''}</td><td class="hm">${m&&m.xpts!=null?Math.round(m.xpts):''}</td>`:''}</tr>`}).join('')}</tbody></table></div></div>`).join('')}</div>
 ${D&&isEU(D)&&groups.length===1?`<p class="bmut bfoot"><i class="zkey zt"></i> Champions League places <i class="zkey zr"></i> Relegation${R.po?' <i class="zkey zp"></i> Relegation play-off':''}</p>`:''}`}

// ---------------------------------------------------------------- Team page
async function showTeam(sport,id){
 B.ov('<div class="bload">Loading…</div>','team');const [D,S]=await Promise.all([B.data(sport),B.data('stories')]);const m=D&&D.teams[id];if(!m){B.ov('<div class="panel">Team not found.</div>','team');return}
 const eu=isEU(D),R=D.rules||{};
 const G=D.games.filter(g=>g[2]===id||g[3]===id).map(g=>{const home=g[2]===id;return {id:g[0],t:g[1],opp:home?g[3]:g[2],home,ms:home?g[4]:g[5],ts:home?g[5]:g[4],pw:home?g[6]:g[8],pd:g[7],pl:home?g[8]:g[6],post:g[9]}});
 const N=(D.next||[]).filter(g=>g.h===id||g.a===id);
 const hit=g=>{const r=g.ms>g.ts?0:g.ms===g.ts?1:2,ps=[g.pw,g.pd,g.pl];return ps[r]===Math.max(...ps)};
 const right=G.filter(g=>g.pw!=null&&hit(g)).length;
 const chart=BFSC.draw({type:'line',title:`BFS Power through the ${D.slabel} season`,y:'goals vs average',series:[{name:m.s||m.ab,color:m.c,pts:m.hist}]});
 const sts=(S&&S.stories||[]).filter(s=>s.sport===sport&&(s.team===id||(s.teams||[]).includes(id))).slice(0,4);
 const chances=eu?[['Win the league',m.p1],[`Top ${R.top}`,m.ptop],['Relegated',m.prel]]:[["Supporters' Shield",m.p1],['Make the playoffs',m.ppo]];
 B.ov(`<div class="tmh" style="--tc:${BFSC.vis(m.c,m.c2)}">${B.logo(m.logo,m.ab,'tlb')}<div><h2>${E(m.n)}</h2><div class="bmut">${E(SP[sport].n)}${m.pos?' · '+ord(m.pos):''} · ${m.pts} pts · ${E(m.rec)}</div></div><div class="tmp"><b>${sg(m.P,2)}</b><small>BFS Power · ${ord(m.rk)}</small></div></div>
 <div class="bstat">${[['Attack',sg(m.off,2)],['Defense',sg(m.def,2)],['Goal difference',sg(m.gd,0)],['Projected points',m.xpts!=null?Math.round(m.xpts):'–'],...chances.map(([k,p])=>[k,pc(p)])].map(x=>`<div><small>${x[0]}</small><b>${x[1]}</b></div>`).join('')}</div>
 <p class="bmut">Attack and defense: goals scored and allowed per match compared with an average ${E(SP[sport].n)} team, adjusted for opponents and home games (+ is better for both). The chances come from 10,000 simulations of the rest of the season. Form: ${form(m.form)}</p>
 ${chart}
 ${N.length?`<h3>Coming up</h3><div class="sglist">${N.map(g=>{const home=g.h===id,o=home?g.a:g.h;return `<a class="tmrow" href="#g/${sport}/${E(g.id)}"><span class="tmd">${d0(g.t)}</span><span class="btm2">${home?'vs':'at'} ${tLogo(D,o)} ${E(tName(D,o))}</span><span class="tmo">${B.odds3Bar({h:D.teams[g.h]||{},a:D.teams[g.a]||{}},{h:g.pH,d:g.pD,a:g.pA})}<small>Win ${pc(home?g.pH:g.pA)} · Draw ${pc(g.pD)} · Loss ${pc(home?g.pA:g.pH)}</small></span></a>`}).join('')}</div>`:''}
 <h3>Results <small class="bmut">BFS's most likely result happened in ${right} of ${G.length}</small></h3>
 <div class="sglist">${G.slice().reverse().map(g=>{const r=g.ms>g.ts?'W':g.ms<g.ts?'L':'D';return `<a class="tmrow" href="#g/${sport}/${E(g.id)}"><span class="tmd">${d0(g.t)}</span><span class="btm2">${g.home?'vs':'at'} ${tLogo(D,g.opp)} ${E(tName(D,g.opp))}</span><b class="tmr r${r}">${r} ${g.ms}-${g.ts}</b><span class="tmo"><small>BFS before: W ${pc(g.pw)} · D ${pc(g.pd)} · L ${pc(g.pl)}${g.pw!=null?(hit(g)?' ✓':' ✗'):''}</small></span></a>`}).join('')||'<p class="bmut">No matches yet this season.</p>'}</div>
 ${sts.length?`<h3>Stories</h3><div class="nlist">${sts.map(s=>BFS.storyRow(s)).join('')}</div>`:''}`,'team')}

// ---------------------------------------------------------------- Match page (ESPN summary)
const ML=x=>{x=+x;if(!x)return null;return x>0?100/(x+100):-x/(-x+100)};
async function showGame(sport,id){
 B.ov('<div class="bload">Loading the match…</div>','game');
 let d;try{const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/summary?event=${encodeURIComponent(id)}`);d=await r.json()}catch(e){B.ov(`<div class="panel">ESPN's match page did not load. <button class="ghost" onclick="BFS.showGame('${sport}','${E(id)}')">Try again</button></div>`,'game');return}
 const D=SP[sport].team?await B.data(sport):null;const h=d.header||{},c=(h.competitions||[])[0]||{},ty=(c.status||{}).type||{};
 const cs=(c.competitors||[]).slice().sort((x,y)=>x.homeAway==='home'?-1:1);
 const g={id,h:null,a:null,neutral:c.neutralSite,date:c.date};
 cs.forEach(x=>{const t=x.team||{};g[x.homeAway==='home'?'h':'a']={id:String(t.id),ab:t.abbreviation,n:t.displayName,logo:(t.logos||[{}])[0].href||t.logo,c:t.color,c2:t.alternateColor,score:x.score,shoot:x.shootoutScore,form:x.form}});
 const tl=t=>t&&D&&D.teams[t.id]?`#team/${sport}/${E(t.id)}`:'';
 let html=`<div class="gmh">${['h','a'].map(k=>{const t=g[k];if(!t)return '';const L=tl(t);return `<${L?`a href="${L}"`:'div'} class="gmt">${B.logo(t.logo,t.ab,'tlb')}<b>${E(t.n)}</b><small class="bmut">${t.form?'Form '+E(t.form):''}</small><span class="gms">${E(t.score??'')}${t.shoot!=null?` <small>(${E(t.shoot)})</small>`:''}</span></${L?'a':'div'}>`}).join('<div class="gmv">'+E(ty.shortDetail||'')+'</div>')}</div>`;
 const o=g.h&&g.a?B.bfsOdds3(sport,g,D):null;
 // the betting market's chances (vig removed) when ESPN lists odds
 const od=(d.odds||d.pickcenter||[]).find(x=>x&&x.homeTeamOdds&&x.awayTeamOdds&&x.drawOdds);let mk=null;
 if(od){const ph=ML(od.homeTeamOdds.moneyLine),pa=ML(od.awayTeamOdds.moneyLine),pd=ML(od.drawOdds.moneyLine!=null?od.drawOdds.moneyLine:od.drawOdds.moneyline);if(ph&&pa&&pd){const k=ph+pa+pd;mk={h:ph/k,d:pd/k,a:pa/k,src:(od.provider||{}).name||'the market'}}}
 if(o)html+=`<div class="panel g3"><h3>${ty.state==='pre'?'Chances':'Chances before the match'}</h3>${[['BFS',o],mk?[`Market (${mk.src}, margin removed)`,mk]:null].filter(Boolean).map(([k,x])=>`<div class="g3r"><small>${E(k)}</small>${B.odds3Bar(g,x)}<div class="g3l"><span>${E(g.h.ab)} ${pc(x.h)}</span><span>Draw ${pc(x.d)}</span><span>${E(g.a.ab)} ${pc(x.a)}</span></div></div>`).join('')}</div>`;
 // goals, cards and substitutions
 const K=(d.keyEvents||[]).filter(k=>k&&k.type);
 if(K.length){html+=`<h3>Match events</h3><ol class="kev">${K.filter(k=>/goal|card|penalty|own goal|substitution|var/i.test(k.type.text||k.type.type||'')).map(k=>{const tx=k.type.text||'',home=k.team&&g.h&&String(k.team.id)===g.h.id,ic=/own goal/i.test(tx)?'⚽︎':/goal|penalty - scored/i.test(tx)?'⚽︎':/red/i.test(tx)?'🟥':/yellow/i.test(tx)?'🟨':/substitution/i.test(tx)?'⇄':'•';
  const who=(k.participants||[]).map(p=>p.athlete&&p.athlete.displayName).filter(Boolean);return `<li class="${home?'kh':'ka'}${k.scoringPlay?' kg':''}"><b>${E((k.clock||{}).displayValue||'')}</b><span>${ic}</span><span>${E(who.join(/substitution/i.test(tx)?' for ':', ')||k.shortText||tx)}${k.team?` <small class="bmut">${E(k.team.abbreviation||k.team.displayName||'')}</small>`:''}</span></li>`}).join('')}</ol>`}
 // team stats
 const T=(d.boxscore||{}).teams||[];
 if(T.length===2&&(T[0].statistics||[]).length){const want=['possessionPct','totalShots','shotsOnTarget','wonCorners','foulsCommitted','yellowCards','redCards','offsides','saves','accuratePasses','passPct','totalTackles','interceptions'];
  const st0=T.find(x=>x.homeAway==='home')||T[0],st1=T.find(x=>x.homeAway==='away')||T[1],get=(x,k)=>((x.statistics||[]).find(s=>s.name===k)||{});
  const rows=want.map(k=>{const a=get(st0,k),b=get(st1,k);if(a.displayValue==null&&b.displayValue==null)return '';const va=parseFloat(a.displayValue)||0,vb=parseFloat(b.displayValue)||0,pct=/Pct/.test(k);
   const fmt=(x,v)=>pct&&v<=1&&k!=='possessionPct'?Math.round(v*100)+'%':k==='possessionPct'?Math.round(v)+'%':E(x.displayValue);
   return `<div class="tsr"><span>${fmt(a,va)}</span><small>${E(a.label||b.label||k)}</small><span>${fmt(b,vb)}</span><div class="tsb"><i style="width:${va+vb?va/(va+vb)*100:50}%;background:${BFSC.vis(g.h.c,g.h.c2)}"></i><i style="width:${va+vb?vb/(va+vb)*100:50}%;background:${BFSC.vis(g.a.c,g.a.c2)}"></i></div></div>`}).join('');
  if(rows)html+=`<h3>Team stats</h3><div class="tstats"><div class="tsh"><b>${E(g.h.ab)}</b><b>${E(g.a.ab)}</b></div>${rows}</div>`}
 // lineups
 const RO=d.rosters||[];
 if(RO.length){html+=`<h3>Lineups</h3><div class="bgrid2">${RO.map(r=>{const t=r.team||{},L=(r.roster||[]);const pl=L.filter(x=>x.starter),sub=L.filter(x=>!x.starter&&x.subbedIn);
  const stv=(x,k)=>((x.stats||[]).find(s=>s.name===k)||{}).value;
  const li=x=>{const a=x.athlete||{},gl=stv(x,'totalGoals'),as=stv(x,'goalAssists'),yc=stv(x,'yellowCards'),rc=stv(x,'redCards');return `<li><i class="jn">${E(x.jersey||'')}</i>${a.id?`<a href="#p/${E(sport)}/${E(a.id)}">${E(a.displayName||'')}</a>`:E(a.displayName||'')}<small class="bmut"> ${E((x.position||{}).abbreviation||'')}</small>${gl?` <span title="goals">${'⚽︎'.repeat(Math.min(gl,4))}</span>`:''}${as?` <small title="assists">A${as>1?as:''}</small>`:''}${yc?' 🟨':''}${rc?' 🟥':''}${x.subbedOut?' <small class="bmut">off</small>':''}</li>`};
  return `<div class="panel"><h3>${B.logo(t.logo||(t.logos||[{}])[0].href,t.abbreviation)} ${E(t.displayName||'')}${r.formation?` <small class="bmut">${E(r.formation)}</small>`:''}</h3><ol class="lu">${pl.map(li).join('')}</ol>${sub.length?`<h4 class="bmut">Came on</h4><ol class="lu">${sub.map(li).join('')}</ol>`:''}</div>`}).join('')}</div>`}
 if(!K.length&&!RO.length&&ty.state==='pre')html+='<p class="bmut">Lineups and match events appear here around kickoff.</p>';
 const gi=d.gameInfo||{};if(gi.venue)html+=`<p class="bmut">${E(gi.venue.fullName||'')}${gi.attendance?` · attendance ${(+gi.attendance).toLocaleString()}`:''}</p>`;
 html+='<p class="bmut bfoot">Live data: ESPN. BFS chances: BFS Power (see Power &amp; Odds).</p>';B.ov(html,'game')}

// ---------------------------------------------------------------- hook into the shared pages
const P0=B.render.power,S0=B.render.standings,T0=B.showTeam,G0=B.showGame;
B.render.power=(s,r)=>B.isSoc(s)?power(s):P0(s,r);
B.render.standings=(s,r)=>B.isSoc(s)?standings(s):S0(s,r);
B.showTeam=(s,id)=>B.isSoc(s)?showTeam(s,id):T0(s,id);
B.showGame=(s,id)=>B.isSoc(s)?showGame(s,id):G0(s,id);
})();
