/* BFS · Best Friend Sports: the shell of the site (sport bar, section bar, phone app bar, the hub where every sport's
   pages render) and the shared helpers. The NFL fantasy tools keep their own panes (players, live, news, league, draft,
   help, learn); the section bar links to them. Data: data/*.json from the data job (BFS Power, fantasy rankings,
   stories, UFC ratings, boxing belts) and ESPN's public API read by the visitor's browser (scores, standings, box
   scores, headlines). */
const BFS=(()=>{
const $=id=>document.getElementById(id),E=BFSC.esc;
const SP={
 nfl:{n:'NFL',e:'football/nfl',hs:'nfl',team:1},
 nba:{n:'NBA',e:'basketball/nba',hs:'nba',team:1,fant:1},
 nhl:{n:'NHL',e:'hockey/nhl',hs:'nhl',team:1,fant:1},
 mlb:{n:'MLB',e:'baseball/mlb',hs:'mlb',team:1,fant:1},
 wnba:{n:'WNBA',e:'basketball/wnba',hs:'wnba',team:1},
 // soccer: one entry in the sport bar, a league picker in the section bar
 soccer:{n:'Soccer',grp:1},
 play:{n:'Play',grp:1},
 epl:{n:'Premier League',s:'EPL',e:'soccer/eng.1',hs:'soccer',team:1,soc:1},
 laliga:{n:'La Liga',s:'LaLiga',e:'soccer/esp.1',hs:'soccer',team:1,soc:1},
 bund:{n:'Bundesliga',s:'Bundesliga',e:'soccer/ger.1',hs:'soccer',team:1,soc:1},
 seriea:{n:'Serie A',s:'Serie A',e:'soccer/ita.1',hs:'soccer',team:1,soc:1},
 ligue1:{n:'Ligue 1',s:'Ligue 1',e:'soccer/fra.1',hs:'soccer',team:1,soc:1},
 mls:{n:'MLS',s:'MLS',e:'soccer/usa.1',hs:'soccer',team:1,soc:1},
 ucl:{n:'Champions League',s:'UCL',e:'soccer/uefa.champions',hs:'soccer',soc:1,cup:1},
 ncaaf:{n:'College Football',s:'CFB',e:'football/college-football',hs:'college-football',team:1,coll:1,q:'&groups=80&limit=300'},
 ncaam:{n:"Men's College Basketball",s:'CBB',e:'basketball/mens-college-basketball',hs:'mens-college-basketball',team:1,coll:1,q:'&groups=50&limit=400'},
 mma:{n:'UFC',e:'mma/ufc',hs:'mma'},
 boxing:{n:'Boxing',e:'boxing'}};
const ORDER=['all','nfl','nba','nhl','mlb','soccer','wnba','ncaaf','ncaam','mma','boxing','play'];
const SOC=['epl','laliga','bund','seriea','ligue1','mls','ucl'];        // soccer leagues (UCL: scores, tables, news only)
const TEAMS=['nfl','nba','nhl','mlb','epl','laliga','bund','seriea','ligue1','mls','wnba','ncaaf','ncaam'];   // the team sports BFS rates (data/<sport>.json)
const isSoc=s=>!!(SP[s]&&SP[s].soc);
const lsG=k=>{try{return localStorage.getItem(k)}catch(e){return null}},lsS=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const ICON={all:'<path d="M4 5h7v6H4zM13 5h7v3h-7zM13 10h7v9h-7zM4 13h7v6H4z"/>',nfl:'<ellipse cx="12" cy="12" rx="9" ry="5.6" transform="rotate(-35 12 12)"/><path d="M9.5 14.5l5-5M10.6 11.3l2.1 2.1M12.3 9.6l2.1 2.1"/>',
 nba:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5v17M6 6c3 3 3 9 0 12M18 6c-3 3-3 9 0 12"/>',nhl:'<path d="M6 4l6 12h7"/><ellipse cx="9" cy="18.5" rx="3.5" ry="1.5"/>',
 mlb:'<circle cx="12" cy="12" r="8.5"/><path d="M7 5.5c2 3.5 2 9.5 0 13M17 5.5c-2 3.5-2 9.5 0 13"/>',wnba:'<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M5 7.5c4 2 4 7 0 9M19 7.5c-4 2-4 7 0 9"/>',ncaaf:'<path d="M6 4v16M18 4v16M6 9h12"/><path d="M12 9v11"/>',
 ncaam:'<circle cx="12" cy="9" r="5.5"/><path d="M6.5 9h11M8 14l1 6h6l1-6"/>',mma:'<path d="M7 10V7a2 2 0 0 1 4 0v2M11 9V6a2 2 0 0 1 4 0v4M15 9a2 2 0 0 1 4 0v4a7 7 0 0 1-7 7h-1a6 6 0 0 1-6-6v-2a2 2 0 0 1 4 0"/>',
 boxing:'<path d="M7 8a5 5 0 0 1 10 0v4a5 5 0 0 1-5 5H9l-2 3V8z"/><path d="M11 9h4"/>',soccer:'<circle cx="12" cy="12" r="8.5"/><path d="M12 8.2l3.2 2.3-1.2 3.8h-4l-1.2-3.8zM12 8.2V3.6M15.2 10.5l4.3-1.4M14 14.3l2.6 3.7M10 14.3l-2.6 3.7M8.8 10.5L4.5 9.1"/>',comm:'<path d="M4 5.5h16v10H9l-5 4z"/>',
 home:'<path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',scores:'<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M12 5v14M3.5 12h17"/>',
 search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',play:'<path d="M7.5 8.5h9a4.5 4.5 0 0 1 4.3 5.8l-1 3.3a2.2 2.2 0 0 1-3.7.9L14 16h-4l-2.1 2.5a2.2 2.2 0 0 1-3.7-.9l-1-3.3A4.5 4.5 0 0 1 7.5 8.5z"/><path d="M8 11.5v3M6.5 13h3"/><circle cx="15.5" cy="12" r=".6"/><circle cx="17" cy="14" r=".6"/>',ask:'<path d="M4 5.5h16v10H9l-5 4z"/><path d="M8.5 9.5h7M8.5 12h4.5"/>'};
// the sections of each sport: [view, label, NFL pane it opens (the NFL fantasy tools) or nothing (a hub page)]
// the sections of each sport: [view, label, NFL pane it opens (the NFL fantasy tools) or nothing (a hub page), 1 = a fantasy
// section (they show in their own bar once you open Fantasy, so the sport's main bar stays simple)]
const SEC={
 all:[['news','News'],['scores','Scores'],['power','Power Rankings']],
 team:[['news','News'],['scores','Scores'],['power','Power Rankings'],['standings','Standings'],['leaders','Leaders & Awards'],
  ['fantasy','Fantasy',null,1],['fstart','Start / Sit',null,1],['fwaiver','Waivers',null,1],['ftrade','Trades',null,1],['fdraft','Draft',null,1],['fleague','My League',null,1],['flearn','Learn',null,1]],
 nfl:[['news','News'],['scores','Scores','live'],['power','Power Rankings'],['standings','Standings'],['leaders','Leaders & Awards'],
  ['fantasy','Fantasy','players',1],['fstart','Start / Sit','help/calls',1],['fwaiver','Waivers','help/tg',1],['ftrade','Trades','help/mta',1],['fdraft','Draft','draft',1],['fleague','My League','league',1],['flearn','Learn','learn',1]],
 mma:[['news','News'],['events','Fights'],['rankings','Rankings']],
 boxing:[['news','News'],['champs','Champions']],
 soc:[['news','News'],['scores','Scores'],['power','Power & Odds'],['standings','Table'],['leaders','Top Scorers']],
 cup:[['news','News'],['scores','Scores'],['standings','Table']],
 play:[['games','Games'],['shop','Shop'],['lboard','Leaderboards']]};
const OLDV={today:'news',stories:'news'};      // old links keep working
const st={sport:'all',view:'news',day:null,timer:null,live:{},D:{},at:{},req:0};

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

// ------------------------------------------------------------------ ESPN scoreboards and headlines (live, in the browser)
const SBC={};
// a team's top performer in an ESPN scoreboard game (ESPN's overall "rating" leader when it has one)
function lead(x){const L=(x.leaders||[]).filter(c=>(c.leaders||[]).length);const c=L.find(c=>c.name==='rating')||L[0];if(!c)return '';const l=c.leaders[0],a=l.athlete||{};return `${a.shortName||a.displayName||''} ${l.displayValue||''}`.trim()}
async function scoreboard(sport,ymd){
 const k=sport+ymd;if(SBC[k]&&Date.now()-SBC[k].at<25000)return SBC[k].v;
 const s=SP[sport];const u=`https://site.api.espn.com/apis/site/v2/sports/${s.e}/scoreboard?dates=${ymd}${s.q||'&limit=300'}`;
 const r=await fetch(u);if(!r.ok)throw new Error('ESPN '+r.status);const d=await r.json();let v;
 if(sport==='mma')v=(d.events||[]).map(e=>({id:e.id,name:e.name,date:e.date,state:(e.status&&e.status.type||{}).state,detail:(e.status&&e.status.type||{}).shortDetail,mma:1,
  bouts:(e.competitions||[]).length,main:(e.competitions||[]).slice(-1).map(c=>(c.competitors||[]).map(x=>x.athlete&&x.athlete.displayName).join(' vs '))[0]}));
 else v=(d.events||[]).map(e=>{const c=e.competitions[0],ty=(e.status||c.status||{}).type||{},cs={};(c.competitors||[]).forEach(x=>cs[x.homeAway]=x);
  const side=x=>x?{id:tid(sport,x.team),eid:x.team.id,ab:x.team.abbreviation,n:x.team.shortDisplayName||x.team.displayName,logo:x.team.logo,c:x.team.color,c2:x.team.alternateColor,
   score:x.score,rec:((x.records||[]).find(r=>r.type==='total'||r.name==='overall'||r.type==='ytd')||{}).summary,rank:x.curatedRank&&x.curatedRank.current<99?x.curatedRank.current:null,win:x.winner,ld:lead(x),pp:((x.probables||[])[0]||{}).athlete?(((x.probables[0].athlete.shortName||x.probables[0].athlete.displayName)||'')+((x.probables[0].statistics||[]).length?' ('+x.probables[0].statistics.map(z=>z.displayValue+' '+(z.abbreviation||'')).slice(0,2).join(', ')+')':'')):''}:null;
  const sit=c.situation||{};
  return {id:e.id,date:e.date,state:ty.state,detail:ty.shortDetail||ty.detail,done:ty.completed,neutral:c.neutralSite,note:(c.notes||[]).map(n=>n.headline).filter(Boolean).join(' · '),
   tv:[...new Set((c.broadcasts||[]).flatMap(b=>b.names||[]))].join(', '),line:c.odds&&c.odds[0]&&c.odds[0].details,h:side(cs.home),a:side(cs.away),
   hl:(((c.headlines||[])[0]||{}).shortLinkText)||'',sit:sit.downDistanceText||(sit.outs!=null?`${sit.outs} out${sit.outs===1?'':'s'}`:'')||sit.lastPlay&&sit.lastPlay.text||''}});
 SBC[k]={at:Date.now(),v};return v}
const HLC={};
async function headlines(sport,n=12){
 if(HLC[sport]&&Date.now()-HLC[sport].at<6e5)return HLC[sport].v.slice(0,n);
 let v=[];
 if(sport==='boxing'){const X=await data('boxing');v=((X&&X.news)||[]).map(x=>({t:x.t,d:x.d,u:x.u,img:x.img,at:x.at,by:x.by,sport}))}
 else{try{const r=await fetch(`https://site.api.espn.com/apis/site/v2/sports/${SP[sport].e}/news?limit=25`);const d=await r.json();
  v=(d.articles||[]).filter(a=>a.headline&&a.links&&a.links.web).map(a=>({t:a.headline,d:a.description||'',u:a.links.web.href,img:((a.images||[]).find(i=>i.url)||{}).url,at:a.published,by:a.byline||'',sport,type:a.type}))}catch(e){v=[]}}
 HLC[sport]={at:Date.now(),v};return v.slice(0,n)}

// BFS's win chance for an ESPN game: the data job's number when it has the game, else from the published ratings (no rest)
function bfsOdds(sport,g,D){
 if(!D||!g.h||!g.a||isSoc(sport))return null;const n=(D.next||[]).find(x=>String(x.id)===String(g.id));if(n&&n.p!=null)return n.p;
 if(sport==='nfl'){const n2=(D.next||[]).find(x=>x.h===g.h.id&&x.a===g.a.id&&Math.abs(new Date(g.date)/864e5-(x.t+10957))<3);if(n2&&n2.p!=null)return n2.p}
 const T=D.teams||{},h=T[g.h.id],a=T[g.a.id],M=D.model;if(!h||!a||!M)return null;
 const z=M.s*(h.P-a.P+(g.neutral?0:M.hfa))+M.d;return 1/(1+Math.exp(-z))}
const pctS=p=>Math.round(p*100)+'%';
// soccer: BFS's home win / draw / away win chances (the data job's numbers, else from Power with the tested formula)
function bfsOdds3(sport,g,D){
 if(!D||!g.h||!g.a)return null;const n=(D.next||[]).find(x=>String(x.id)===String(g.id));if(n&&n.pH!=null)return {h:n.pH,d:n.pD,a:n.pA};
 const T=D.teams||{},h=T[g.h.id],a=T[g.a.id],M=D.model;if(!h||!a||!M||M.c==null)return null;
 const z=M.s*(h.P-a.P+(g.neutral?0:M.hfa)),ph=1/(1+Math.exp(M.c-z)),pa=1/(1+Math.exp(M.c+z)),pd=Math.max(1e-6,1-ph-pa),k=ph+pd+pa;return {h:ph/k,d:pd/k,a:pa/k}}
function odds3Bar(g,o){const c=t=>BFSC.vis(t.c,t.c2);return `<span class="bodds b3" title="BFS chances: home win, draw, away win"><span style="width:${o.h*100}%;background:${c(g.h)}"></span><span class="b3d" style="width:${o.d*100}%"></span><span style="width:${o.a*100}%;background:${c(g.a)}"></span></span>`}

function logo(src,alt,cls='tl'){return src?`<img class="${cls}" src="${E(src)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`:`<span class="${cls} tlx">${E((alt||'?').slice(0,3))}</span>`}
const tm12=iso=>new Date(iso).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
// one game, theScore-style: two team rows (logo, name, record, score) and the status on the right; BFS's chance below
function gameCard(sport,g,D){
 if(g.mma)return `<a class="sg sgmma" href="#s/mma/events"><div class="sgteams"><b class="sgev">${E(g.name)}</b><span class="bmut">${E(g.main||'')} · ${g.bouts} bouts</span></div><div class="sgside${g.state==='in'?' on':''}">${g.state==='in'?'<i class="bxdot"></i>LIVE':g.state==='post'?'Final':E(new Date(g.date).toLocaleDateString(undefined,{weekday:'short'}))+'<br>'+E(tm12(g.date))}</div></a>`;
 const soc=isSoc(sport),p=bfsOdds(sport,g,D),p3=soc?bfsOdds3(sport,g,D):null,live=g.state==='in',pre=g.state==='pre',fin=g.state==='post';
 const anyWin=fin&&((g.h&&g.h.win)||(g.a&&g.a.win));
 const row=(t,s)=>{if(!t)return '';const won=fin&&t.win,lost=anyWin&&!t.win&&s!=null;return `<div class="sgr${won?' w':''}${lost?' l':''}">${logo(t.logo,t.ab)}<span class="sgn">${t.rank?`<i class="bxrk">${t.rank}</i>`:''}<b>${E(t.n)}</b><small>${E(t.rec||'')}</small></span>${pre?'':`<b class="sgs">${E(s??'')}</b>`}${won?'<i class="sgw" aria-label="winner">◀</i>':''}</div>`};
 const side=live?`<i class="bxdot"></i>${E(g.detail||'Live')}`:fin?E(g.detail||'Final'):`${E(tm12(g.date))}${g.tv?`<small>${E(g.tv.split(',')[0])}</small>`:''}`;
 let odds='';if(p3&&g.a&&g.h)odds=`<div class="sgo">${odds3Bar(g,p3)}<span>BFS ${E(g.h.ab||g.h.n)} ${pctS(p3.h)} · Draw ${pctS(p3.d)} · ${E(g.a.ab||g.a.n)} ${pctS(p3.a)}</span></div>`;
 else if(p!=null&&g.a&&g.h){const fav=p>=.5?g.h:g.a;odds=`<div class="sgo"><span class="bodds" title="BFS win chance before the game"><span style="width:${(1-p)*100}%;background:${BFSC.vis(g.a.c,g.a.c2)}"></span><span style="width:${p*100}%;background:${BFSC.vis(g.h.c,g.h.c2)}"></span></span><span>BFS ${E(fav.ab||fav.n)} ${pctS(Math.max(p,1-p))}${g.line?` · ${E(g.line)}`:''}</span></div>`}
 return `<a class="sg${live?' bxlive':''}" href="#g/${sport}/${E(g.id)}"><div class="sgteams">${soc?row(g.h,g.h&&g.h.score)+row(g.a,g.a&&g.a.score):row(g.a,g.a&&g.a.score)+row(g.h,g.h&&g.h.score)}</div><div class="sgside${live?' on':''}">${side}</div>${live&&g.sit?`<div class="sgsit bmut">${E(g.sit)}</div>`:''}${!pre&&g.a&&g.h&&(g.a.ld||g.h.ld)?`<div class="sglead"><span>★</span>${[g.a,g.h].filter(t=>t.ld).map(t=>`<b>${E(t.ab)}</b> ${E(t.ld)}`).join(' · ')}</div>`:''}${pre&&g.a&&g.h&&(g.a.pp||g.h.pp)?`<div class="sglead"><span>⚾</span>${E(g.a.pp||'TBD')} vs ${E(g.h.pp||'TBD')}</div>`:''}${odds}${fin&&g.hl?`<div class="sgnote bmut">${E(g.hl)}</div>`:''}${g.note?`<div class="sgnote bmut">${E(g.note)}</div>`:''}</a>`}
// a small chip for the scores strip on the home page
function chip(sport,g,D){
 if(g.mma)return `<a class="schip" href="#s/mma/events"><span class="scs">UFC · ${g.state==='in'?'<b class="lv">LIVE</b>':g.state==='post'?'Final':E(new Date(g.date).toLocaleDateString(undefined,{month:'short',day:'numeric'}))}</span><span class="scev">${E((g.main||g.name||'').slice(0,34))}</span></a>`;
 const pre=g.state==='pre',live=g.state==='in';
 const r=t=>t?`<span class="scr${g.state==='post'&&t.win?' w':''}">${logo(t.logo,t.ab,'tls')}<b>${t.rank?`<i class="bxrk">${t.rank}</i>`:''}${E(t.ab||t.n)}</b><em>${pre?'':E(t.score??'')}</em></span>`:'';
 const p=pre?bfsOdds(sport,g,D):null,o3=pre&&isSoc(sport)?bfsOdds3(sport,g,D):null;
 let pk='';if(p!=null)pk=`BFS ${E((p>=.5?g.h:g.a).ab||'')} ${pctS(Math.max(p,1-p))}`;else if(o3){const m=Math.max(o3.h,o3.d,o3.a);pk=`BFS ${m===o3.d?'Draw':E((m===o3.h?g.h:g.a).ab||'')} ${pctS(m)}`}
 return `<a class="schip${live?' live':''}" href="#g/${sport}/${E(g.id)}"><span class="scs">${E(SP[sport].s||SP[sport].n)} · ${live?`<b class="lv">${E(g.detail||'LIVE')}</b>`:pre?E(tm12(g.date)):E(g.detail||'Final')}</span>${isSoc(sport)?r(g.h)+r(g.a):r(g.a)+r(g.h)}${pk?`<span class="scp">${pk}</span>`:''}</a>`}

// ------------------------------------------------------------------ the shell: header rows, sport bar, section bar, app bar
function views(sport){if(sport==='soccer')sport=lastSoc();if(isSoc(sport))return SP[sport].cup?SEC.cup:SEC.soc;return SEC[sport]||SEC.team.filter(v=>!v[3]||(SP[sport]||{}).fant)}
const FLAB={fantasy:'Rankings'};
function lastSoc(){const v=lsG('bfs_soc');return SOC.includes(v)?v:'epl'}
const PANE_SEC={players:'fantasy',live:'scores',news:'news',league:'fleague',draft:'fdraft',learn:'flearn'};
// the NFL's fantasy sections are panes of the NFL page (and the Start / Sit, Waivers and Trades sections are tabs of its Help pane)
function curSec(){const tab=document.body.dataset.tab;if(tab==='hub')return st.view;if(st.sport!=='nfl')return '';
 const h=(location.hash||'').slice(1),m=SEC.nfl.find(v=>v[2]&&v[2].includes('/')&&(h===v[2]||h.startsWith(v[2]+'/')));if(m)return m[0];
 if(tab==='help'){const k=typeof SUBSEL!=='undefined'&&SUBSEL.help||'calls';return k==='tg'?'fwaiver':k==='mta'?'ftrade':'fstart'}
 return PANE_SEC[tab]||''}
function secHref(sport,v){return v[2]?'#'+v[2]:`#s/${sport}/${v[0]}`}
function shell(){
 const top=document.querySelector('header.top');if(!top||$('subnav'))return;
 const inn=top.querySelector('.in');
 // a site-wide search box (wide screens; phones open it from the search button)
 if(inn&&!$('gsform')){const f=document.createElement('form');f.id='gsform';f.className='gsform';f.setAttribute('role','search');
  f.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON.search}</svg><input id="gsq" type="search" autocomplete="off" placeholder="Search teams, players, stories, people…" aria-label="Search BFS"><div class="gsac" id="gsac" hidden></div>`;
  const ask=$('qsbtn')||$('askbtn');inn.insertBefore(f,ask)}
 const sb=$('sportbar');const sn=document.createElement('nav');sn.id='subnav';sn.className='subnav';sn.setAttribute('aria-label','Sections');sb.after(sn);
 // the NFL fantasy controls and the NFL score ticker scroll with the page instead of sitting in the sticky header
 const main=$('main');const nb=document.createElement('div');nb.id='nflbar';nb.className='nflbar';
 ['ctrl','ticker'].forEach(c=>{const el=c==='ticker'?$('ticker'):top.querySelector('.ctrl');if(el)nb.appendChild(el)});if(main)main.prepend(nb);
 // the phone app bar
 const ab=document.createElement('nav');ab.id='appbar';ab.className='appbar';ab.setAttribute('aria-label','BFS');
 ab.innerHTML=[['home','Home','#s/all/news'],['scores','Scores',''],['play','Play','#s/play/games'],['comm','Community','#community'],['search','Search','']].map(([k,l,h])=>`<${h?'a href="'+h+'"':'button type="button"'} data-ab="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${l}</span></${h?'a':'button'}>`).join('');
 document.body.appendChild(ab);document.body.classList.add('bfs2');
 ab.addEventListener('click',e=>{const b=e.target.closest('[data-ab]');if(!b)return;const k=b.dataset.ab;
  if(k==='scores'){e.preventDefault();const s=st.sport==='community'||st.sport==='play'?'all':st.sport;location.hash=s==='nfl'?'live':s==='mma'?'s/mma/events':s==='boxing'?'s/boxing/champs':`s/${s}/scores`}
  else if(k==='search'){e.preventDefault();BFS.search.open()}
  else if(k==='ask'){e.preventDefault();const a=$('askbtn')||$('botfab');if(a)a.click()}});
 new MutationObserver(()=>paint()).observe(document.body,{attributes:true,attributeFilter:['data-tab','data-sport']});
 // a tab inside an NFL pane (Help's Waivers & trades, say) changes which section is lit
 addEventListener('hashchange',()=>setTimeout(paint,0));document.addEventListener('click',e=>{if(e.target.closest('.subtabs [data-sub]'))setTimeout(paint,60)})}
function bar(){
 const b=$('sportbar');if(!b)return;shell();
 b.innerHTML=ORDER.map(k=>`<a href="${k==='nfl'?'#s/nfl/news':k==='soccer'?`#s/${lastSoc()}/news`:`#s/${k}/${views(k)[0][0]}`}" data-sport="${k}" class="${st.sport===k||(k==='soccer'&&isSoc(st.sport))?'on':''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg><span>${k==='all'?'Home':E(SP[k].s||SP[k].n)}</span></a>`).join('')
  +`<a href="#community" data-sport="community" class="${st.sport==='community'?'on':''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON.comm}</svg><span>Community</span></a>`;
 paint()}
function paint(){
 const sp=st.sport,b=$('sportbar');if(b)b.querySelectorAll('[data-sport]').forEach(a=>{a.classList.toggle('on',a.dataset.sport===sp||(a.dataset.sport==='soccer'&&isSoc(sp)));if(a.dataset.sport==='soccer')a.setAttribute('href',`#s/${isSoc(sp)?sp:lastSoc()}/news`)});
 const on=b&&b.querySelector('.on');if(on&&on.scrollIntoView&&b.scrollWidth>b.clientWidth){const r=on.getBoundingClientRect(),R=b.getBoundingClientRect();if(r.left<R.left||r.right>R.right)b.scrollLeft+=r.left-R.left-R.width/2+r.width/2}
 const sn=$('subnav');if(sn){if(sp==='community'){sn.innerHTML='';sn.hidden=true}else{sn.hidden=false;const cs=curSec();
  const lead=isSoc(sp)?`<label class="snt snsel"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON.soccer}</svg><select aria-label="League" onchange="BFS.go(this.value,BFS.views(this.value).some(v=>v[0]===BFS.st.view)?BFS.st.view:'news')">${SOC.map(k=>`<option value="${k}"${k===sp?' selected':''}>${E(SP[k].n)}</option>`).join('')}</select></label>`
   :`<span class="snt"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[sp]||ICON.all}</svg>${E(sp==='all'?'All sports':SP[sp].s||SP[sp].n)}</span>`;
  const vs=views(sp),inF=vs.some(v=>v[3]&&v[0]===cs);
  // inside Fantasy: a back link to the sport and the fantasy sections; elsewhere: the sport's sections and one Fantasy link
  const items=inF?vs.filter(v=>v[3]):vs.filter(v=>!v[3]||v[0]==='fantasy');
  const head2=inF?`<a class="snt snback" href="${secHref(sp,vs[0])}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[sp]||ICON.soccer}</svg>${E(SP[sp].s||SP[sp].n)}</a><span class="snf">Fantasy</span>`:lead;
  sn.innerHTML=head2+items.map(v=>`<a href="${secHref(sp,v)}" class="${v[0]===cs?'on':''}">${E(inF?(v[0]==='fantasy'?'Rankings':v[1]):v[1])}</a>`).join('');
  const o=sn.querySelector('a.on');if(o&&sn.scrollWidth>sn.clientWidth){const r=o.getBoundingClientRect(),R=sn.getBoundingClientRect();if(r.left<R.left||r.right>R.right)sn.scrollLeft+=r.left-R.left-24}}}
 const tab=document.body.dataset.tab;document.body.dataset.nflx=sp==='nfl'&&['players','news','league','draft','help','learn'].includes(tab)?'1':'';
 const ab=$('appbar');if(ab){const k=sp==='play'&&tab==='hub'?'play':tab==='community'?'comm':(tab==='hub'&&st.view==='scores')||tab==='live'||(tab==='hub'&&['events','champs'].includes(st.view))?'scores':sp==='all'&&tab==='hub'&&st.view==='news'?'home':'';
  ab.querySelectorAll('[data-ab]').forEach(x=>x.classList.toggle('on',x.dataset.ab===k))}}
function go(sport,view){
 if(sport==='nfl')view={help:'fstart',league:'fleague',draft:'fdraft',learn:'flearn',fnews:'news'}[view]||view;   // old links keep working
 if(sport==='nfl'){const v=(SEC.nfl.find(x=>x[0]===view)||SEC.nfl[0]);if(v[2]&&v[2].includes('/')){location.hash=v[2];return}if(v[2]){st.sport='nfl';document.body.dataset.sport='nfl';ROUTING=true;try{showTab(v[2])}finally{ROUTING=false}setHash(v[2],false);paint();return}}
 openHub(sport,view)}
function openHub(sport,view,opt={}){
 view=OLDV[view]||view;if(sport==='boxing'&&view==='headlines')view='news';if(sport==='soccer')sport=lastSoc();if(isSoc(sport))lsS('bfs_soc',sport);
 const vs=views(sport);let v=vs.find(x=>x[0]===view);if(!v||v[2]){if(v&&v[2]){go(sport,view);return}v=vs[0];view=v[0]}
 st.sport=sport;st.view=view;document.body.dataset.sport=sport;
 if(document.body.dataset.tab!=='hub'){ROUTING=true;try{showTab('hub')}finally{ROUTING=false}}
 bar();
 const name=sport==='all'?'All sports':SP[sport].n;
 $('hubhead').innerHTML=`<h1 class="hubtl">${sport==='all'?'':`<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[sport]||ICON.soccer}</svg>`}${E(name)}<span>${E(v[1])}</span></h1>`;
 setHash(`s/${sport}/${view}`,false);clearTimeout(st.timer);const req=++st.req;
 const body=$('hubbody');
 // a refresh (live scores, "More", a filter) keeps the page where it is: no "Loading", no jump back to the top
 const keep=!!opt.keep&&body.children.length>0,y=window.scrollY;
 if(!keep){body.innerHTML='<div class="bload">Loading…</div>';body.classList.add('bfade')}
 const R=BFS.render[view]||(()=>'<p>Coming soon.</p>');
 Promise.resolve(R(sport,req)).then(h=>{if(req!==st.req)return;if(typeof h==='string'){if(keep)body.style.minHeight=body.offsetHeight+'px';body.innerHTML=h}
  if(keep){window.scrollTo(0,y);requestAnimationFrame(()=>{body.style.minHeight='';window.scrollTo(0,y)})}else{window.scrollTo({top:0});requestAnimationFrame(()=>body.classList.remove('bfade'));body.classList.remove('vin');void body.offsetWidth;body.classList.add('vin');clearTimeout(body._vt);body._vt=setTimeout(()=>body.classList.remove('vin'),1200)}})
  .catch(e=>{console.warn(e);if(req===st.req)body.innerHTML=`<div class="panel">Something went wrong loading this page. <button class="ghost" onclick="BFS.refresh()">Try again</button></div>`})}
function refresh(){openHub(st.sport,st.view,{keep:true})}
function ov(html,cls=''){let o=$('bfsov');if(!o){o=document.createElement('div');o.id='bfsov';o.className='bfsov';o.innerHTML='<div class="bfsovbox" role="dialog" aria-modal="true"><button type="button" class="bfsx" aria-label="Close">×</button><div id="bfsovc"></div></div>';document.body.appendChild(o);
  o.addEventListener('click',e=>{if(e.target===o||e.target.closest('.bfsx'))closeOv()});addEventListener('keydown',e=>{if(e.key==='Escape'&&!o.hidden)closeOv()})}
 o.className='bfsov '+cls;$('bfsovc').innerHTML=html;o.hidden=false;document.body.classList.add('noscroll');o.querySelector('.bfsovbox').scrollTop=0;o.scrollTop=0}
function hideOv(){const o=$('bfsov');if(!o||o.hidden)return false;o.hidden=true;document.body.classList.remove('noscroll');return true}
const OVR=/^(story|team|g|fighter|post|u|tag|dm|search|pl|p)(\/|$)/;
function closeOv(){if(hideOv()&&OVR.test(location.hash.slice(1))){if(document.body.dataset.tab==='hub')setHash(`s/${st.sport}/${st.view}`,false);else if(document.body.dataset.tab==='community')setHash('community',false);else setHash(document.body.dataset.tab||'',false)}}

// ------------------------------------------------------------------ router (called first by the page's own router)
function route(h){
 if(!OVR.test(h||''))hideOv();
 if(!h){if(st.sport==='nfl'&&document.body.dataset.tab&&document.body.dataset.tab!=='hub')return false;openHub('all','news');return true}
 const [k,a,b]=h.split('/');
 const inHub=()=>document.body.dataset.tab==='hub'||document.body.dataset.tab==='community';
 if(k==='s'&&(SP[a]||a==='all')){
  // back to the page already on screen (closing a story, a team or an article): keep it as it is, scrolled where it was
  const sp=a==='soccer'?lastSoc():a,vw=OLDV[b||'news']||b||'news';
  if(document.body.dataset.tab==='hub'&&st.sport===sp&&st.view===vw&&$('hubbody')&&$('hubbody').children.length){paint();return true}
  go(a,b||'news');return true}
 // one news feed per sport: the old NFL fantasy news page is the NFL news page, and a BFS NFL article opens over the
 // page you are on (or over NFL news when the link is opened on its own)
 if(k==='news'){if(!inHub())openHub('nfl','news');if(a==='a'&&b&&typeof openArticle==='function')openArticle(b,true);else setHash('s/nfl/news',false);return true}
 if(k==='story'){if(!inHub())openHub(st.sport==='nfl'||st.sport==='community'?'all':st.sport,'news');setHash(h,false);BFS.showStory(a);return true}
 if(k==='team'&&SP[a]){if(!inHub())openHub(a,'power');setHash(h,false);BFS.showTeam(a,b);return true}
 if(k==='g'&&SP[a]){if(!inHub())openHub(a==='nfl'?'all':a,a==='nfl'?'news':'scores');setHash(h,false);BFS.showGame(a,b);return true}
 if(k==='fighter'){if(!inHub())openHub('mma','rankings');setHash(h,false);BFS.showFighter(a);return true}
 if(k==='search'){if(!inHub())openHub('all','news');setHash(h,false);BFS.search.results(decodeURIComponent(h.slice(7)));return true}
 if(k!=='community'){st.sport='nfl';document.body.dataset.sport='nfl';bar()}
 return false}
// ---- facts for Ask BFS (its AI may only use numbers that are in these lines)
const SPW={epl:/premier league|\bepl\b|english football/i,laliga:/la ?liga|spanish football/i,bund:/bundesliga|german football/i,seriea:/serie a|italian football/i,ligue1:/ligue 1|french football/i,mls:/\bmls\b|major league soccer/i,wnba:/\bwnba\b|women'?s (pro )?basketball/i,nba:/\bnba\b|(?<!women'?s )basketball/i,nhl:/\bnhl\b|hockey/i,mlb:/\bmlb\b|baseball/i,ncaaf:/college football|\bcfb\b|\bncaaf\b|bowl game|playoff/i,ncaam:/college (basketball|hoops)|\bcbb\b|\bncaam\b|march madness/i,nfl:/\bnfl\b/i,mma:/\bufc\b|\bmma\b/i};
function prefetch(){TEAMS.concat(['mma','boxing','stories','leaders','nba_fantasy','nhl_fantasy','mlb_fantasy']).forEach(k=>data(k).catch(()=>{}))}
function aiFacts(q){const lo=' '+String(q||'').toLowerCase()+' ',out=[];const f=v=>v==null?'n/a':(v>0?'+':'')+(+v).toFixed(1);
 TEAMS.forEach(k=>{const D=st.D[k];if(!D)return;const T=D.teams,u=k==='nhl'||isSoc(k)?'goals':k==='mlb'?'runs':'points',pc0=p=>p==null?'n/a':Math.round(p*100)+'%';
  const hit=D.order.filter(t=>{const m=T[t],names=[m.n,m.s].filter(Boolean).map(x=>x.toLowerCase());return names.some(n=>n.length>3&&lo.includes(' '+n+' ')||lo.includes(' '+n+"'")||lo.includes(' '+n+'?')||lo.includes(' '+n+'.')||lo.includes(' '+n+','))}).slice(0,4);
  const line=t=>{const m=T[t];const nx=(D.next||[]).find(g=>g.h===t||g.a===t);let g='';
   if(isSoc(k)){if(nx&&nx.pH!=null){const home=nx.h===t,o=home?nx.a:nx.h;g=` Next match: ${home?'vs':'at'} ${(T[o]||{}).n||o}, BFS chances win ${pc0(home?nx.pH:nx.pA)}, draw ${pc0(nx.pD)}, loss ${pc0(home?nx.pA:nx.pH)}.`}
    const eu=!(D.model&&D.model.mls),R=D.rules||{};
    return `${SP[k].n} (${D.slabel}${D.state==='off'?', season over':''}): ${m.n}, ${m.pos?'position '+m.pos+', ':''}${m.pts} points from ${m.gp} matches (W-D-L ${m.rec}), goal difference ${m.gd>0?'+':''}${m.gd}, form ${m.form||'n/a'}, BFS Power rank ${m.rk} of ${D.order.length}, Power ${f(m.P)} goals vs an average team, projected final points ${m.xpts!=null?Math.round(m.xpts):'n/a'}, ${eu?`chance to win the league ${pc0(m.p1)}, top ${R.top} ${pc0(m.ptop)}, relegation ${pc0(m.prel)}`:`Supporters' Shield ${pc0(m.p1)}, playoffs ${pc0(m.ppo)}`}.${g}`}if(nx&&nx.p!=null){const home=nx.h===t,o=home?nx.a:nx.h,p=home?nx.p:1-nx.p;g=` Next game: ${home?'vs':'at'} ${(T[o]||{}).n||o}, BFS win chance ${Math.round(p*100)}%.`}
   return `${SP[k].n} (${D.slabel}${D.state==='off'?', season over':''}): ${m.n}, BFS Power rank ${m.rk} of ${D.order.length}, Power ${f(m.P)} ${u} vs an average team (offense ${f(m.off)}, defense ${f(m.def)}), record ${m.rec}, last 10 ${m.l10||'n/a'}, streak ${m.strk||'n/a'}, margin per game ${f(m.mov)}, schedule faced ${f(m.sos)}.${g}`};
  hit.forEach(t=>out.push(line(t)));
  if(!hit.length&&SPW[k]&&SPW[k].test(lo))out.push(`${SP[k].n} BFS Power Rankings (${D.slabel}): `+D.order.slice(0,10).map(t=>`${T[t].rk}. ${T[t].n} (${T[t].rec}, ${f(T[t].P)})`).join('; ')+(D.acc&&D.acc.all&&D.acc.all.n?`. BFS picked ${D.acc.all.right} of ${D.acc.all.n} games right this season.`:''))});
 // players in any sport: fantasy pools (NBA, NHL, MLB) and the leaders and award ladders (every sport)
 const nm=n=>{const w=String(n||'').toLowerCase();if(w.length<5)return false;if(lo.includes(' '+w+' ')||lo.includes(' '+w+"'")||lo.includes(' '+w+'?')||lo.includes(' '+w+'.')||lo.includes(' '+w+','))return true;const last=w.split(' ').slice(1).join(' ');return last.length>4&&new RegExp('[ ]'+last.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+"(?=[ ?.,']|$)").test(lo)};
 const M=st.D.mma;if(M){const F=Object.values(M.fighters||{}).filter(x=>x.n&&nm(x.n)).slice(0,3);
  F.forEach(x=>out.push(`UFC: ${x.n}, record ${x.rec||'n/a'}, BFS rating ${Math.round(x.elo)}, UFC record ${x.w}-${x.l}, ${x.wc||''}, last fight ${x.last||'n/a'}.`));
  if(!F.length&&SPW.mma.test(lo)&&(M.upcoming||[])[0]){const e=M.upcoming[0];out.push(`Next UFC event: ${e.name}. `+e.bouts.slice(0,5).map(b=>`${(M.fighters[b.a]||{}).n} vs ${(M.fighters[b.b]||{}).n}: BFS gives ${(M.fighters[b.a]||{}).n} ${Math.round((b.p||.5)*100)}%`).join('; '))}}
 let np=0;['nba','nhl','mlb'].forEach(k=>{const F=st.D[k+'_fantasy'];if(!F||np>=4)return;F.players.filter(p=>nm(p.n)).slice(0,3).forEach(p=>{np++;
  out.push(`${SP[k].n} player: ${p.n} (${p.tm||''}, ${(p.el&&p.el.length?p.el:[p.pos]).join('/')})${p.inj?', injury: '+String(p.inj).replace(/_/g,' ').toLowerCase():''}. Fantasy (ESPN default points): BFS projection ${(+p.fp||0).toFixed(1)} a game, season ${p.fp_s!=null?p.fp_s.toFixed(1):'n/a'}, last 15 days ${p.fp_l15!=null?p.fp_l15.toFixed(1):'n/a'}, ${p.gp||0} games, BFS value rank ${p.rk_p||'n/a'} (points) / ${p.rk_c||'n/a'} (categories), rostered ${p.own!=null?Math.round(p.own)+'%':'n/a'}. Season per game: ${Object.entries(p.season||{}).slice(0,10).map(([a,v])=>a+' '+(typeof v==='number'?(+v).toFixed(v<1&&v>0?3:1):v)).join(', ')}.`)})});
 const LD=st.D.leaders;if(LD&&LD.sports){const awq=/mvp|award|race|trophy|rookie|roy|dpoy|defensive player|sixth|most improved|hart|vezina|norris|calder|art ross|richard|golden boot|top scorer|heisman|cy young|player of the year|leader|leads|leading/i.test(lo);
  const AWS={ncaaf:/heisman|maxwell|biletnikoff/,mlb:/cy young|al mvp|nl mvp/,nhl:/hart|art ross|rocket richard|vezina|norris|calder/,ncaam:/naismith|wooden|college basketball player of the year/,epl:/golden boot/};
  Object.entries(LD.sports).forEach(([k,X])=>{const sw=SPW[k]&&SPW[k].test(lo)||AWS[k]&&AWS[k].test(lo);(X.awards||[]).forEach(a=>{const rows=a.rows||[],hit=rows.findIndex(r=>nm(r.n));
   if(hit>=0)out.push(`${(SP[k]||{}).n||k} ${a.n} (${a.season||''}${a.final?', final':''}): ${rows[hit].n} is No. ${hit+1}, ${rows[hit].line||''}, score ${rows[hit].dv}.`);
   if(awq&&sw){if(a.winners)out.push(`${(SP[k]||{}).n||k} ${a.n}: `+a.winners.map(w=>`${w.n}: ${w.w} (${w.tm})${w.line?', '+w.line:''}`).join('; '));
    else out.push(`${(SP[k]||{}).n||k} ${a.n} (${a.season||''}${a.final?', final':''}${a.won?', won by '+a.won.w:''}): `+rows.slice(0,5).map((r,i)=>`${i+1}. ${r.n} (${r.tm||''}) ${r.line||''}, ${a.score||'score'} ${r.dv}`).join('; ')+(a.acc?' '+a.acc:''))}});
   if(sw&&/leader|leads|leading|most |top /.test(lo))(X.cats||[]).slice(0,8).forEach(c=>out.push(`${(SP[k]||{}).n||k} leaders, ${c.n}: `+c.rows.slice(0,3).map((r,i)=>`${i+1}. ${r.n} (${r.tm||''}) ${r.dv||r.v}`).join('; ')));
   (X.cats||[]).forEach(c=>{const i=c.rows.findIndex(r=>nm(r.n));if(i>=0&&out.length<40)out.push(`${(SP[k]||{}).n||k} ${c.n}: ${c.rows[i].n} ranks ${i+1} (${c.rows[i].dv||c.rows[i].v}).`)})})}
 const S=st.D.stories;if(S&&S.stories){const words=lo.split(/[^a-z0-9']+/).filter(w=>w.length>3);const hits=S.stories.filter(s=>words.filter(w=>(s.title+' '+(s.dek||'')).toLowerCase().includes(w)).length>=2).slice(0,2);
  hits.forEach(s=>out.push(`BFS story (${(SP[s.sport]||{}).n||s.sport}, ${new Date(s.first||s.at).toDateString()}): "${s.title}". ${s.dek||''} ${(s.blocks||[]).filter(b=>b.p&&!b.x).slice(0,2).map(b=>b.p.replace(/\*\*/g,'')).join(' ')}`.slice(0,900)))}
 return out.join('\n')}
return {SP,ORDER,TEAMS,SOC,isSoc,lastSoc,bfsOdds3,odds3Bar,SEC,st,data,scoreboard,headlines,bfsOdds,gameCard,chip,logo,etDay,addDays,niceDay,bar,paint,go,openHub,refresh,ov,closeOv,route,render:{},pctS,tid,views,prefetch,aiFacts,ICON,
 showStory(){},showTeam(){},showGame(){},showFighter(){},search:{open(){},results(){}}};   // the show* functions are filled in by bfs_views.js, search by bfs_news.js
})();

window.BFS=BFS;
// the installable app: a service worker (offline copy of the last page and data) and an "Install BFS" button where the
// browser offers one; iPhones and iPads install from Safari's Share menu, so they get the steps instead
(()=>{if('serviceWorker' in navigator&&location.protocol==='https:')addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(e=>console.warn('BFS app',e)));
 let ask=null;const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 const ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 function place(){if(standalone()||document.getElementById('instapp'))return;const f=document.querySelector('.foot .fin');if(!f||(!ask&&!ios))return;
  const d=document.createElement('div');d.id='instapp';d.className='instapp';d.innerHTML='<b>Get the BFS app</b><p>Install BFS on your home screen: it opens full screen, and still shows the last scores you saw when you are offline.</p><button type="button" class="btn">Install BFS</button>';
  f.prepend(d);d.querySelector('button').onclick=async()=>{if(ask){ask.prompt();try{await ask.userChoice}catch(e){}ask=null;d.remove()}
   else BFS.ov('<h2>Install BFS on your iPhone or iPad</h2><ol class="insto"><li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (the square with an arrow).</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol><p class="bmut">BFS then opens from its own icon, full screen.</p>')}}
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;place()});addEventListener('appinstalled',()=>{const d=document.getElementById('instapp');if(d)d.remove()});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(place,500));else setTimeout(place,500)})();
