/* BFS fantasy for the NBA, NHL and MLB (the NFL has its own tools): Start / Sit, Waivers, Trades, Draft (board and a mock
   draft against AI teams), My League (ESPN and Sleeper import, or paste a roster) and Learn. Every number comes from
   data/<sport>_fantasy.json (BFS's tested projections, ESPN's rostered % and ADP) and data/<sport>.json (each team's
   remaining schedule and defense). The rankings page itself is B.render.fantasy in bfs_views.js. */
(()=>{
const B=BFS,SP=B.SP,E=BFSC.esc,st=B.st,$=id=>document.getElementById(id);
const f1=(v,d=1)=>v==null||!isFinite(v)?'–':(+v).toFixed(d),sg=(v,d=1)=>v==null?'–':(v>0?'+':'')+(+v).toFixed(d);
const hs=(s,id)=>`https://a.espncdn.com/i/headshots/${SP[s].hs}/players/full/${id}.png`;
const face=(src,n)=>`<span class="bface"><img src="${E(src)}" alt="" loading="lazy" onerror="this.remove()"><i>${E((n||'?').split(' ').map(x=>x[0]).slice(0,2).join(''))}</i></span>`;
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v));if(window.__accDirty)window.__accDirty(k)}catch(e){return null}};
const UNIT={nba:'fantasy points',nhl:'fantasy points',mlb:'fantasy points'};
const GL={nba:{all:'Players'},nhl:{sk:'Skaters',g:'Goalies'},mlb:{bat:'Hitters',pit:'Pitchers'}};
const T0=Date.UTC(2000,0,1)/864e5,nowT=()=>Date.now()/864e5-T0;

async function load(sport){const [F,D]=await Promise.all([B.data(sport+'_fantasy'),B.data(sport)]);if(!F)return null;
 // games each team plays in the next 7 days, and the average defense it faces (from BFS's schedule and team ratings)
 const t0=nowT(),wk={},opp={};((D&&D.rest)||[]).forEach(([t,h,a,post])=>{if(post||t<t0-.2||t>t0+7)return;[[h,a],[a,h]].forEach(([x,o])=>{wk[x]=(wk[x]||0)+1;(opp[x]=opp[x]||[]).push(o)})});
 const T=(D&&D.teams)||{},od=id=>{const L=opp[id]||[];if(!L.length)return null;return L.reduce((s,o)=>s+((T[o]||{}).def||0),0)/L.length};
 const P=F.players.map(p=>Object.assign({},p,{wk:wk[p.tid]||0,od:od(p.tid),wkp:(p.fp||0)*(wk[p.tid]||0),trend:p.fp_l15!=null&&p.fp_s!=null?p.fp_l15-p.fp_s:null}));
 return {F,D,P,by:Object.fromEntries(P.map(p=>[String(p.id),p])),inS:F.mode==='in',grps:[...new Set(P.map(p=>p.grp))]}}
const injT=p=>p.inj?`<i class="binj" title="${E(p.inj)}">${E(String(p.inj).replace(/_/g,' ').slice(0,3).toUpperCase())}</i>`:'';
const who=(s,p,sub)=>`<td class="bpl">${face(hs(s,p.id),p.n)}<span><a href="#pl/${s}/${E(p.id)}">${E(p.n)}</a> ${injT(p)}<small class="bmut">${E(p.tm||'')} ${E((p.el&&p.el.length?p.el:[p.pos]).join(', '))}${sub?' · '+sub:''}</small></span></td>`;
const offseason=(X,s,what)=>!X.inS?`<div class="bxnote">The ${E(SP[s].n)} season has not started: ${what} come back when games are on. Until then, the Draft board and the mock draft use BFS's ${E(X.F.label||'projections')}.</div>`:'';
const grpPills=(X,s,key)=>X.grps.length>1?`<div class="pills btog">${X.grps.map(g=>`<button type="button" class="${(st[key]||X.grps[0])===g?'on':''}" onclick="BFS.st['${key}']='${g}';BFS.refresh()">${E((GL[s]||{})[g]||g)}</button>`).join('')}</div>`:'';
const head=(t,sub)=>`<div class="bday"><h2>${t}</h2>${sub?`<span class="bmut">${sub}</span>`:''}</div>`;
function picker(id,X,s,ph){return `<div class="gpin fpick"><input id="${id}" placeholder="${E(ph)}" autocomplete="off"><div class="gpac" id="${id}_ac"></div></div>`}
function wirePicker(id,X,onPick){setTimeout(()=>{const q=$(id),ac=$(id+'_ac');if(!q)return;q.oninput=()=>{const v=q.value.toLowerCase().trim();ac.innerHTML=v.length<2?'':X.P.filter(p=>p.n.toLowerCase().includes(v)).slice(0,7).map(p=>`<button type="button" data-id="${E(p.id)}">${E(p.n)} <small>${E(p.tm||'')} ${E(p.pos||'')}</small></button>`).join('');
 ac.querySelectorAll('[data-id]').forEach(b=>b.onclick=()=>{q.value='';ac.innerHTML='';onPick(X.by[b.dataset.id])})}},0)}

// ---------------------------------------------------------------- my roster (from My League, or picked by hand)
const rosterKey=s=>'bfs_lg_'+s;
function myRoster(s,X){const L=LS(rosterKey(s));if(!L||!L.ids)return [];return L.ids.map(id=>X.by[String(id)]).filter(Boolean)}

// ---------------------------------------------------------------- Start / Sit
B.render.fstart=async sport=>{const X=await load(sport);if(!X)return '<div class="panel">Fantasy data is not available right now.</div>';
 const g=st.fsg||X.grps[0],mine=myRoster(sport,X),cmp=(st.fcmp&&st.fcmp[sport])||[];
 const L=X.P.filter(p=>p.grp===g&&p.wk>0&&!/OUT|INJURY_RESERVE|SUSPENSION/.test(p.inj||'')).sort((a,b)=>b.wkp-a.wkp).slice(0,60);
 const why=p=>{const r=[];if(p.wk>=4)r.push(`${p.wk} games`);else if(p.wk<=2)r.push(`only ${p.wk} game${p.wk===1?'':'s'}`);if(p.trend!=null&&Math.abs(p.trend)>=(sport==='nba'?3:.5))r.push(p.trend>0?'hot lately':'cold lately');if(p.od!=null&&Math.abs(p.od)>=(sport==='nba'?1.5:.15))r.push(p.od<0?'soft defenses':'tough defenses');if(p.inj)r.push(String(p.inj).replace(/_/g,' ').toLowerCase());return r.join(' · ')};
 const rank=ps=>ps.slice().sort((a,b)=>b.wkp-a.wkp);
 const cmpHtml=cmp.length?`<div class="fcmp">${rank(cmp.map(id=>X.by[id]).filter(Boolean)).map((p,i)=>`<div class="fcmpc${i===0?' win':''}">${face(hs(sport,p.id),p.n)}<b>${E(p.n)}</b><small>${E(p.tm||'')} · ${p.wk} game${p.wk===1?'':'s'} this week</small><span class="fcv">${f1(p.wkp,1)}</span><small>projected this week (${f1(p.fp)} a game)</small><small class="bmut">${E(why(p))||'&nbsp;'}</small><button class="ghost" type="button" data-fcx="${E(p.id)}">Remove</button>${i===0?'<em>Start</em>':''}</div>`).join('')}</div>`:'<p class="bmut">Add two or more players to compare them for this week.</p>';
 setTimeout(()=>{document.querySelectorAll('[data-fcx]').forEach(b=>b.onclick=()=>{st.fcmp[sport]=cmp.filter(x=>x!==b.dataset.fcx);B.refresh()})},0);
 wirePicker('fcq',X,p=>{st.fcmp=st.fcmp||{};const c=(st.fcmp[sport]||[]).filter(x=>x!==String(p.id));c.push(String(p.id));st.fcmp[sport]=c.slice(-5);B.refresh()});
 return `${offseason(X,sport,'weekly start / sit calls')}${head(`${E(SP[sport].n)} Start / Sit`,'This week = the next 7 days. Projection = BFS fantasy points a game × games scheduled.')}
 <div class="panel"><h3>Who should I start?</h3>${picker('fcq',X,sport,'Add a player to compare')}${cmpHtml}${mine.length?`<p class="bmut">Your roster (from My League), best this week first: ${rank(mine).slice(0,12).map(p=>`<a href="#pl/${sport}/${E(p.id)}">${E(p.n)}</a> ${f1(p.wkp,0)}`).join(' · ')}</p>`:''}</div>
 ${grpPills(X,sport,'fsg')}
 <div class="btw"><table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th>This week</th><th class="hm">Games</th><th class="hm">Per game</th><th class="hm" title="Last 15 days minus season average">Trend</th><th class="hm" title="Average BFS defense rating of this week's opponents (negative = softer)">Opp. D</th><th class="hm">Own</th></tr></thead>
 <tbody>${L.map((p,i)=>`<tr><td class="bxr">${i+1}</td>${who(sport,p,why(p))}<td class="bpw">${f1(p.wkp,1)}</td><td class="hm">${p.wk}</td><td class="hm">${f1(p.fp)}</td><td class="hm ${p.trend>0?'bxw':p.trend<0?'bxl':''}">${sg(p.trend)}</td><td class="hm">${sg(p.od,2)}</td><td class="hm">${p.own!=null?Math.round(p.own)+'%':''}</td></tr>`).join('')||'<tr><td colspan="8">No games scheduled in the next 7 days.</td></tr>'}</tbody></table></div>`};

// ---------------------------------------------------------------- Waivers
B.render.fwaiver=async sport=>{const X=await load(sport);if(!X)return '<div class="panel">Fantasy data is not available right now.</div>';
 const g=st.fwg||X.grps[0],cut=st.fwcut||50,tab=st.fwt||'best',mine=new Set(myRoster(sport,X).map(p=>String(p.id)));
 let L=X.P.filter(p=>p.grp===g&&(p.own==null||p.own<=cut)&&!mine.has(String(p.id))&&!/OUT|INJURY_RESERVE|SUSPENSION/.test(p.inj||''));
 const key={best:p=>p.ros!=null?p.ros:p.fp,hot:p=>p.trend==null?-99:p.trend,stream:p=>p.wkp,cat:p=>Math.max(...Object.values(p.z||{0:0}).map(Number))}[tab];
 L=L.sort((a,b)=>key(b)-key(a)).slice(0,50);
 const topCat=p=>{const z=Object.entries(p.z||{}).sort((a,b)=>b[1]-a[1])[0];return z?`${z[0]} ${sg(z[1],1)}`:''};
 setTimeout(()=>{document.querySelectorAll('[data-fwt]').forEach(b=>b.onclick=()=>{st.fwt=b.dataset.fwt;B.refresh()});const c=$('fwcut');if(c)c.onchange=()=>{st.fwcut=+c.value;B.refresh()}},0);
 return `${offseason(X,sport,'waiver pickups')}${head(`${E(SP[sport].n)} Waivers`,`Players rostered in ${cut}% of ESPN leagues or fewer${mine.size?', minus your roster':''}`)}
 <div class="pills btog">${[['best','Best available'],['hot','Hot lately'],['stream','Streamers this week'],['cat','Category specialists']].map(([k,n])=>`<button type="button" data-fwt="${k}" class="${tab===k?'on':''}">${n}</button>`).join('')}<select id="fwcut" class="lbsel">${[10,25,50,75].map(v=>`<option value="${v}"${v===cut?' selected':''}>≤ ${v}% rostered</option>`).join('')}</select></div>${grpPills(X,sport,'fwg')}
 <p class="bmut">${{best:'Ranked by BFS rest-of-season points (projection × games left).',hot:'Ranked by the last 15 days against the season average: who is playing above their norm right now.',stream:'Ranked by points projected for the next 7 days: the most games and the best per-game projection.',cat:'Ranked by each player\'s best single category (z-score against rostered players), for category leagues.'}[tab]}</p>
 <div class="btw"><table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th>${tab==='hot'?'Trend':tab==='stream'?'This week':tab==='cat'?'Best category':'Rest of season'}</th><th class="hm">Per game</th><th class="hm">Games left</th><th class="hm">Own</th></tr></thead>
 <tbody>${L.map((p,i)=>`<tr><td class="bxr">${i+1}</td>${who(sport,p)}<td class="bpw">${tab==='hot'?sg(p.trend):tab==='stream'?`${f1(p.wkp,0)} <small class="bmut">(${p.wk} g)</small>`:tab==='cat'?E(topCat(p)):f1(p.ros,0)}</td><td class="hm">${f1(p.fp)}</td><td class="hm">${p.left??''}</td><td class="hm">${p.own!=null?Math.round(p.own)+'%':''}</td></tr>`).join('')||'<tr><td colspan="6">Nobody fits these filters.</td></tr>'}</tbody></table></div>`};

// ---------------------------------------------------------------- Trades
B.render.ftrade=async sport=>{const X=await load(sport);if(!X)return '<div class="panel">Fantasy data is not available right now.</div>';
 const T=(st.ftr&&st.ftr[sport])||{give:[],get:[]};st.ftr=st.ftr||{};st.ftr[sport]=T;
 const val=p=>p.ros!=null?p.ros:(p.fp||0)*(p.left||0);
 const side=k=>T[k].map(id=>X.by[id]).filter(Boolean);
 const sum=L=>L.reduce((s,p)=>s+val(p),0),zsum=(L,c)=>L.reduce((s,p)=>s+((p.z||{})[c]||0),0);
 const G=side('give'),R=side('get'),vg=sum(G),vr=sum(R),cats=[...new Set([...G,...R].flatMap(p=>Object.keys(p.z||{})))];
 let verdict='';if(G.length&&R.length){const d=(vr-vg)/Math.max(vg,vr,1);verdict=Math.abs(d)<.08?['Fair trade','Within 8% on rest-of-season points.','fair']:d>0?['You win this one',`You get ${Math.round(d*100)}% more rest-of-season points.`,'win']:['You lose this one',`You give up ${Math.round(-d*100)}% more than you get.`,'lose'];
  const roster=Math.abs(G.length-R.length);if(roster)verdict[1]+=` Note: ${G.length>R.length?'you get':'you give'} ${roster} fewer player${roster>1?'s':''}, so ${G.length>R.length?'a free roster spot to fill from waivers':'you will need to drop someone'}.`}
 const list=(k,L)=>L.map(p=>`<div class="ftp">${face(hs(sport,p.id),p.n)}<span><b>${E(p.n)}</b><small>${E(p.tm||'')} · ${f1(p.fp)}/g · ${f1(val(p),0)} rest of season</small></span><button class="ghost" type="button" data-ftx="${k}:${E(p.id)}">×</button></div>`).join('')||'<p class="bmut">Add players.</p>';
 wirePicker('ftg',X,p=>{T.give=T.give.filter(x=>x!==String(p.id)).concat(String(p.id));B.refresh()});wirePicker('ftr',X,p=>{T.get=T.get.filter(x=>x!==String(p.id)).concat(String(p.id));B.refresh()});
 setTimeout(()=>document.querySelectorAll('[data-ftx]').forEach(b=>b.onclick=()=>{const [k,id]=b.dataset.ftx.split(':');T[k]=T[k].filter(x=>x!==id);B.refresh()}),0);
 const top=X.P.slice().sort((a,b)=>val(b)-val(a)).slice(0,100);
 return `${offseason(X,sport,'trade values')}${head(`${E(SP[sport].n)} Trade Analyzer`,'Rest-of-season value = BFS points a game × games left; categories in z-scores')}
 <div class="ftr"><div class="panel"><h3>You give</h3>${picker('ftg',X,sport,'Add a player you give')}${list('give',G)}<b class="ftv">${f1(vg,0)}</b></div><div class="panel"><h3>You get</h3>${picker('ftr',X,sport,'Add a player you get')}${list('get',R)}<b class="ftv">${f1(vr,0)}</b></div></div>
 ${verdict?`<div class="fverd ${verdict[2]}"><b>${verdict[0]}</b><span>${verdict[1]}</span></div>`:''}
 ${verdict&&cats.length?`<div class="btw"><table class="bxt"><thead><tr><th>Category</th><th>You give</th><th>You get</th><th>Change</th></tr></thead><tbody>${cats.map(c=>{const a=zsum(G,c),b=zsum(R,c);return `<tr><td>${E(c)}</td><td>${sg(a)}</td><td>${sg(b)}</td><td class="${b-a>0?'bxw':b-a<0?'bxl':''}">${sg(b-a)}</td></tr>`}).join('')}</tbody></table></div><p class="bmut">For category leagues: the sum of each side's z-scores per category (how far above an average rostered player).</p>`:''}
 <h3>Trade value chart</h3><div class="btw"><table class="bxt bfan"><thead><tr><th>#</th><th>Player</th><th>Value</th><th class="hm">Per game</th><th class="hm">Games left</th></tr></thead><tbody>${top.map((p,i)=>`<tr><td class="bxr">${i+1}</td>${who(sport,p)}<td class="bpw">${f1(val(p),0)}</td><td class="hm">${f1(p.fp)}</td><td class="hm">${p.left??''}</td></tr>`).join('')}</tbody></table></div>`};

// ---------------------------------------------------------------- Draft: the board and a mock draft against AI teams
B.render.fdraft=async sport=>{const X=await load(sport);if(!X)return '<div class="panel">Fantasy data is not available right now.</div>';
 const val=p=>p.ros!=null?p.ros:p.fp||0,M=st.mock&&st.mock.s===sport?st.mock:null;
 const pool=X.P.filter(p=>p.adp!=null||p.ros!=null).sort((a,b)=>val(b)-val(a)).slice(0,300).map((p,i)=>Object.assign(p,{brk:i+1}));
 if(M)return mockView(sport,X,M,pool,val);
 const board=pool.slice(0,200).map(p=>Object.assign({},p,{gap:p.adp!=null?p.adp-p.brk:null}));
 const steals=board.filter(p=>p.gap!=null&&p.gap>=15).sort((a,b)=>b.gap-a.gap).slice(0,8),reaches=board.filter(p=>p.gap!=null&&p.gap<=-15).sort((a,b)=>a.gap-b.gap).slice(0,8);
 const chip=(p,cls)=>`<a class="fchip ${cls}" href="#pl/${sport}/${E(p.id)}"><b>${E(p.n)}</b><small>BFS ${p.brk} · ADP ${Math.round(p.adp)}</small></a>`;
 return `${head(`${E(SP[sport].n)} Draft`,X.inS?'Rest-of-season board (for leagues drafting now or re-drafting)':'Next season\'s board')}
 <div class="panel fmockset"><h3>Mock draft</h3><p class="bmut">Draft against AI teams that pick from ESPN's average draft position with a little randomness, the way real drafters do. BFS grades your team at the end.</p>
 <label>Teams <select id="mkt">${[8,10,12,14].map(n=>`<option${n===10?' selected':''}>${n}</option>`).join('')}</select></label> <label>Your pick <select id="mks">${Array.from({length:14},(_,i)=>`<option${i===4?' selected':''}>${i+1}</option>`).join('')}</select></label> <label>Rounds <select id="mkr">${[8,10,13,15].map(n=>`<option${n===13?' selected':''}>${n}</option>`).join('')}</select></label>
 <button class="btn" type="button" onclick="BFSF.mockStart('${sport}')">Start the mock draft</button></div>
 <div class="bgrid2"><div class="panel"><h3>Steals (BFS likes them more than ADP)</h3><div class="fchips">${steals.map(p=>chip(p,'st')).join('')||'<p class="bmut">None by 15+ spots.</p>'}</div></div><div class="panel"><h3>Reaches (drafted earlier than BFS would)</h3><div class="fchips">${reaches.map(p=>chip(p,'re')).join('')||'<p class="bmut">None by 15+ spots.</p>'}</div></div></div>
 <div class="btw"><table class="bxt bfan"><thead><tr><th>BFS</th><th>Player</th><th>ADP</th><th>Value</th><th class="hm">Per game</th></tr></thead><tbody>${board.map(p=>`<tr><td class="bxr">${p.brk}</td>${who(sport,p)}<td class="${p.gap>=15?'bxw':p.gap<=-15?'bxl':''}">${p.adp!=null?Math.round(p.adp):'–'}</td><td class="bpw">${f1(val(p),0)}</td><td class="hm">${f1(p.fp)}</td></tr>`).join('')}</tbody></table></div>`};
function mockView(sport,X,M,pool,val){const taken=new Set(M.picks.map(x=>x.id)),avail=pool.filter(p=>!taken.has(String(p.id)));
 const n=M.n,me=M.slot,R=M.r,total=n*R,pickNo=M.picks.length,done=pickNo>=total;
 const team=i=>M.picks.filter(x=>x.t===i).map(x=>X.by[x.id]).filter(Boolean);
 const onClock=k=>{const r=Math.floor(k/n),i=k%n;return r%2===0?i:n-1-i};
 if(done){const tot=Array.from({length:n},(_,i)=>team(i).reduce((s,p)=>s+val(p),0)),mine=tot[me],rk=tot.filter(v=>v>mine).length+1,grade=rk===1?'A+':rk<=Math.ceil(n*.2)?'A':rk<=Math.ceil(n*.4)?'B':rk<=Math.ceil(n*.6)?'C':rk<=Math.ceil(n*.8)?'D':'F';
  return `${head('Mock draft: your grade','By BFS rest-of-season value')}<div class="fgrade"><b>${grade}</b><span>Your team projects ${ord(rk)} of ${n} (${f1(mine,0)} points).</span></div>
  <div class="btw"><table class="bxt"><thead><tr><th>Rd</th><th>Your pick</th><th>Value</th></tr></thead><tbody>${team(me).map((p,i)=>`<tr><td>${i+1}</td><td><a href="#pl/${sport}/${E(p.id)}">${E(p.n)}</a> <small class="bmut">${E(p.tm||'')} ${E(p.pos||'')}</small></td><td>${f1(val(p),0)}</td></tr>`).join('')}</tbody></table></div>
  <div class="pgbtns"><button class="btn" type="button" onclick="BFSF.mockStart('${sport}',true)">Draft again</button><button class="ghost" type="button" onclick="BFS.st.mock=null;BFS.refresh()">Back to the board</button></div>`}
 const mineNow=onClock(pickNo)===me;
 return `${head(`Mock draft: pick ${pickNo+1} of ${total}`,mineNow?'You are on the clock':'')}
 <div class="fmockgrid"><div><h3>Best available</h3><div class="btw"><table class="bxt bfan"><tbody>${avail.slice(0,40).map(p=>`<tr><td class="bxr">${p.brk}</td>${who(sport,p,`ADP ${p.adp!=null?Math.round(p.adp):'–'}`)}<td class="bpw">${f1(val(p),0)}</td><td><button class="btn" type="button" data-mk="${E(p.id)}"${mineNow?'':' disabled'}>Draft</button></td></tr>`).join('')}</tbody></table></div></div>
 <div><h3>Your team</h3><ol class="fmine">${team(me).map(p=>`<li>${E(p.n)} <small class="bmut">${E(p.pos||'')}</small></li>`).join('')||'<li class="bmut">No picks yet</li>'}</ol><h3>Last picks</h3><ol class="fmine">${M.picks.slice(-8).reverse().map(x=>{const p=X.by[x.id];return `<li>${x.t===me?'<b>You</b>':'Team '+(x.t+1)}: ${E(p?p.n:'?')}</li>`}).join('')}</ol></div></div>
 <button class="ghost" type="button" onclick="BFS.st.mock=null;BFS.refresh()">Quit the mock</button>`}
const ord=n=>n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th');
async function aiRun(sport){const M=st.mock;if(!M)return;const X=await load(sport);const val=p=>p.ros!=null?p.ros:p.fp||0;
 const pool=X.P.filter(p=>p.adp!=null||p.ros!=null).sort((a,b)=>val(b)-val(a)).slice(0,300);
 const total=M.n*M.r,onClock=k=>{const r=Math.floor(k/M.n),i=k%M.n;return r%2===0?i:M.n-1-i};
 while(M.picks.length<total&&onClock(M.picks.length)!==M.slot){const taken=new Set(M.picks.map(x=>x.id));
  // an AI drafter: ESPN ADP (or BFS rank) plus noise, choosing among the top few still on the board
  const av=pool.filter(p=>!taken.has(String(p.id))).map(p=>({p,k:(p.adp!=null?p.adp:300)+(Math.random()*2-1)*6})).sort((a,b)=>a.k-b.k);
  M.picks.push({t:onClock(M.picks.length),id:String(av[0].p.id)})}
 B.refresh()}
window.BFSF={mockStart(sport,again){const n=again&&st.mock?st.mock.n:+(($('mkt')||{}).value||10),slot=again&&st.mock?st.mock.slot:Math.min(n,+(($('mks')||{}).value||5))-1,r=again&&st.mock?st.mock.r:+(($('mkr')||{}).value||13);
 st.mock={s:sport,n,slot,r,picks:[]};aiRun(sport)}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-mk]');if(!b||!st.mock)return;st.mock.picks.push({t:st.mock.slot,id:b.dataset.mk});aiRun(st.mock.s)});

// ---------------------------------------------------------------- My League: ESPN, Sleeper (NBA) or a pasted roster
const ESPNG={nba:'fba',nhl:'fhl',mlb:'flb'};
B.render.fleague=async sport=>{const X=await load(sport);if(!X)return '<div class="panel">Fantasy data is not available right now.</div>';
 const L=LS(rosterKey(sport)),mine=myRoster(sport,X);
 const lineup=mine.slice().sort((a,b)=>b.wkp-a.wkp);
 const worst=mine.slice().sort((a,b)=>(a.ros||0)-(b.ros||0))[0];
 const adds=worst?X.P.filter(p=>p.grp===worst.grp&&(p.own==null||p.own<50)&&!mine.includes(p)&&(p.ros||0)>(worst.ros||0)).sort((a,b)=>(b.ros||0)-(a.ros||0)).slice(0,5):[];
 setTimeout(()=>{const f=$('flform');if(f)f.onsubmit=async ev=>{ev.preventDefault();const site=$('flsite').value,v=$('flid').value.trim(),msg=$('flmsg');msg.textContent='Loading…';
  try{const ids=site==='espn'?await espnRoster(sport,v,$('flteam').value.trim()):site==='sleeper'?await sleeperRoster(sport,v,X):pasted(v,X);
   if(!ids.length)throw new Error('No players found.');LS(rosterKey(sport),{site,src:site==='paste'?'':v,ids,at:Date.now()});B.refresh()}catch(err){msg.textContent=err.message||'That did not load.'}};
  const c=$('flclear');if(c)c.onclick=()=>{LS(rosterKey(sport),null);B.refresh()}},0);
 return `${head(`${E(SP[sport].n)} My League`,mine.length?`${mine.length} players from ${L.site==='espn'?'your ESPN league':L.site==='sleeper'?'Sleeper':'your list'}`:'Link your league to get your lineup, pickups and trade ideas')}
 <form class="panel" id="flform"><h3>${mine.length?'Change your league':'Link your league'}</h3><div class="flrow"><select id="flsite"><option value="espn">ESPN (league ID)</option>${sport==='nba'?'<option value="sleeper">Sleeper (username)</option>':''}<option value="paste">Yahoo or anything else (paste your roster)</option></select>
 <input id="flid" placeholder="ESPN league ID, Sleeper username, or paste player names"><input id="flteam" placeholder="Your team name (ESPN, optional)"><button class="btn" type="submit">Load</button></div>
 <p class="bmut" id="flmsg">ESPN: the number after leagueId= in your league's address (public leagues). Yahoo: open your team page, copy the roster and paste it here; BFS matches the names.</p>${mine.length?'<button class="ghost" type="button" id="flclear">Unlink</button>':''}</form>
 ${mine.length?`<div class="bgrid2"><div class="panel"><h3>Your best lineup this week</h3><ol class="fmine">${lineup.map(p=>`<li><a href="#pl/${sport}/${E(p.id)}">${E(p.n)}</a> <small class="bmut">${E(p.pos||'')} · ${p.wk} g · ${f1(p.wkp,0)} pts${p.inj?' · '+E(String(p.inj).replace(/_/g,' ').toLowerCase()):''}</small></li>`).join('')}</ol><p class="bmut">Sorted by points projected for the next 7 days. Start from the top, filling your positions.</p></div>
 <div class="panel"><h3>Pickups for your team</h3>${worst?`<p class="bmut">Your lowest rest-of-season value: <b>${E(worst.n)}</b> (${f1(worst.ros,0)}). These free agents project higher:</p><ol class="fmine">${adds.map(p=>`<li><a href="#pl/${sport}/${E(p.id)}">${E(p.n)}</a> <small class="bmut">${E(p.tm||'')} · ${f1(p.ros,0)} · ${Math.round(p.own||0)}% rostered</small></li>`).join('')||'<li class="bmut">No clear upgrade on waivers right now.</li>'}</ol>`:''}<p><a href="#s/${sport}/fwaiver">All waiver targets →</a> · <a href="#s/${sport}/ftrade">Trade analyzer →</a></p></div></div>`:''}`};
async function espnRoster(sport,id,team){const m=String(id).match(/\d{4,}/);if(!m)throw new Error('Paste your ESPN league ID (the number after leagueId=).');
 const F=await B.data(sport+'_fantasy'),yr=F.season;
 const r=await fetch(`https://lm-api-reads.fantasy.espn.com/apis/v3/games/${ESPNG[sport]}/seasons/${yr}/segments/0/leagues/${m[0]}?view=mTeam&view=mRoster`);if(!r.ok)throw new Error(r.status===401?'That league is private. In ESPN, set it to public (League settings) or paste your roster instead.':'ESPN did not return that league.');
 const d=await r.json(),T=d.teams||[];let t=T[0];if(team){const q=team.toLowerCase();t=T.find(x=>((x.name||'')+' '+(x.location||'')+' '+(x.nickname||'')+' '+(x.abbrev||'')).toLowerCase().includes(q))||t}
 if(T.length>1&&!team)throw new Error(`Found ${T.length} teams: ${T.map(x=>x.name||((x.location||'')+' '+(x.nickname||''))).join(', ')}. Type your team name too.`);
 return ((t.roster||{}).entries||[]).map(e=>String(e.playerId))}
async function sleeperRoster(sport,user,X){const u=await fetch(`https://api.sleeper.app/v1/user/${encodeURIComponent(user)}`).then(r=>r.json());if(!u||!u.user_id)throw new Error('No Sleeper user by that name.');
 const yr=new Date().getMonth()>=8?new Date().getFullYear():new Date().getFullYear()-1;const lg=await fetch(`https://api.sleeper.app/v1/user/${u.user_id}/leagues/nba/${yr}`).then(r=>r.json());if(!lg||!lg.length)throw new Error('No Sleeper NBA league this season.');
 const ros=await fetch(`https://api.sleeper.app/v1/league/${lg[0].league_id}/rosters`).then(r=>r.json());const mine=(ros||[]).find(r=>r.owner_id===u.user_id);if(!mine)throw new Error('Could not find your roster.');
 const PL=await fetch('https://api.sleeper.app/v1/players/nba').then(r=>r.json());return byNames((mine.players||[]).map(id=>PL[id]&&PL[id].full_name).filter(Boolean),X)}
const nn=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z ]/g,'').replace(/\b(jr|sr|ii|iii|iv)\b/g,'').replace(/\s+/g,' ').trim();
function byNames(names,X){const idx={};X.P.forEach(p=>{idx[nn(p.n)]=p});return names.map(n=>idx[nn(n)]).filter(Boolean).map(p=>String(p.id))}
function pasted(text,X){const idx=X.P.map(p=>[nn(p.n),p]);const t=' '+nn(text.replace(/\n/g,' '))+' ';return idx.filter(([k])=>k.length>4&&t.includes(' '+k+' ')).map(([,p])=>String(p.id)).slice(0,30)}

// ---------------------------------------------------------------- Learn
B.render.flearn=async sport=>{const F=await B.data(sport+'_fantasy');if(!F)return '<div class="panel">Fantasy data is not available right now.</div>';
 const R=(F.model||{}).rmse_test||{};const rows=Object.entries(R);
 return `${head(`How BFS ${E(SP[sport].n)} fantasy works`,'')}
 <div class="panel"><h3>The projection</h3><p>BFS projects each player's fantasy points per game from his season so far, his last 15 days and last season, weighted by how much each one has predicted the rest of a season in past years. Early in a season last year matters more; by midseason this year's numbers carry most of the weight. Points use ESPN's default ${E(SP[sport].n)} scoring.</p>
 ${rows.length?`<p>Tested on ${(F.model.players_tested||0).toLocaleString()} player-seasons the model never saw (average miss per game, lower is better):</p><div class="btw"><table class="bxt"><thead><tr><th>Method</th><th>Average miss (fantasy points a game)</th></tr></thead><tbody>${rows.sort((a,b)=>a[1]-b[1]).map(([k,v])=>`<tr class="${k==='BFS'?'bxme':''}"><td>${E(k==='BFS'?'BFS projection':'Use '+k)}</td><td>${(+v).toFixed(3)}</td></tr>`).join('')}</tbody></table></div>`:'<p class="bmut">The model\'s test results appear here once the season starts.</p>'}</div>
 <div class="panel"><h3>The tools</h3><ul><li><b>Rankings:</b> points a game, season, last 15 days and ESPN's projection side by side; category leagues get z-scores (how far above an average rostered player in each stat).</li>
 <li><b>Start / Sit:</b> points a game × games in the next 7 days, with each opponent's BFS defense rating.</li><li><b>Waivers:</b> who is under-owned, hot, schedule-friendly this week, or a category specialist.</li>
 <li><b>Trades:</b> rest-of-season value (points a game × games left) and the category trade-off.</li><li><b>Draft:</b> BFS's board against ESPN's ADP, and a mock draft against AI drafters.</li><li><b>My League:</b> load your ESPN league, Sleeper (NBA) or paste a Yahoo roster.</li></ul></div>`};

// ---------------------------------------------------------------- Leaders & Awards (data/leaders.json: ESPN's leaders, BFS's award ladders)
B.render.leaders=async sport=>{const [L,F]=await Promise.all([B.data('leaders'),['nba','nhl','mlb'].includes(sport)?B.data(sport+'_fantasy'):null]);
 const X=L&&L.sports&&L.sports[sport];if(!X||!(X.cats||[]).length&&!(X.awards||[]).length)return `<div class="panel">Leaders for the ${E(SP[sport].n)} are not available right now.</div>`;
 const FI=new Set(F?F.players.map(p=>String(p.id)):[]);let NF=null;if(sport==='nfl'&&typeof PI!=='undefined'){NF={};Object.values(PI).forEach(p=>{if(p&&p.eid)NF[String(p.eid)]=p.id})}
 // leaders and award races open the player profile; NFL award rows carry the NFL id, so their ESPN id comes from eid
 const link=(id,n,eid)=>{const e=eid||(sport==='nfl'&&typeof PI!=='undefined'&&PI[id]&&PI[id].eid)||(/^\d+$/.test(String(id||''))?id:null);return e?`<a href="#p/${sport}/${E(e)}">${E(n)}</a>`:E(n)};
 const tlink=(tid,tm)=>tid?`<a class="bmut" href="#team/${sport}/${E(tid)}">${E(tm||'')}</a>`:`<span class="bmut">${E(tm||'')}</span>`;
 const ph=r=>r.img||(r.id&&/^\d+$/.test(String(r.id))?`https://a.espncdn.com/i/headshots/${SP[sport].hs||'nba'}/players/full/${r.id}.png`:sport==='nfl'&&typeof PI!=='undefined'&&PI[r.id]&&PI[r.id].eid?`https://a.espncdn.com/i/headshots/nfl/players/full/${PI[r.id].eid}.png`:'');
 const TROPHY='<svg class="ltro" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M9 20h6M10 17h4"/></svg>';
 const won=(w,sport_)=>`<div class="lwonb">${TROPHY}<span>Won by <b>${E(w.w)}</b>${w.tm?` (${E(w.tm)})`:''}${w.note?` · ${E(w.note)}`:''}</span></div>`;
 const ladder=a=>{const n=st['lw_'+a.k]?a.rows.length:Math.min(5,a.rows.length);return `<section class="panel lawd"><div class="bsech"><h3>${E(a.n)}</h3><span class="lchip${a.final?' lfinal':''}">${a.final?'Final':'Updates daily'}${a.season?' · '+E(a.season):''}</span></div>
  ${a.won?won(a.won):''}${a.acc?`<p class="bmut lacc">${E(a.acc)}</p>`:''}
  <ol class="lawl">${a.rows.slice(0,n).map((r,i)=>`<li class="${i===0?'lead':''}"><i>${i+1}</i>${face(ph(r),r.n)}<span><b>${link(r.id,r.n,r.eid)}</b><small>${tlink(r.tid,r.tm)}${r.line?' · '+E(r.line):''}</small></span><em title="${E(a.score||'')}">${E(r.dv||'')}</em></li>`).join('')}</ol>
  ${a.rows.length>n?`<button class="ghost lmore" type="button" onclick="BFS.st['lw_${E(a.k)}']=1;BFS.refresh()">Show top ${a.rows.length}</button>`:''}
  ${a.note?`<p class="bmut">${E(a.note)}</p>`:''}${a.how?`<details class="bexp"><summary>How ${a.score==='BFS score'?'the ladder':'this race'} works</summary><p>${E(a.how)}</p></details>`:''}</section>`};
 const winners=a=>{const src=[...new Set(a.winners.flatMap(w=>[].concat(w.src||[])))];return `<section class="panel lawd lwinc"><div class="bsech"><h3>${E(a.n)}</h3><span class="lchip lfinal">Final</span></div>
  <ul class="lwin">${a.winners.map(w=>`<li>${TROPHY}<span><small>${E(w.n)}</small><b>${link(w.id,w.w)}</b><em>${tlink(w.tid,w.tm)}${w.line?' · '+E(w.line):''}</em>${(w.also||[]).length?`<em>Other finalists: ${w.also.map(E).join(', ')}</em>`:''}${w.note?`<em>${E(w.note)}</em>`:''}</span></li>`).join('')}</ul>
  ${a.how?`<p class="bmut">${E(a.how)}</p>`:''}${src.length?`<p class="bmut lsrc">Sources: ${src.map(E).join(', ')}</p>`:''}</section>`};
 const AW=X.awards||[],boot=AW.some(a=>a.k==='boot');
 const aw=AW.map(a=>a.winners?winners(a):ladder(a)).join('');
 const cats=(X.cats||[]).filter(c=>!(boot&&/goal/i.test(c.n||''))).map(c=>`<div class="panel lcat"><h3>${E(c.n)}</h3><ol>${c.rows.slice(0,st['lx_'+c.k]?10:5).map((r,i)=>`<li><i>${i+1}</i><span>${link(r.id,r.n)} ${tlink(r.tid,r.tm)}</span><b>${E(r.dv&&String(r.dv).length<=9?r.dv:f1(r.v,r.v%1?3:0))}</b></li>`).join('')}</ol>${c.rows.length>5&&!st['lx_'+c.k]?`<button class="ghost lmore" type="button" onclick="BFS.st['lx_${E(c.k)}']=1;BFS.refresh()">Top 10</button>`:''}</div>`).join('');
 const soc=B.isSoc(sport);
 return `${head(`${E(SP[sport].n)} ${soc?'Golden Boot & leaders':'Leaders & Awards'}`,`${E(X.season||'')} · stats from ESPN${AW.length?', award races by BFS':''}`)}
  ${aw?`<h3 class="lsec">${soc?'Golden Boot':'Award races'}</h3><div class="lawg">${aw}</div>`:''}${cats?`<h3 class="lsec">${soc?'More leaders':'Stat leaders'}</h3><div class="lgrid">${cats}</div>`:''}`};
})();
