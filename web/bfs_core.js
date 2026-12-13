/* BFS · Best Friend Sports: the multi-sport part of the site (every sport except the NFL fantasy tools, which keep their
   own tabs). Data: data/*.json from the data job (BFS Power, fantasy rankings, stories, UFC ratings, boxing belts) and
   ESPN's public API read by the visitor's browser for live scores, standings and box scores. */
const BFS=(()=>{
const $=id=>document.getElementById(id),E=BFSC.esc;
const SP={
 nfl:{n:'NFL',e:'football/nfl',hs:'nfl',team:1},
 nba:{n:'NBA',e:'basketball/nba',hs:'nba',team:1,fant:1},
 nhl:{n:'NHL',e:'hockey/nhl',hs:'nhl',team:1,fant:1},
 mlb:{n:'MLB',e:'baseball/mlb',hs:'mlb',team:1,fant:1},
 ncaaf:{n:'College Football',s:'CFB',e:'football/college-football',hs:'college-football',team:1,coll:1,q:'&groups=80&limit=300'},
 ncaam:{n:"Men's College Basketball",s:'CBB',e:'basketball/mens-college-basketball',hs:'mens-college-basketball',team:1,coll:1,q:'&groups=50&limit=400'},
 mma:{n:'UFC',e:'mma/ufc',hs:'mma'},
 boxing:{n:'Boxing'}};
const ORDER=['all','nfl','nba','nhl','mlb','ncaaf','ncaam','mma','boxing'];
const ICON={all:'<path d="M4 6h16M4 12h16M4 18h16"/>',nfl:'<ellipse cx="12" cy="12" rx="9" ry="5.6" transform="rotate(-35 12 12)"/><path d="M9.5 14.5l5-5M10.6 11.3l2.1 2.1M12.3 9.6l2.1 2.1"/>',
 nba:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17M6 6c3 3 3 9 0 12M18 6c-3 3-3 9 0 12"/>',nhl:'<path d="M6 4l6 12h7"/><ellipse cx="9" cy="18.5" rx="3.5" ry="1.5"/>',
 mlb:'<circle cx="12" cy="12" r="8.5"/><path d="M7 5.5c2 3.5 2 9.5 0 13M17 5.5c-2 3.5-2 9.5 0 13"/>',ncaaf:'<path d="M6 4v16M18 4v16M6 9h12"/><path d="M12 9v11"/>',
 ncaam:'<circle cx="12" cy="9" r="5.5"/><path d="M6.5 9h11M8 14l1 6h6l1-6"/>',mma:'<path d="M7 10V7a2 2 0 0 1 4 0v2M11 9V6a2 2 0 0 1 4 0v4M15 9a2 2 0 0 1 4 0v4a7 7 0 0 1-7 7h-1a6 6 0 0 1-6-6v-2a2 2 0 0 1 4 0"/>',
 boxing:'<path d="M7 8a5 5 0 0 1 10 0v4a5 5 0 0 1-5 5H9l-2 3V8z"/><path d="M11 9h4"/>',comm:'<path d="M4 5.5h16v10H9l-5 4z"/>'};
const VIEWS={team:[['scores','Scores'],['power','Power Rankings'],['standings','Standings'],['fantasy','Fantasy'],['stories','Stories']],
 mma:[['events','Fights'],['rankings','Rankings'],['stories','Stories']],boxing:[['champs','Champions'],['news','News'],['stories','Stories']],
 all:[['today','Today'],['stories','Stories'],['power','Power Rankings']]};
const st={sport:'all',view:'today',day:null,timer:null,live:{},D:{},at:{},req:0};

// ------------------------------------------------------------------ data
async function data(name,maxAge=6e5){
 if(st.D[name]&&Date.now()-st.at[name]<maxAge)return st.D[name];
 try{const r=await fetch(`data/${name}.json`,{cache:'no-cache'});if(!r.ok)throw new Error(r.status);st.D[name]=await r.json();st.at[name]=Date.now()}
 catch(e){console.warn('BFS data',name,e);if(!st.D[name])return null}
 return st.D[name]}
const etDay=(d=new Date())=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);return p.replace(/-/g,'')};
const addDays=(ymd,n)=>{const d=new Date(Date.UTC(+ymd.slice(0,4),+ymd.slice(4,6)-1,+ymd.slice(6,8)+n));return d.toISOString().slice(0,10).replace(/-/g,'')};
const niceDay=ymd=>new Date(Date.UTC(+ymd.slice(0,4),+ymd.slice(4,6)-1,+ymd.slice(6,8),12)).toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});
const NFLAB={WSH:'WAS',LAR:'LA'};
const tid=(sport,t)=>sport==='nfl'?(NFLAB[t.abbreviation]||t.abbreviation):String(t.id);

// ------------------------------------------------------------------ ESPN scoreboards (live, in the browser)
async function scoreboard(sport,ymd){
 const s=SP[sport];const u=`https://site.api.espn.com/apis/site/v2/sports/${s.e}/scoreboard?dates=${ymd}${s.q||'&limit=300'}`;
 const r=await fetch(u);if(!r.ok)throw new Error('ESPN '+r.status);const d=await r.json();
 if(sport==='mma')return (d.events||[]).map(e=>({id:e.id,name:e.name,date:e.date,state:(e.status&&e.status.type||{}).state,detail:(e.status&&e.status.type||{}).shortDetail,mma:1,
  bouts:(e.competitions||[]).length,main:(e.competitions||[]).slice(-1).map(c=>c.competitors.map(x=>x.athlete&&x.athlete.displayName).join(' vs '))[0]}));
 return (d.events||[]).map(e=>{const c=e.competitions[0],ty=(e.status||c.status||{}).type||{},cs={};(c.competitors||[]).forEach(x=>cs[x.homeAway]=x);
  const side=x=>x?{id:tid(sport,x.team),eid:x.team.id,ab:x.team.abbreviation,n:x.team.shortDisplayName||x.team.displayName,logo:x.team.logo,c:x.team.color,c2:x.team.alternateColor,
   score:x.score,rec:((x.records||[]).find(r=>r.type==='total'||r.name==='overall'||r.type==='ytd')||{}).summary,rank:x.curatedRank&&x.curatedRank.current<99?x.curatedRank.current:null,win:x.winner}:null;
  const sit=c.situation||{};
  return {id:e.id,date:e.date,state:ty.state,detail:ty.shortDetail||ty.detail,done:ty.completed,neutral:c.neutralSite,note:(c.notes||[]).map(n=>n.headline).filter(Boolean).join(' · '),
   tv:[...new Set((c.broadcasts||[]).flatMap(b=>b.names||[]))].join(', '),line:c.odds&&c.odds[0]&&c.odds[0].details,h:side(cs.home),a:side(cs.away),
   sit:sit.downDistanceText||(sit.outs!=null?`${sit.outs} out${sit.outs===1?'':'s'}`:'')||sit.lastPlay&&sit.lastPlay.text||''}})}

// BFS's win chance for an ESPN game: the data job's number when it has the game, else from the published ratings (no rest)
function bfsOdds(sport,g,D){
 if(!D||!g.h||!g.a)return null;const n=(D.next||[]).find(x=>String(x.id)===String(g.id));if(n&&n.p!=null)return n.p;
 if(sport==='nfl'){const n2=(D.next||[]).find(x=>x.h===g.h.id&&x.a===g.a.id&&Math.abs(new Date(g.date)/864e5-(x.t+10957))<3);if(n2&&n2.p!=null)return n2.p}
 const T=D.teams||{},h=T[g.h.id],a=T[g.a.id],M=D.model;if(!h||!a||!M)return null;
 const z=M.s*(h.P-a.P+(g.neutral?0:M.hfa))+M.d;return 1/(1+Math.exp(-z))}
const pctS=p=>Math.round(p*100)+'%';

function logo(src,alt,cls='tl'){return src?`<img class="${cls}" src="${E(src)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`:`<span class="${cls} tlx">${E((alt||'?').slice(0,3))}</span>`}
function gameCard(sport,g,D){
 if(g.mma)return `<a class="bgame bmma" href="#s/mma/events"><div class="bgs">${E(g.state==='in'?'LIVE':g.state==='post'?'Final':new Date(g.date).toLocaleString(undefined,{weekday:'short',hour:'numeric',minute:'2-digit'}))}</div><b>${E(g.name)}</b><div class="bmut">${E(g.main||'')} · ${g.bouts} bouts</div></a>`;
 const p=bfsOdds(sport,g,D),live=g.state==='in',pre=g.state==='pre';
 const row=(t,s,won)=>t?`<div class="bgr${won?' bxwon':''}">${logo(t.logo,t.ab)}<span class="bgn">${t.rank?`<i class="bxrk">${t.rank}</i>`:''}${E(t.n)}<small>${E(t.rec||'')}</small></span><b class="bsc">${pre?'':E(s??'')}</b></div>`:'';
 const when=pre?new Date(g.date).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):g.detail;
 let odds='';if(p!=null){const fav=p>=.5?g.h:g.a;odds=`<div class="bodds" title="BFS win chance before the game"><span style="width:${(1-p)*100}%;background:${BFSC.vis(g.a.c,g.a.c2)}"></span><span style="width:${p*100}%;background:${BFSC.vis(g.h.c,g.h.c2)}"></span></div><div class="bmut">BFS: ${E(fav.ab||fav.n)} ${pctS(Math.max(p,1-p))}${g.line?` · Line ${E(g.line)}`:''}</div>`}
 return `<a class="bgame${live?' bxlive':''}" href="#g/${sport}/${E(g.id)}"><div class="bgs">${live?'<i class="bxdot"></i>':''}${E(when||'')}${g.tv?` <span class="bmut">· ${E(g.tv)}</span>`:''}</div>${row(g.a,g.a&&g.a.score,g.done&&g.a&&g.a.win)}${row(g.h,g.h&&g.h.score,g.done&&g.h&&g.h.win)}${live&&g.sit?`<div class="bmut bsit">${E(g.sit)}</div>`:''}${odds}${g.note?`<div class="bmut">${E(g.note)}</div>`:''}</a>`}

// ------------------------------------------------------------------ the shell: sport bar, hub, overlay
function bar(){
 const b=$('sportbar');if(!b)return;
 b.innerHTML=ORDER.map(k=>`<button type="button" data-sport="${k}" class="${st.sport===k?'on':''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${k==='all'?'All':E(SP[k].s||SP[k].n)}</button>`).join('')+`<button type="button" data-sport="community" class="${st.sport==='community'?'on':''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON.comm}</svg>Community</button>`;
 b.onclick=e=>{const k=e.target.closest('button')&&e.target.closest('button').dataset.sport;if(!k)return;
  if(k==='nfl'){go('nfl');return}if(k==='community'){st.sport='community';document.body.dataset.sport='community';bar();showTab('community');setHash('community',true);return}
  location.hash=`s/${k}/${(k==='all'?VIEWS.all:k==='mma'?VIEWS.mma:k==='boxing'?VIEWS.boxing:VIEWS.team)[0][0]}`}}
function views(sport){return sport==='all'?VIEWS.all:sport==='mma'?VIEWS.mma:sport==='boxing'?VIEWS.boxing:VIEWS.team.filter(v=>v[0]!=='fantasy'||SP[sport].fant)}
function go(sport,view){
 if(sport==='nfl'){st.sport='nfl';document.body.dataset.sport='nfl';bar();if(view==='power'){openHub('nfl','power');return}showTab('players');setHash('players',true);return}
 openHub(sport,view)}
function openHub(sport,view){
 const vs=views(sport);if(!vs.some(v=>v[0]===view))view=vs[0][0];
 st.sport=sport;st.view=view;document.body.dataset.sport=sport;bar();
 if(document.body.dataset.tab!=='hub'){ROUTING=true;try{showTab('hub')}finally{ROUTING=false}}
 const name=sport==='all'?'All sports':SP[sport].n;
 $('hubhead').innerHTML=`<div class="hubt"><h1>${sport==='all'?'':`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[sport]}</svg>`}${E(name)}</h1><nav class="pills hubtabs" aria-label="${E(name)} sections">${(sport==='nfl'?[['power','Power Rankings']]:vs).map(v=>`<a href="#s/${sport}/${v[0]}" class="${v[0]===view?'on':''}">${E(v[1])}</a>`).join('')}${sport==='nfl'?'<a href="#players">Fantasy &amp; more →</a>':''}</nav></div>`;
 setHash(`s/${sport}/${view}`,false);clearTimeout(st.timer);const req=++st.req;
 const body=$('hubbody');body.innerHTML='<div class="bload">Loading…</div>';
 const R=BFS.render[view]||(()=>'<p>Coming soon.</p>');
 Promise.resolve(R(sport,req)).then(h=>{if(req!==st.req)return;if(typeof h==='string')body.innerHTML=h;window.scrollTo({top:0})}).catch(e=>{console.warn(e);if(req===st.req)body.innerHTML=`<div class="panel">Something went wrong loading this page. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`})}
function refresh(){openHub(st.sport,st.view)}
function ov(html,cls=''){let o=$('bfsov');if(!o){o=document.createElement('div');o.id='bfsov';o.className='bfsov';o.innerHTML='<div class="bfsovbox" role="dialog" aria-modal="true"><button type="button" class="bfsx" aria-label="Close">×</button><div id="bfsovc"></div></div>';document.body.appendChild(o);
  o.addEventListener('click',e=>{if(e.target===o||e.target.closest('.bfsx'))closeOv()});addEventListener('keydown',e=>{if(e.key==='Escape'&&!o.hidden)closeOv()})}
 o.className='bfsov '+cls;$('bfsovc').innerHTML=html;o.hidden=false;document.body.classList.add('noscroll');o.querySelector('.bfsovbox').scrollTop=0}
function hideOv(){const o=$('bfsov');if(!o||o.hidden)return false;o.hidden=true;document.body.classList.remove('noscroll');return true}
function closeOv(){if(hideOv()&&/^#(story|team|g|fighter|post|u|tag|dm)(\/|$)/.test(location.hash))setHash(`s/${st.sport}/${st.view}`,false)}

// ------------------------------------------------------------------ router (called first by the page's own router)
function route(h){
 if(!/^(story|team|g|fighter|post|u|tag|dm)(\/|$)/.test(h||''))hideOv();
 if(!h){if(st.sport==='nfl')return false;openHub('all','today');return true}
 const [k,a,b,c]=h.split('/');
 if(k==='s'&&(SP[a]||a==='all')){if(a==='nfl'&&b!=='power'){go('nfl');return true}openHub(a,b);return true}
 if(k==='story'){if(!document.body.dataset.tab||document.body.dataset.tab!=='hub')openHub(st.sport==='nfl'||st.sport==='community'?'all':st.sport,'stories');setHash(h,false);BFS.showStory(a);return true}
 if(k==='team'&&SP[a]){if(document.body.dataset.tab!=='hub')openHub(a,'power');setHash(h,false);BFS.showTeam(a,b);return true}
 if(k==='g'&&SP[a]){if(document.body.dataset.tab!=='hub')openHub(a==='nfl'?'all':a,a==='nfl'?'today':'scores');setHash(h,false);BFS.showGame(a,b);return true}
 if(k==='fighter'){if(document.body.dataset.tab!=='hub')openHub('mma','rankings');setHash(h,false);BFS.showFighter(a);return true}
 if(k!=='community'){st.sport='nfl';document.body.dataset.sport='nfl';bar()}
 return false}
// ---- facts for Ask BFS (its AI may only use numbers that are in these lines)
const SPW={nba:/\bnba\b|basketball/i,nhl:/\bnhl\b|hockey/i,mlb:/\bmlb\b|baseball/i,ncaaf:/college football|\bcfb\b|\bncaaf\b|bowl game|playoff/i,ncaam:/college (basketball|hoops)|\bcbb\b|\bncaam\b|march madness/i,nfl:/\bnfl\b/i,mma:/\bufc\b|\bmma\b/i};
function prefetch(){['nba','nhl','mlb','ncaaf','ncaam','nfl','mma','boxing'].forEach(k=>data(k).catch(()=>{}))}
function aiFacts(q){const lo=' '+String(q||'').toLowerCase()+' ',out=[];const f=v=>v==null?'n/a':(v>0?'+':'')+(+v).toFixed(1);
 ['nba','nhl','mlb','ncaaf','ncaam','nfl'].forEach(k=>{const D=st.D[k];if(!D)return;const T=D.teams,u=k==='nhl'?'goals':k==='mlb'?'runs':'points';
  const hit=D.order.filter(t=>{const m=T[t],names=[m.n,m.s].filter(Boolean).map(x=>x.toLowerCase());return names.some(n=>n.length>3&&lo.includes(' '+n+' ')||lo.includes(' '+n+"'")||lo.includes(' '+n+'?')||lo.includes(' '+n+'.')||lo.includes(' '+n+','))}).slice(0,4);
  const line=t=>{const m=T[t];const nx=(D.next||[]).find(g=>g.h===t||g.a===t);let g='';if(nx&&nx.p!=null){const home=nx.h===t,o=home?nx.a:nx.h,p=home?nx.p:1-nx.p;g=` Next game: ${home?'vs':'at'} ${(T[o]||{}).n||o}, BFS win chance ${Math.round(p*100)}%.`}
   return `${SP[k].n} (${D.slabel}${D.state==='off'?', season over':''}): ${m.n}, BFS Power rank ${m.rk} of ${D.order.length}, Power ${f(m.P)} ${u} vs an average team (offense ${f(m.off)}, defense ${f(m.def)}), record ${m.rec}, last 10 ${m.l10||'n/a'}, streak ${m.strk||'n/a'}, margin per game ${f(m.mov)}, schedule faced ${f(m.sos)}.${g}`};
  hit.forEach(t=>out.push(line(t)));
  if(!hit.length&&SPW[k]&&SPW[k].test(lo))out.push(`${SP[k].n} BFS Power Rankings (${D.slabel}): `+D.order.slice(0,10).map(t=>`${T[t].rk}. ${T[t].n} (${T[t].rec}, ${f(T[t].P)})`).join('; ')+(D.acc&&D.acc.all&&D.acc.all.n?`. BFS picked ${D.acc.all.right} of ${D.acc.all.n} games right this season.`:''))});
 const M=st.D.mma;if(M){const F=Object.values(M.fighters||{}).filter(x=>x.n&&x.n.split(' ').some(w=>w.length>3&&lo.includes(' '+w.toLowerCase()+' '))).slice(0,3);
  F.forEach(x=>out.push(`UFC: ${x.n}, record ${x.rec||'n/a'}, BFS rating ${Math.round(x.elo)}, UFC record ${x.w}-${x.l}, ${x.wc||''}, last fight ${x.last||'n/a'}.`));
  if(!F.length&&SPW.mma.test(lo)&&(M.upcoming||[])[0]){const e=M.upcoming[0];out.push(`Next UFC event: ${e.name}. `+e.bouts.slice(0,5).map(b=>`${(M.fighters[b.a]||{}).n} vs ${(M.fighters[b.b]||{}).n}: BFS gives ${(M.fighters[b.a]||{}).n} ${Math.round((b.p||.5)*100)}%`).join('; '))}}
 return out.join('\n')}
return {SP,ORDER,VIEWS,st,data,scoreboard,bfsOdds,gameCard,logo,etDay,addDays,niceDay,bar,go,openHub,refresh,ov,closeOv,route,render:{},pctS,tid,views,prefetch,aiFacts,
 showStory(){},showTeam(){},showGame(){},showFighter(){}};   // the show* functions are filled in by bfs_views.js
})();

window.BFS=BFS;
