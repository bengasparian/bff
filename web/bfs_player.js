/* BFS player cards. Every player has two, and each links to the other:
   - the profile card, #p/<sport>/<id>: who the player is, this season, the splits and career, the game log, honors, news, and where
     the player stands in BFS's award races and ESPN's league ranks. Opened from scores, box scores, leaders, team pages, stories and search.
   - the fantasy card: #pl/<sport>/<id> for the NBA, NHL and MLB (built here), #players/<id> for the NFL (the NFL tools). Opened
     from the fantasy sections: value, projection and how it is built, the week ahead, form, fantasy game log and matchups.
   Profile data comes live from ESPN's public athlete pages (the same source as the box scores); fantasy numbers are BFS's. */
(()=>{const B=BFS,SP=B.SP,E=BFSC.esc,fmt=BFSC.fmt;
const API=(sp,id,x='')=>`https://site.web.api.espn.com/apis/common/v3/sports/${SP[sp].e}/athletes/${encodeURIComponent(id)}${x}`;
const MEMO={};
async function J(u){if(MEMO[u])return MEMO[u];const p=(async()=>{try{const c=new AbortController(),t=setTimeout(()=>c.abort(),9000);const r=await fetch(u,{signal:c.signal});clearTimeout(t);return r.ok?await r.json():null}catch(e){return null}})();MEMO[u]=p;const v=await p;if(!v)delete MEMO[u];return v}
const FANT=['nba','nhl','mlb'];
const NFLAB={WSH:'WAS',LAR:'LA'};
const teamKey=(sp,t)=>!t?null:sp==='nfl'?(NFLAB[t.abbreviation]||t.abbreviation):String(t.id);
// the NFL tools key players by their NFL id; ESPN ids map to them through each player's eid
function nflByEid(eid){if(typeof PI==='undefined')return null;for(const k in PI){const p=PI[k];if(p&&String(p.eid)===String(eid))return k}return null}
async function fantasyHref(sp,id){if(sp==='nfl'){const g=nflByEid(id);return g?`#players/${g}`:null}
 if(!FANT.includes(sp))return null;const F=await B.data(sp+'_fantasy');return F&&F.players.some(p=>String(p.id)===String(id))?`#pl/${sp}/${id}`:null}
B.profileHref=(sp,id)=>`#p/${sp}/${id}`;
const star=(k,key,what)=>B.starBtn?B.starBtn(k,key,what):'';
const ago=iso=>{const m=(Date.now()-new Date(iso))/6e4;return !isFinite(m)?'':m<60?`${Math.max(1,Math.round(m))} min ago`:m<1440?`${Math.round(m/60)} hr ago`:`${Math.round(m/1440)} d ago`};
const learn=(t,ps)=>`<aside class="blearn"><b>${E(t)}</b>${ps.map(p=>`<p>${p}</p>`).join('')}</aside>`;

// ---------------------------------------------------------------- the game log (both cards)
const GLC=(sp,lab)=>sp==='nba'||sp==='wnba'||sp==='ncaam'?['MIN','PTS','REB','AST','STL','BLK','TO','FG','3PT']:sp==='nhl'?(lab.includes('SA')||lab.includes('GA')?['GA','SA','SV','SV%','TOI']:['G','A','PTS','+/-','S','PIM','PPG','TOI/G'])
 :sp==='mlb'?(lab.includes('IP')?['IP','H','R','ER','BB','K','HR','ERA']:['AB','R','H','HR','RBI','BB','SO','SB','AVG']):null;
// ESPN's default NBA points scoring, from a game-log line: PTS + 3PM + 2·FGM − FGA + FTM − FTA + REB + 2·AST + 4·STL + 4·BLK − 2·TO
function nbaFP(lab,st){const v=k=>{const i=lab.indexOf(k);return i<0?null:st[i]};const mk=s=>{const m=String(s||'').match(/^(\d+)-(\d+)$/);return m?[+m[1],+m[2]]:null};
 const fg=mk(v('FG')),tp=mk(v('3PT')),ft=mk(v('FT'));const n=k=>{const x=parseFloat(v(k));return isFinite(x)?x:null};
 if(!fg||!tp||!ft||[n('PTS'),n('REB'),n('AST'),n('STL'),n('BLK'),n('TO')].some(x=>x==null))return null;
 return n('PTS')+tp[0]+2*fg[0]-fg[1]+ft[0]-ft[1]+n('REB')+2*n('AST')+4*n('STL')+4*n('BLK')-2*n('TO')}
async function gameLog(sp,id,fantasy){const j=await J(API(sp,id,'/gamelog'));if(!j)return '';
 const lab=j.labels||[],EV=j.events||{},stp=(j.seasonTypes||[]).find(x=>/regular/i.test(x.displayName||''))||(j.seasonTypes||[])[0];if(!stp||!lab.length)return '';
 const rows=[];(stp.categories||[]).forEach(c=>(c.events||[]).forEach(e=>{if(e&&e.eventId&&Array.isArray(e.stats))rows.push(e)}));if(!rows.length)return '';
 const want=GLC(sp,lab),cols=(want?want.map(k=>lab.indexOf(k)).filter(i=>i>=0):lab.map((_,i)=>i)).slice(0,10);const last=rows.slice(0,10);
 const fp=fantasy&&sp==='nba'?last.map(e=>nbaFP(lab,e.stats)):null;
 const chart=fp&&fp.every(x=>x!=null)?BFSC.draw({type:'bars',title:'Fantasy points, game by game',y:'fantasy points',bars:last.slice().reverse().map((e,i)=>{const g=EV[e.eventId]||{};return {x:g.gameDate?new Date(g.gameDate).toLocaleDateString(undefined,{month:'short',day:'numeric'}):'',v:fp[last.length-1-i],hi:false,tip:`${g.atVs||''} ${(g.opponent||{}).abbreviation||''} ${g.gameResult||''} ${g.score||''}`}})}):'';
 return `<section class="panel plx"><h3>Last ${last.length} games <small class="bmut">${E(stp.displayName||'')}</small></h3>${chart}<div class="btw"><table class="bxt"><thead><tr><th>Date</th><th>Opp</th><th>Result</th>${fp?'<th title="ESPN default points scoring">FPTS</th>':''}${cols.map(i=>`<th>${E(lab[i])}</th>`).join('')}</tr></thead><tbody>${last.map((e,r)=>{const g=EV[e.eventId]||{},o=g.opponent||{};
  return `<tr><td>${g.gameDate?E(new Date(g.gameDate).toLocaleDateString(undefined,{month:'numeric',day:'numeric'})):''}</td><td>${E((g.atVs||'')+' '+(o.abbreviation||''))}</td><td class="${g.gameResult==='W'?'bxw':g.gameResult==='L'?'bxl':''}">${E((g.gameResult||'')+' '+(g.score||''))}</td>${fp?`<td><b>${fp[r]==null?'–':fmt(fp[r],1)}</b></td>`:''}${cols.map(i=>`<td>${E(e.stats[i]??'')}</td>`).join('')}</tr>`}).join('')}</tbody></table></div>
  ${fp?'<p class="bmut">FPTS: fantasy points in ESPN\'s default scoring (points 1, three-pointers 1, field goals made 2 and missed −1, free throws made 1 and missed −1, rebounds 1, assists 2, steals 4, blocks 4, turnovers −2).</p>':''}</section>`}

// ---------------------------------------------------------------- the profile card
B.showProfile=async(sp,id)=>{if(!SP[sp]||!SP[sp].e){B.ov('<div class="panel">No profile for this player.</div>','team');return}
 B.ov('<div class="bload">Loading the player…</div>','team');
 const [a0,ov,D,L,fh]=await Promise.all([J(API(sp,id)),J(API(sp,id,'/overview')),SP[sp].team?B.data(sp):null,B.data('leaders'),fantasyHref(sp,id)]);
 const a=a0&&a0.athlete;if(!a){B.ov(`<div class="panel">ESPN did not return this player's page right now. <button class="ghost" type="button" onclick="BFS.showProfile('${E(sp)}','${E(id)}')">Try again</button></div>`,'team');return}
 const t=a.team||{},tk=teamKey(sp,t),T=D&&D.teams&&tk&&D.teams[tk],col=T&&T.c?'#'+T.c:t.color?'#'+t.color:'';
 const inj=(a.injuries||[])[0],st=a.status&&a.status.type!=='active'?a.status.name:'';
 const bio=[a.age?`Age ${a.age}`:'',a.displayHeight,a.displayWeight,a.displayBirthPlace?`Born ${a.displayBirthPlace}`:'',a.citizenship&&!a.displayBirthPlace?a.citizenship:'',a.college&&a.college.name?`College: ${a.college.name}`:'',a.displayDraft?`Draft: ${a.displayDraft}`:'',a.displayExperience,a.hand&&a.hand.displayValue&&sp==='nhl'?`Shoots ${a.hand.displayValue.toLowerCase()}`:''].filter(Boolean);
 // where BFS and ESPN rank the player
 const chips=[];const X=L&&L.sports&&L.sports[sp];const gs=sp==='nfl'?nflByEid(id):null;
 (X&&X.awards||[]).forEach(w=>(w.rows||[]).forEach((r,i)=>{if(String(r.id)===String(id)||(gs&&String(r.id)===gs))chips.push(`<a class="pfchip aw" href="#s/${sp}/leaders">No. ${i+1} in the ${E(w.n.replace(/ ladder$/,''))}${/ladder/.test(w.n)?' ladder':''}</a>`)}));
 (X&&X.cats||[]).forEach(c=>(c.rows||[]).forEach((r,i)=>{if(String(r.id)===String(id)&&chips.length<8&&!/^rating$/i.test(c.n||''))chips.push(`<a class="pfchip" href="#s/${sp}/leaders">${i+1}${['st','nd','rd'][i]||'th'} in ${E(SP[sp].s||SP[sp].n)} ${E(c.n)}</a>`)}));
 const ss=(a.statsSummary&&a.statsSummary.statistics)||[];
 const tiles=ss.map(s=>`<div><small>${E(s.displayName||s.name)}</small><b>${E(s.displayValue)}</b>${s.rankDisplayValue?`<small>${E(s.rankDisplayValue)} in the ${E(SP[sp].s||SP[sp].n)}</small>`:''}</div>`).join('');
 const S=ov&&ov.statistics,lab=(S&&S.labels)||[],dn=(S&&S.displayNames)||[];
 const splits=S&&(S.splits||[]).length?`<section class="panel plx"><h3>Season, recent and career</h3><div class="btw"><table class="bxt"><thead><tr><th></th>${lab.map((l,i)=>`<th title="${E(dn[i]||'')}">${E(l)}</th>`).join('')}</tr></thead><tbody>${S.splits.map(r=>`<tr><td><b>${E(r.displayName)}</b></td>${(r.stats||[]).map(v=>`<td>${E(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  ${dn.length?`<details class="bexp"><summary>What the abbreviations mean</summary><p>${lab.map((l,i)=>dn[i]?`<b>${E(l)}</b>: ${E(dn[i])}`:'').filter(Boolean).join(' · ')}</p>${S.splits.some(r=>/projected/i.test(r.displayName))?'<p><b>Projected</b> is ESPN\'s full-season pace: what the player finishes with if the rest of the season goes like this one so far.</p>':''}</details>`:''}</section>`:'';
 const aw=(ov&&ov.awards||[]).filter(x=>x.name);const honors=aw.length?`<section class="panel plx"><h3>Honors</h3><div class="pfhon">${aw.slice(0,12).map(x=>`<span>${E(x.name)}<small>${E(x.displayCount||'')}${(x.seasons||[]).length?' · '+E(x.seasons.slice(0,4).join(', ')):''}</small></span>`).join('')}</div><p class="bmut">Seasons are named by the year they end (2026 = the 2025-26 season in leagues that span two years).</p></section>`:'';
 const rw=ov&&ov.rotowire&&ov.rotowire.headline?`<p class="pfnote"><b>Latest:</b> ${E(ov.rotowire.headline)} <small class="bmut">RotoWire via ESPN${ov.rotowire.published?` · ${E(ago(ov.rotowire.published))}`:''}</small></p>`:'';
 const news=(ov&&ov.news||[]).filter(n=>n.headline&&n.links&&n.links.web&&n.links.web.href).slice(0,4);
 const nh=rw||news.length?`<section class="panel plx"><h3>News</h3>${rw}${news.length?`<ul class="pfnews">${news.map(n=>`<li><a href="${E(n.links.web.href)}" target="_blank" rel="noopener">${E(n.headline)}</a> <small class="bmut">ESPN · ${E(ago(n.published))}</small></li>`).join('')}</ul>`:''}</section>`:'';
 const hs=(a.headshot&&a.headshot.href)||`https://a.espncdn.com/i/headshots/${SP[sp].hs||'nba'}/players/full/${encodeURIComponent(id)}.png`;
 const what=`${a.displayName}`;
 B.ov(`<div class="pfh" style="${col?`--tc:${E(col)}`:''}"><span class="bface pfface"><img src="${E(hs)}" alt="" onerror="this.remove()"><i>${E((a.displayName||'?').split(' ').map(x=>x[0]).slice(0,2).join(''))}</i></span>
  <div class="pfhm"><div class="bsp">${E(SP[sp].n)} · Player profile</div><h2>${E(a.displayName)}</h2><div class="bmut">${tk&&T?`<a href="#team/${sp}/${E(tk)}">${E(t.displayName||T.n)}</a>`:E(t.displayName||'')}${a.position?` · ${E(a.position.displayName||a.position.abbreviation)}`:''}${a.displayJersey?` · ${E(a.displayJersey)}`:''}${st?` · <b class="bxl">${E(st)}</b>`:''}${inj&&inj.status?` · <b class="bxl">${E(inj.status)}</b>`:''}</div>
  <div class="pfacts">${star('p',`${sp}:${id}`,what)}${fh?`<a class="btn" href="${fh}">Fantasy card →</a>`:''}</div></div></div>
  ${bio.length?`<p class="pfbio">${bio.map(E).join(' · ')}</p>`:''}${chips.length?`<div class="pfchips">${chips.join('')}</div>`:''}
  ${tiles?`<section class="panel plx"><h3>This season</h3><div class="bstat pfst">${tiles}</div>${ss.some(s=>s.rankDisplayValue)?`<p class="bmut">The small rank under each number is where the player stands in the whole league, from ESPN.</p>`:''}</section>`:''}
  ${T?`<section class="panel plx pfteam"><a href="#team/${sp}/${E(tk)}">${B.logo(T.logo,T.ab)}<span><b>${E(T.n)}</b><small>${E(T.rec||'')} · BFS Power ${BFSC.sgn(T.P)} (No. ${T.rk})</small></span></a><p class="bmut">BFS Power: how many ${E(D.unit||'points')} better or worse than an average team the ${E(T.s||T.n)} are on a neutral field.</p></section>`:''}
  ${splits}<div id="pfglog"></div>${honors}${nh}
  <p class="bmut">Profile, stats, game log and news: ESPN. Team ratings and award races: BFS.</p>`,'team');
 const gl=await gameLog(sp,id,false);const el=document.getElementById('pfglog');if(el&&gl)el.innerHTML=gl};

// ---------------------------------------------------------------- the fantasy card (NBA, NHL, MLB)
const T0=Date.UTC(2000,0,1)/864e5,nowT=()=>Date.now()/864e5-T0;
B.showPlayer=async(sport,id)=>{const [F,D]=await Promise.all([B.data(sport+'_fantasy'),B.data(sport)]);const p=F&&F.players.find(x=>String(x.id)===String(id));
 if(!p){B.ov(`<div class="panel">This player is not in BFS's ${E(SP[sport]?SP[sport].n:'')} fantasy pool. <a href="#p/${E(sport)}/${E(id)}">Open his profile →</a></div>`,'team');return}
 const T=(D&&D.teams)||{},tid=String(p.tid||''),tm=T[tid]||{},inS=F.mode==='in',M=F.model||{};
 // the week ahead: games in the next 7 days and the defenses faced (the same rule as Start / Sit)
 const t0=nowT(),R=((D&&D.rest)||[]).filter(([t,h,a,post])=>!post&&t>=t0-.2&&(h===tid||a===tid)).sort((x,y)=>x[0]-y[0]);
 const wk=R.filter(r=>r[0]<=t0+7).length,wkp=(p.fp||0)*wk;
 const defs=Object.values(T).map(t=>t.def).filter(v=>v!=null),dm=defs.reduce((a,b)=>a+b,0)/(defs.length||1),dsd=Math.sqrt(defs.reduce((a,b)=>a+(b-dm)**2,0)/(defs.length||1))||1;
 const road=R.slice(0,10).map(([t,h,a])=>{const home=h===tid,o=T[home?a:h]||{},q=o.def==null?0:(o.def-dm)/dsd,tag=q>=.75?'tough':q<=-.75?'soft':'avg';
  return `<a class="${tag}" href="#team/${sport}/${E(home?a:h)}"><small>${E(new Date((t+T0)*864e5).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}))}</small><b>${home?'vs':'@'} ${E(o.ab||'')}</b><em>${tag==='tough'?'Tough D':tag==='soft'?'Soft D':'Average D'}</em></a>`}).join('');
 const tr=p.fp_l15!=null&&p.fp_s!=null?p.fp_l15-p.fp_s:null,big=sport==='nba'?3:.5;
 const tile=(l,v,s,cls='')=>`<div class="${cls}"><small>${E(l)}</small><b>${v}</b>${s?`<small>${s}</small>`:''}</div>`;
 const tiles=[tile('BFS value',p.rk_p?`#${p.rk_p}`:'–',`in points leagues${p.rk_c?` · #${p.rk_c} in categories`:''}`),
  tile(inS?'Projection':'Projected',fmt(p.fp,1),inS?'fantasy points a game, rest of season':'fantasy points a game'),
  inS?tile('This week',wk?fmt(wkp,0):'–',`${wk} game${wk===1?'':'s'} in the next 7 days`):'',
  inS?tile('Season',fmt(p.fp_s,1),`${p.gp||0} games played`):'',
  inS&&p.fp_l15!=null?tile('Last 15 days',fmt(p.fp_l15,1),tr==null?'':tr>=big?'hot: above his season':tr<=-big?'cold: below his season':'in line with his season',tr==null?'':tr>=big?'up':tr<=-big?'down':''):'',
  inS&&p.fp_e!=null?tile('ESPN projection',fmt(p.fp_e,1),'per game'):'',
  p.ros!=null?tile('Rest of season',fmt(p.ros,0),'total points projected'):'',
  p.own!=null?tile('Rostered',Math.round(p.own)+'%','of ESPN leagues'):'',p.adp!=null?tile('ADP',fmt(p.adp,1),'average draft pick'):''].filter(Boolean).join('');
 // why the projection is what it is: BFS's tested blend, worked through with this player's numbers when they reproduce it exactly
 let why='';if(inS&&M.k!=null&&M.r!=null&&p.gp&&p.fp_s!=null){const n=p.gp,k=M.k,r=M.r,e=p.fp_e,l=p.fp_l15;
  const est=e!=null&&l!=null?(1-r)*(n*p.fp_s+k*e)/(n+k)+r*l:null;
  why=`<section class="panel plx"><h3>Why ${fmt(p.fp,1)} a game</h3><p>BFS blends three numbers, with weights found by testing on past seasons (${M.players_tested?`${M.players_tested.toLocaleString()} player-seasons`:'past seasons'}): this season's average, ESPN's projection, and the last 15 days.</p>
   ${est!=null&&Math.abs(est-p.fp)<.06?`<ol class="pfwhy"><li>Season (${fmt(p.fp_s,1)} over ${n} games) and ESPN's projection (${fmt(e,1)}) are mixed by games played: the season counts as ${n} games, ESPN's number as ${fmt(k,1)}. That gives <b>${fmt((n*p.fp_s+k*e)/(n+k),2)}</b>.</li>
   <li>The last 15 days (${fmt(l,1)}) get ${Math.round(r*100)}% of the final say, the mix above the other ${100-Math.round(r*100)}%: ${fmt(1-r,3)} × ${fmt((n*p.fp_s+k*e)/(n+k),2)} + ${fmt(r,3)} × ${fmt(l,1)} = <b>${fmt(est,2)}</b>.</li></ol>`:'<p>(For this player ESPN has no projection or the last 15 days are too few, so BFS uses last season or a cautious version of this season in its place.)</p>'}
   <p class="bmut">Why so little weight on the last 15 days? In the tests, hot and cold streaks mostly faded: ${M.rmse_test?`the blend missed by ${fmt(M.rmse_test.BFS,2)} points a game on average, against ${fmt(M.rmse_test['last 15 days'],2)} for the last 15 days alone and ${fmt(M.rmse_test['season so far'],2)} for the season alone.`:'recent form alone predicted worse than the blend.'}</p></section>`}
 // what stands out
 const N=[];if(tr!=null&&tr>=big)N.push(`Hot: ${fmt(p.fp_l15,1)} a game over the last 15 days, ${fmt(tr,1)} above his season. Expect some of that to fade.`);
 if(tr!=null&&tr<=-big)N.push(`Cold: ${fmt(p.fp_l15,1)} a game over the last 15 days, ${fmt(-tr,1)} below his season. Most cold spells end; check for an injury or a smaller role first.`);
 if(inS&&wk>=4)N.push(`${wk} games in the next 7 days: a volume week, good for weekly lineups.`);if(inS&&wk&&wk<=2)N.push(`Only ${wk} game${wk===1?'':'s'} in the next 7 days.`);
 if(p.own!=null&&p.own<50&&p.rk_p&&p.rk_p<=150)N.push(`Rostered in only ${Math.round(p.own)}% of ESPN leagues but No. ${p.rk_p} in BFS's points value: worth a look on waivers.`);
 if(p.adp!=null&&p.rk_p&&p.adp-p.rk_p>=25)N.push(`BFS values him well above where he was drafted (ADP ${Math.round(p.adp)}, BFS No. ${p.rk_p}).`);
 const zs=Object.entries(p.z||{}).filter(x=>x[1]!=null).sort((a,b)=>b[1]-a[1]);if(zs.length>2){N.push(`Category leagues: best in ${zs[0][0]} (${BFSC.sgn(zs[0][1],1)}), weakest in ${zs[zs.length-1][0]} (${BFSC.sgn(zs[zs.length-1][1],1)}).`)}
 if(p.inj)N.push(`Injury status: ${String(p.inj).replace(/_/g,' ').toLowerCase()}.`);
 const z=Object.entries(p.z||{}).filter(x=>x[1]!=null);
 const hs=`https://a.espncdn.com/i/headshots/${SP[sport].hs}/players/full/${E(p.id)}.png`;
 B.ov(`<div class="fch" style="--c1:#${E(tm.c||'334155')};--c2:#${E(tm.c2||'64748b')}"><span class="fchimg"><img src="${hs}" alt="" onerror="this.remove()"></span><div class="fchm"><div class="bsp">${E(SP[sport].n)} · Fantasy card</div><h2>${E(p.n)}</h2>
  <div>${p.tid?`<a href="#team/${sport}/${E(p.tid)}">${E(p.tm||'')}</a>`:E(p.tm||'')} · ${E((p.el&&p.el.length?p.el:[p.pos]).join(', '))}${p.inj?` · <b class="bxl">${E(String(p.inj).replace(/_/g,' ').toLowerCase())}</b>`:''}</div>
  <div class="pfacts">${star('p',`${sport}:${p.id}`,p.n)}<a class="btn" href="#p/${sport}/${E(p.id)}">Player profile →</a></div></div><div class="fchn"><b>${fmt(p.fp,1)}</b><small>BFS ${inS?'fantasy points a game':'projected points a game'}</small></div></div>
  <div class="bstat fctiles">${tiles}</div>${why}
  ${N.length?`<section class="panel plx"><h3>What stands out</h3><ul class="key">${N.map(x=>`<li>${E(x)}</li>`).join('')}</ul></section>`:''}
  ${road?`<section class="panel plx"><h3>Road ahead</h3><div class="plsch">${road}</div><p class="bmut">Each game is graded by the opponent's BFS defensive rating: tough or soft means at least 0.75 standard deviations better or worse than an average ${E(SP[sport].n)} defense, so expect a little less or a little more from him.</p></section>`:''}
  <div id="plglog"></div>
  ${z.length?`<section class="panel plx"><h3>Category value</h3>${BFSC.draw({type:'cbar',title:'Z-score in each category vs the average rostered player',rows:z.map(([k,v])=>({k,v})),d:1})}
   ${learn('How to read this chart',['Each bar is one stat category. A z-score counts how many standard deviations (the typical spread between players) he sits above or below the average rostered player: +1.0 is clearly better than average, −1.0 clearly worse, 0 exactly average.','Bars to the right help your team win that category; bars to the left hurt it. Percentages (FG%, FT%, SV%, AVG) are weighted by volume, so a great shooter on few shots counts for less.'])}</section>`:''}
  <p class="bmut">Points: ESPN's default ${E(SP[sport].n)} scoring. Stats: ESPN. <a href="#s/${sport}/fantasy">All ${E(SP[sport].n)} fantasy rankings →</a></p>`,'team');
 const gl=await gameLog(sport,p.id,true);const el=document.getElementById('plglog');if(el&&gl)el.innerHTML=gl};

// ---------------------------------------------------------------- routes and the NFL card's link to the profile
(()=>{const r0=B.route;B.route=h=>{const [k,a,b]=String(h||'').split('/');if(k==='p'&&SP[a]&&b){if(!['hub','community'].includes(document.body.dataset.tab))B.openHub(a,'news');try{history.replaceState(null,'','#'+h)}catch(e){}B.showProfile(a,b);return true}return r0(h)}})();
// the NFL fantasy card gets a "Player profile" link (its players carry their ESPN id)
new MutationObserver(()=>{const c=document.getElementById('pcard');if(!c||c.querySelector('.pfnfl'))return;const h=(location.hash.match(/^#players\/([^/]+)/)||[])[1];const p=h&&typeof PI!=='undefined'&&PI[h];
 if(p&&p.eid){const ph=c.querySelector('.phero');if(ph)ph.insertAdjacentHTML('afterend',`<p class="pfnfl"><a class="btn" href="#p/nfl/${E(p.eid)}">Player profile →</a> <span class="bmut">career, season splits, honors and news</span></p>`)}}).observe(document.body,{childList:true,subtree:true});
})();
