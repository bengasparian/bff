/* BFS Play: skill games for every sport that earn account points, the points shop (avatars, frames, name effects,
   badges, themes, post flair, banners, celebrations, titles: points only, never money) and the leaderboards.
   Points live in Firestore (wallets/{uid}); the database rules (firestore.rules) are what keep them honest: a play can
   pay at most what its game allows, no faster than a real play takes, and points are only spent on real items at
   their price. Until those rules are live, games run in practice mode (scores show, no points are saved).
   Loaded after bfs_social.js: it uses the page's account and Firestore helpers (ACC, PROF, FSB, fsName, fsFetch...). */
(()=>{
const B=BFS,E=esc,st=B.st,$=id=>document.getElementById(id);
// ------------------------------------------------------------------ the games (max = most points one play can pay;
// gap = seconds a real play takes at least; both are also in firestore.rules)
const G={
 ft:{n:'Free Throw',sp:'nba',k:'arcade',max:100,gap:25,d:'Lock the aim, then the power. 10 shots; the meters speed up. Swish = 10, make = 8.'},
 pk:{n:'Penalty Shootout',sp:'soccer',k:'arcade',max:100,gap:25,d:'The aim circle drifts; shoot when it hits a corner the keeper can\'t reach. 5 kicks, 20 a goal.'},
 hr:{n:'Home Run Derby',sp:'mlb',k:'arcade',max:100,gap:25,d:'Tap to swing as the pitch crosses the plate. 10 pitches, 10 a homer. Watch for changeups.'},
 fg:{n:'Field Goal',sp:'nfl',k:'arcade',max:100,gap:25,d:'Aim against the wind, then pick the power. 8 kicks from 25 to 60 yards; longer kicks pay more.'},
 so:{n:'Shootout',sp:'nhl',k:'arcade',max:100,gap:20,d:'Pick your spot while the goalie slides. 5 shots, 20 a goal; the goalie gets quicker.'},
 hl:{n:'Higher or Lower',sp:'all',k:'know',max:150,gap:20,d:'Real BFS numbers, two at a time: which is higher? 10 points a right answer, up to 15 in a row.'},
 gp:{n:'Guess the Player',sp:'all',k:'know',max:100,gap:20,d:'Clues one at a time: sport, team, stat line, initials. Fewer clues, more points.'},
 tr:{n:'Trivia Blitz',sp:'all',k:'know',max:100,gap:30,d:'10 questions from today\'s real numbers in 60 seconds. 10 a right answer.'},
 gr:{n:'Daily Grid',sp:'nba',k:'know',max:200,gap:72000,d:'Nine squares, each a team and a stat. Name a player who fits each one. One puzzle a day.'},
 pick:{n:"Pick'em",sp:'all',k:'predict',srv:1,d:"Pick today's winners. A right pick pays more the less BFS believed in it (up to 40 a game)."},
 dfs:{n:'Daily Draft',sp:'nba',k:'fantasy',srv:1,d:'Five players under the cap for tonight\'s games, scored on their real box scores.'},
 spin:{n:'Spin Draft',sp:'nfl',k:'fantasy',max:100,gap:60,link:'#draft',d:'The NFL draft slot machine. Build the best lineup the reels allow.'}};
const KINDS=[['arcade','Arcade','Timing and aim. Pure skill, a minute a game.'],['know','Know your stuff','Built from BFS\'s real, current numbers.'],['predict','Predict','Picks on real games, scored when they finish.'],['fantasy','Fantasy','Draft and score on real stats.']];
const SPI=s=>`<svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[s]||B.ICON.all}</svg>`;

// ------------------------------------------------------------------ the shop (id = category_name_price; the rules read the price from the id)
const SHOP=[
 ['av','Avatars','Animated BFS avatars for your profile and posts',[['spraycan',600,'Spray can'],['boombox',800,'Boombox'],['sneaker',700,'Kicks'],['flame',900,'Heat check'],['bolt',900,'Lightning'],['rocket',1000,'Liftoff'],['crown',1500,'Crown'],['wings',1800,'Wings'],['diamond',2500,'Diamond'],['goat',3000,'GOAT']]],
 ['fr','Frames','A ring around your avatar everywhere it shows',[['tape',500,'Caution tape'],['neon',600,'Neon'],['spray',800,'Spray ring'],['fire',1200,'On fire'],['gold',1500,'Gold chain'],['rainbow',2000,'Prism']]],
 ['ne','Name effects','How your username looks in Community',[['neon',800,'Neon sign'],['spray',1200,'Spray tag'],['glitch',1500,'Misprint'],['chrome',1800,'Chrome'],['gold',2000,'Gold'],['fire',2500,'Flames']]],
 ['tt','Titles','A word after your name',[['scout',700,'Scout'],['coach',900,'Coach'],['oracle',1500,'Oracle'],['legend',2500,'Legend']]],
 ['bd','Badges','Up to three show on your profile',[['hooper',500,'Hooper'],['gridiron',500,'Gridiron'],['puck',500,'Puckhead'],['slugger',500,'Slugger'],['futbol',500,'Fútbol'],['sharp',900,'Sharp'],['champ',2000,'Champ'],['goat',3000,'GOAT']]],
 ['th','Themes','Repaint the whole site (only you see it)',[['concrete',700,'Concrete'],['ice',900,'Ice'],['vice',900,'Vice'],['blood',900,'Blood orange'],['lime',600,'Classic lime'],['gold',1500,'Black and gold']]],
 ['fl','Post flair','A sticker on your posts',[['bolt',300,'Bolt'],['ice',300,'Ice cold'],['fire',300,'Fire'],['hundred',400,'Hundred'],['crown',600,'Crown'],['goat',800,'GOAT']]],
 ['bn','Banners','The top of your profile',[['wall',500,'Brick wall'],['court',600,'Hardwood'],['pitch',600,'The pitch'],['rink',600,'The rink'],['diamond',600,'The diamond'],['city',800,'Night city']]],
 ['ce','Celebrations','What happens when you set a new best',[['confetti',400,'Confetti'],['stars',500,'Stars'],['spray',600,'Paint splats'],['fireworks',900,'Fireworks']]]];
const ITEM={};SHOP.forEach(([c,cn,,L])=>L.forEach(([k,p,n])=>{const id=`${c}_${k}_${p}`;ITEM[id]={id,c,k,p,n,cn}}));
const price=id=>+String(id).split('_').pop();
const SLOTS={fr:'Frame',ne:'Name effect',tt:'Title',bd:'Badges',th:'Theme',fl:'Post flair',bn:'Banner',ce:'Celebration'};

// ------------------------------------------------------------------ Firestore values (maps and lists too)
const fv=v=>v===null||v===undefined?{nullValue:null}:Array.isArray(v)?{arrayValue:{values:v.map(fv)}}:typeof v==='object'?{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,fv(x)]))}}:fsV(v);
const un=v=>!v?null:'mapValue' in v?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,un(x)])):'arrayValue' in v?(v.arrayValue.values||[]).map(un):'integerValue' in v?+v.integerValue:'doubleValue' in v?v.doubleValue:'stringValue' in v?v.stringValue:'booleanValue' in v?v.booleanValue:'timestampValue' in v?v.timestampValue:null;
const dj=j=>j&&j.fields?Object.assign(Object.fromEntries(Object.entries(j.fields).map(([k,v])=>[k,un(v)])),{_id:j.name.split('/').pop()}):null;
const upd=(p,o,mask,now)=>Object.assign({update:{name:fsName(p),fields:Object.fromEntries(Object.entries(o).map(([k,v])=>[k,fv(v)]))}},mask?{updateMask:{fieldPaths:mask}}:{},now&&now.length?{updateTransforms:now.map(f=>({fieldPath:f,setToServerValue:'REQUEST_TIME'}))}:{});
const KEY=()=>encodeURIComponent(FBC.apiKey);
async function getDoc(p){try{return dj(await fsFetch(`${FSB()}/${p}?key=${KEY()}`,{method:'GET'}))}catch(e){if(/NOT_FOUND|HTTP_404/.test(e.message))return null;throw e}}
async function query(parent,sq){const j=await fsFetch(`${FSB()}${parent?'/'+parent:''}:runQuery?key=${KEY()}`,{method:'POST',body:JSON.stringify({structuredQuery:sq})});return (j||[]).filter(x=>x.document).map(x=>dj(x.document))}
const top=(parent,coll,field,n=25)=>query(parent,{from:[{collectionId:coll}],orderBy:[{field:{fieldPath:field},direction:'DESCENDING'}],limit:n});

// ------------------------------------------------------------------ the wallet
const weekNow=()=>Math.floor((Date.now()+259200000)/604800000);          // weeks since 1970 starting on Mondays (UTC); same in the rules
const W={doc:null,live:null,busy:false,cache:new Map()};
const LS=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem(k)||'null');localStorage.setItem(k,JSON.stringify(v))}catch(e){return null}};
const uid=()=>ACC.user&&ACC.user.uid;
const signedIn=()=>!!(MEMBERS()&&uid()&&PROF.me&&PROF.me.username);
async function rulesLive(){if(W.live!==null)return W.live;if(!MEMBERS()){W.live=false;return false}
 try{await query('',{from:[{collectionId:'wallets'}],limit:1});W.live=true}catch(e){W.live=/PERMISSION|403/.test(String(e.message))?false:null}return !!W.live}
async function wallet(force){
 if(!signedIn()||!(await rulesLive())){W.doc=null;return null}
 if(W.doc&&!force&&W.doc._uid===uid())return W.doc;
 let d=await getDoc('wallets/'+uid());
 if(!d){try{await fsCommit([Object.assign(upd('wallets/'+uid(),{pts:0,earned:0,wk:weekNow(),wkPts:0,last:{},items:[],eq:{},uname:PROF.me.username,game:'',buy:''},null,['updated']),{currentDocument:{exists:false}})]);d=await getDoc('wallets/'+uid())}catch(e){console.warn('wallet',e);return null}}
 d._uid=uid();d.last=d.last||{};d.items=d.items||[];d.eq=d.eq||{};W.doc=d;W.cache.set(uid(),d);applyMine();paintPts();return d}
// one play's points: written with the time the server stamps (the rules check it against the game's minimum gap)
async function award(g,score){
 const def=G[g],pts=Math.max(0,Math.min(def.max,Math.round(score||0)));
 const best=LS('bfs_best')||{};const isBest=pts>(best[g]||0);if(isBest){best[g]=pts;LS('bfs_best',best)}
 const w=await wallet().catch(()=>null);
 if(!w)return {pts,saved:false,isBest,why:!signedIn()?'signin':'practice'};
 if(!pts)return {pts:0,saved:true,isBest:false};
 const last=w.last[g]&&new Date(w.last[g]).getTime();if(last&&Date.now()-last<def.gap*1000)return {pts,saved:false,isBest,why:'fast'};
 const go=async w=>{const wk=weekNow(),wkPts=(w.wk===wk?w.wkPts||0:0)+pts,un=PROF.me.username;
  const writes=[upd('wallets/'+uid(),{pts:(w.pts||0)+pts,earned:(w.earned||0)+pts,wk,wkPts,game:g,uname:un},['pts','earned','wk','wkPts','game','uname'],['last.'+g,'updated']),
   upd(`weeks/${wk}/pts/${uid()}`,{pts:wkPts,uname:un},null,null)];
  const pb=W.best&&W.best[g];if(pts>(pb||0))writes.push(upd(`best/${g}/s/${uid()}`,{score:pts,uname:un},null,['at']));
  await fsCommit(writes);W.best=Object.assign(W.best||{},{[g]:Math.max(pts,pb||0)})};
 try{await go(w)}catch(e){try{await go(await wallet(true))}catch(e2){console.warn('award',e2);return {pts,saved:false,isBest,why:'error'}}}
 await wallet(true);return {pts,saved:true,isBest}}
async function myBests(){if(!signedIn()||!W.live)return;if(W.best)return;W.best={};
 await Promise.all(Object.keys(G).filter(g=>G[g].max).map(async g=>{const d=await getDoc(`best/${g}/s/${uid()}`).catch(()=>null);if(d)W.best[g]=d.score}))}
async function buy(id){const w=await wallet(true);const it=ITEM[id];if(!w||!it)throw new Error('Sign in to shop.');if(w.items.includes(id))return w;if((w.pts||0)<it.p)throw new Error(`You need ${(it.p-(w.pts||0)).toLocaleString()} more points.`);
 await fsCommit([upd('wallets/'+uid(),{pts:w.pts-it.p,items:w.items.concat([id]),buy:id},['pts','items','buy'],['updated'])]);return wallet(true)}
async function equip(slot,id){const w=await wallet(true);if(!w)return;const eq=Object.assign({},w.eq);
 if(slot==='bd'){const cur=(eq.bd||'').split(',').filter(Boolean);const i=cur.indexOf(id);if(i>=0)cur.splice(i,1);else{cur.push(id);while(cur.length>3)cur.shift()}if(cur.length)eq.bd=cur.join(',');else delete eq.bd}
 else if(eq[slot]===id)delete eq[slot];else eq[slot]=id;
 await fsCommit([upd('wallets/'+uid(),{eq},['eq'],['updated'])]);
 if(slot==='av'){}
 return wallet(true)}
async function wearAvatar(id){await fsCommit([wUp('profiles/'+uid(),{av:id},{mask:['av']})]);PROF.me=Object.assign({},PROF.me,{av:id});PROF.cache.set(uid(),PROF.me)}
// someone else's wallet (public), for their frame, name effect, title and flair
async function walletOf(u){if(!u||!W.live)return null;if(W.cache.has(u))return W.cache.get(u);const p=getDoc('wallets/'+u).catch(()=>null);W.cache.set(u,p);const d=await p;W.cache.set(u,d);return d}

// ------------------------------------------------------------------ avatars, frames and the rest, drawn (no images)
const AVS={spraycan:['#ff4fd8','#22d3ee','<rect x="24" y="22" width="16" height="28" rx="4" fill="#fff"/><rect x="27" y="15" width="10" height="8" rx="2" fill="#fff" opacity=".85"/><circle class="pz1" cx="44" cy="16" r="2.5" fill="#fff"/><circle class="pz2" cx="49" cy="12" r="1.8" fill="#fff"/><circle class="pz3" cx="47" cy="20" r="1.5" fill="#fff"/><path d="M24 33h16" stroke="#ff4fd8" stroke-width="3"/>'],
 boombox:['#7c3aed','#22d3ee','<rect x="13" y="23" width="38" height="22" rx="4" fill="#fff"/><circle class="pbeat" cx="23" cy="35" r="6" fill="#7c3aed"/><circle class="pbeat" cx="41" cy="35" r="6" fill="#7c3aed"/><path d="M22 23v-5h20v5" stroke="#fff" stroke-width="3" fill="none"/>'],
 sneaker:['#0ea5e9','#ff4fd8','<path d="M12 42c0-6 2-12 6-14l8 4c4 2 10 1 14 4l10 4c2 1 3 3 3 6H12z" fill="#fff"/><path d="M12 44h41" stroke="#ff4fd8" stroke-width="4"/><path d="M28 34l3-3M33 36l3-3" stroke="#0ea5e9" stroke-width="2"/>'],
 flame:['#f97316','#ff4fd8','<path class="pflk" d="M32 12c2 8 12 12 12 24a12 12 0 0 1-24 0c0-6 3-9 6-12 0 5 2 7 4 7-2-6 0-13 2-19z" fill="#fff"/>'],
 bolt:['#facc15','#22d3ee','<path class="pflk" d="M35 10L17 36h12l-3 18 19-28H33z" fill="#fff"/>'],
 rocket:['#22d3ee','#7c3aed','<g class="prise"><path d="M32 12c7 6 9 15 7 26H25c-2-11 0-20 7-26z" fill="#fff"/><circle cx="32" cy="26" r="3.5" fill="#22d3ee"/><path d="M27 40l5 8 5-8z" fill="#ff4fd8"/></g>'],
 crown:['#eab308','#ff4fd8','<path class="pbob" d="M15 42l3-20 9 9 5-13 5 13 9-9 3 20z" fill="#fff"/><rect x="15" y="44" width="34" height="5" rx="1.5" fill="#fff"/>'],
 wings:['#e2e8f0','#22d3ee','<g class="pflap"><path d="M31 30C22 18 12 20 8 24c6 0 10 3 12 6-5-1-9 1-11 4 6-1 10 0 13 3z" fill="#fff"/><path d="M33 30c9-12 19-10 23-6-6 0-10 3-12 6 5-1 9 1 11 4-6-1-10 0-13 3z" fill="#fff"/></g><circle cx="32" cy="34" r="5" fill="#fff"/>'],
 diamond:['#22d3ee','#ff4fd8','<path class="pshine" d="M20 22h24l8 10-20 20-20-20z" fill="#fff"/><path d="M20 22l12 30 12-30M12 32h40" stroke="#22d3ee" stroke-width="1.8" fill="none"/>'],
 goat:['#ff4fd8','#facc15','<path d="M22 20c-3-6-8-7-11-6 4 1 6 4 6 8M42 20c3-6 8-7 11-6-4 1-6 4-6 8" stroke="#fff" stroke-width="3" fill="none"/><path d="M20 22h24l-3 16-9 10-9-10z" fill="#fff"/><path d="M28 48l4 6 4-6" fill="#fff"/><circle cx="27" cy="31" r="2" fill="#ff4fd8"/><circle cx="37" cy="31" r="2" fill="#ff4fd8"/><text x="32" y="16" text-anchor="middle" font-size="9" font-weight="900" fill="#fff" class="pbob">G.O.A.T.</text>']};
function avShop(id,size){const k=String(id).split('_')[1],a=AVS[k];if(!a)return null;
 return `<svg class="uav uavx" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="sg${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a[0]}"/><stop offset="1" stop-color="${a[1]}"/></linearGradient></defs><circle cx="32" cy="32" r="32" fill="url(#sg${k})"/><path d="M6 46c8-3 14 2 22-1s14-5 30 1v6H6z" fill="#000" opacity=".18"/>${a[2]}</svg>`}
// the page's avatar function learns the shop avatars
window.BFSAVX=avShop;
const FLAIR={bolt:'⚡',ice:'🧊',fire:'🔥',hundred:'💯',crown:'👑',goat:'🐐'};
const BADGE={hooper:['🏀','Hooper'],gridiron:['🏈','Gridiron'],puck:['🏒','Puckhead'],slugger:['⚾','Slugger'],futbol:['⚽','Fútbol'],sharp:['🎯','Sharp'],champ:['🏆','Champ'],goat:['🐐','GOAT']};
const kOf=id=>String(id||'').split('_')[1]||'';
// how someone's name, avatar and extras look with what they have equipped (only items they own)
function cos(w){const eq=(w&&w.eq)||{},own=new Set((w&&w.items)||[]);const ok=id=>id&&own.has(id);
 return {fr:ok(eq.fr)?kOf(eq.fr):'',ne:ok(eq.ne)?kOf(eq.ne):'',tt:ok(eq.tt)?ITEM[eq.tt].n:'',fl:ok(eq.fl)?FLAIR[kOf(eq.fl)]||'':'',bn:ok(eq.bn)?kOf(eq.bn):'',ce:ok(eq.ce)?kOf(eq.ce):'',
  th:ok(eq.th)?kOf(eq.th):'',bd:(eq.bd||'').split(',').filter(ok).map(kOf)}}
function nameHtml(name,c){return `<span class="nmx${c.ne?' ne-'+c.ne:''}" data-t="${E(name)}">${E(name)}</span>${c.tt?` <span class="ttx">${E(c.tt)}</span>`:''}`}
function framed(html,c){return c.fr?`<span class="frx fr-${c.fr}">${html}</span>`:html}
// my theme and frame on my own screen
function applyMine(){const c=cos(W.doc);document.documentElement.dataset.bfsth=c.th||'';document.body.dataset.myfr=c.fr||''}
function paintPts(){const el=$('ptsbadge');const w=W.doc;if(el){el.hidden=!w;if(w)el.innerHTML=`<b>${(w.pts||0).toLocaleString()}</b><small>pts</small>`}}

// ------------------------------------------------------------------ Community: frames, name effects, titles and flair on posts
function decorate(root){if(!W.live)return;(root||document).querySelectorAll('.cmpost[data-uid]:not([data-cx])').forEach(async el=>{el.dataset.cx='1';const w=await walletOf(el.dataset.uid);if(!w)return;const c=cos(w);
 const un=el.querySelector('.cmun b');if(un&&(c.ne||c.tt)){un.outerHTML=`<b>${nameHtml(un.textContent,c)}</b>`}
 const av=el.querySelector('header a:first-child');if(av&&c.fr&&!av.querySelector('.frx'))av.innerHTML=framed(av.innerHTML,c);
 if(c.fl){const h=el.querySelector('header');if(h&&!h.querySelector('.flx'))h.insertAdjacentHTML('beforeend',`<span class="flx" title="Post flair">${c.fl}</span>`)}})}
if(typeof cmPost==='function'){const c0=cmPost;window.cmPost=cmPost=function(x,o){const h=c0(x,o);return x&&x.uid?h.replace('<article class="cmpost"',`<article class="cmpost" data-uid="${E(x.uid)}"`):h}}
new MutationObserver(m=>{if(m.some(r=>r.addedNodes.length))decorate()}).observe(document.body,{childList:true,subtree:true});

// ------------------------------------------------------------------ the Play hub pages
const ptsLine=w=>w?`<div class="pwal"><div><small>Your points</small><b>${(w.pts||0).toLocaleString()}</b></div><div><small>Earned all time</small><b>${(w.earned||0).toLocaleString()}</b></div><div><small>This week</small><b>${(w.wk===weekNow()?w.wkPts||0:0).toLocaleString()}</b></div><a class="btn" href="#s/play/shop">Shop</a></div>`:'';
function gate(){if(!MEMBERS())return '<div class="pnote">Points need BFS accounts, which are not set up on this copy of the site. Every game still plays.</div>';
 if(!signedIn())return `<div class="pnote"><b>Sign in to earn points.</b> Every game plays without an account; with one, each play pays points you can spend in the shop, and your best scores go on the leaderboards. <button class="btn" type="button" onclick="openAcc()">Sign in or join</button></div>`;
 if(W.live===false)return '<div class="pnote"><b>Practice mode for now.</b> The points system is being switched on; until then your scores show but no points are saved.</div>';return ''}
B.render.games=async()=>{await wallet().catch(()=>null);await myBests().catch(()=>{});const best=Object.assign({},LS('bfs_best')||{},W.best||{});
 return `${gate()}${ptsLine(W.doc)}${KINDS.map(([k,n,sub])=>`<section class="psec"><div class="bsech"><h3>${E(n)}</h3><span class="bmut">${E(sub)}</span></div><div class="plgrid">${Object.entries(G).filter(([,g])=>g.k===k).map(([id,g])=>`<button class="plcard pc-${id}" type="button" data-play="${id}"><span class="pci">${SPI(g.sp==='soccer'?'soccer':g.sp)}</span><b>${E(g.n)}</b><small>${E(g.d)}</small><span class="pcf">${g.srv?'<i>Scored after the games</i>':g.max?`<i>${g.max} pts max</i>`:''}${best[id]?`<i>Best ${best[id]}</i>`:''}</span></button>`).join('')}</div></section>`).join('')}`};
B.render.shop=async()=>{const w=await wallet().catch(()=>null);const own=new Set((w&&w.items)||[]),eq=(w&&w.eq)||{},me=PROF.me||{};
 const prev=(id)=>{const it=ITEM[id],k=it.k;switch(it.c){
  case 'av':return avShop(id,64);
  case 'fr':return framed(uAv(Object.assign({},me,{uid:uid()}),56,true),{fr:k});
  case 'ne':return `<span class="plnm">${nameHtml(me.username||'yourname',{ne:k})}</span>`;
  case 'tt':return `<span class="plnm">${E(me.username||'yourname')} <span class="ttx">${E(it.n)}</span></span>`;
  case 'bd':return `<span class="bdx">${BADGE[k][0]} ${E(BADGE[k][1])}</span>`;
  case 'th':return `<span class="thsw th-${k}"><i></i><i></i><i></i></span>`;
  case 'fl':return `<span class="flbig">${FLAIR[k]}</span>`;
  case 'bn':return `<span class="bnx bn-${k}"></span>`;
  case 'ce':return `<button class="ghost ceprev" type="button" data-ce="${k}">Preview</button>`}};
 const isOn=id=>{const it=ITEM[id];return it.c==='av'?me.av===id:it.c==='bd'?(eq.bd||'').split(',').includes(id):eq[it.c]===id};
 return `${gate()}${ptsLine(w)}<p class="bmut">Everything here costs points you earn by playing; nothing costs money. What you equip shows on your profile, your posts and around the site.</p>
 ${SHOP.map(([c,cn,sub,L])=>`<section class="psec"><div class="bsech"><h3>${E(cn)}</h3><span class="bmut">${E(sub)}</span></div><div class="sgrid">${L.map(([k,p,n])=>{const id=`${c}_${k}_${p}`,has=own.has(id),on=has&&isOn(id);
  return `<div class="sitem${has?' own':''}${on?' on':''}"><div class="sprev">${prev(id)}</div><b>${E(n)}</b><span class="spr">${has?(on?'Equipped':'Owned'):`${p.toLocaleString()} pts`}</span>${w?(has?`<button class="ghost" type="button" data-eq="${id}">${on?'Take off':'Use'}</button>`:`<button class="btn" type="button" data-buy="${id}"${(w.pts||0)<p?' disabled':''}>Buy</button>`):''}</div>`}).join('')}</div></section>`).join('')}`};
B.render.leaders=async()=>{if(!MEMBERS()||!(await rulesLive()))return gate()||'<div class="pnote">Leaderboards start when the points system is switched on.</div>';
 const tab=st.lbt||'week',g=st.lbg||'ft';let rows=[];
 try{rows=tab==='week'?await top(`weeks/${weekNow()}`,'pts','pts'):tab==='all'?await top('','wallets','earned'):await top(`best/${g}`,'s','score',20)}catch(e){rows=[]}
 const val=r=>tab==='week'?r.pts:tab==='all'?r.earned:r.score;
 setTimeout(()=>document.querySelectorAll('#hubbody [data-lbt]').forEach(b=>b.onclick=()=>{st.lbt=b.dataset.lbt;B.refresh()}),0);
 setTimeout(()=>{const s=$('lbg');if(s)s.onchange=()=>{st.lbg=s.value;B.refresh()}},0);
 return `<div class="pills btog">${[['week','This week'],['all','All time'],['game','By game']].map(([k,n])=>`<button class="${tab===k?'on':''}" data-lbt="${k}" type="button">${n}</button>`).join('')}${tab==='game'?`<select id="lbg" class="lbsel">${Object.entries(G).filter(([,x])=>x.max).map(([k,x])=>`<option value="${k}"${k===g?' selected':''}>${E(x.n)}</option>`).join('')}</select>`:''}</div>
 <ol class="lbx">${rows.map((r,i)=>`<li class="${r._id===uid()?'me':''}"><i>${i+1}</i><a href="#u/${E(r.uname||'')}">${E(r.uname||'member')}</a><b>${(val(r)||0).toLocaleString()}</b></li>`).join('')||'<li class="bmut">No scores yet. Be the first.</li>'}</ol>
 <p class="bmut bfoot">${tab==='week'?'The week starts Monday (UTC).':tab==='all'?'All points ever earned (spending does not lower it).':'Best single play.'}</p>`};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-play],[data-buy],[data-eq],[data-ce]');if(!b)return;
 if(b.dataset.play){const g=G[b.dataset.play];if(g.link){location.hash=g.link;return}openGame(b.dataset.play);return}
 if(b.dataset.ce){celebrate(b.dataset.ce);return}
 if(W.busy)return;W.busy=true;b.disabled=true;
 try{if(b.dataset.buy){const id=b.dataset.buy;await buy(id);toast(`Bought <b>${E(ITEM[id].n)}</b>. Press Use to put it on.`,'good')}
  else{const id=b.dataset.eq,it=ITEM[id];if(it.c==='av'){await wearAvatar(PROF.me.av===id?(AVP[0]||{}).id:id)}else await equip(it.c,id);applyMine()}
  B.refresh()}catch(err){toast(E(err.message||'That did not go through. Try again.'),'bad')}finally{W.busy=false;b.disabled=false}});

// ------------------------------------------------------------------ the game screen
let RUN=null;
function openGame(g){const def=G[g];closeGame();
 const o=document.createElement('div');o.id='pgame';o.className='pgame';o.innerHTML=`<div class="pgbar"><b>${E(def.n)}</b><span id="pghud"></span><button type="button" class="bfsx" aria-label="Close game">×</button></div><div class="pgstage" id="pgstage"></div>`;
 document.body.appendChild(o);document.body.classList.add('noscroll');o.querySelector('.bfsx').onclick=closeGame;
 const done=async(score,line)=>{RUN=null;const r=await award(g,score);result(g,r,score,line)};
 RUN=(GAMES[g]||(()=>{}))($('pgstage'),done,t=>{const h=$('pghud');if(h)h.innerHTML=t})}
addEventListener('hashchange',()=>{if($('pgame'))closeGame()});      // going anywhere else (or Back) leaves the game
function closeGame(){if(RUN&&RUN.stop)RUN.stop();RUN=null;const o=$('pgame');if(o)o.remove();if(!$('bfsov')||$('bfsov').hidden)document.body.classList.remove('noscroll')}
function result(g,r,score,line){const def=G[g],el=$('pgstage');if(!el)return;
 const msg=r.saved?`<b class="pgpts${r.pts?'':' zero'}">+${r.pts} points</b>`:r.why==='signin'?`<b class="pgpts${r.pts?'':' zero'}">${r.pts} points</b><small>Sign in and every play like this one adds to your points.</small>`:r.why==='practice'?`<b class="pgpts">${r.pts}</b><small>Practice mode: the points system is being switched on.</small>`:r.why==='fast'?`<small>Too quick since your last paid play of this game. This one did not count.</small>`:`<small>The points did not save. Check your connection and play again.</small>`;
 el.innerHTML=`<div class="pgend"><div class="pgsc">${Math.round(score)}<small>/ ${def.max}</small></div>${line?`<p>${line}</p>`:''}${r.isBest?'<p class="pgnew">New personal best!</p>':''}${msg}
 <div class="pgbtns"><button class="btn" type="button" id="pgagain">Play again</button><button class="ghost" type="button" id="pgshare">Share in Community</button><a class="ghost" href="#s/play/leaders">Leaderboards</a></div></div>`;
 $('pgagain').onclick=()=>openGame(g);
 $('pgshare').onclick=()=>{closeGame();location.hash='community';setTimeout(()=>{const t=document.querySelector('#cm_form textarea');if(t){t.value=`I scored ${Math.round(score)} in ${def.n} on BFS Play. Beat that. #bfsplay`;t.focus();t.dispatchEvent(new Event('input',{bubbles:true}))}},900)};
 if(r.isBest)celebrate(cos(W.doc).ce||'confetti')}
function celebrate(kind){const c=document.createElement('div');c.className='celx ce-'+kind;const n=kind==='fireworks'?5:46;
 for(let i=0;i<n;i++){const s=document.createElement('i');s.style.left=(Math.random()*100)+'%';s.style.animationDelay=(Math.random()*.5)+'s';s.style.setProperty('--h',Math.floor(Math.random()*360));s.style.setProperty('--x',(Math.random()*2-1).toFixed(2));c.appendChild(s)}
 document.body.appendChild(c);setTimeout(()=>c.remove(),2600)}

// ------------------------------------------------------------------ a small canvas engine (sharp on phones, pointer input)
function stage(el,draw,onTap){const cv=document.createElement('canvas');cv.className='pgcv';el.innerHTML='';el.appendChild(cv);const ctx=cv.getContext('2d');let w=0,h=0,raf=0,alive=true;
 const fit=()=>{const r=el.getBoundingClientRect(),d=Math.min(2,window.devicePixelRatio||1);w=r.width;h=Math.max(300,r.height);cv.width=w*d;cv.height=h*d;cv.style.height=h+'px';ctx.setTransform(d,0,0,d,0,0)};
 fit();const ro=new ResizeObserver(fit);ro.observe(el);let t0=performance.now();
 const loop=t=>{if(!alive)return;const dt=Math.min(.05,(t-t0)/1000);t0=t;draw(ctx,w,h,dt,t/1000);raf=requestAnimationFrame(loop)};raf=requestAnimationFrame(loop);
 const tap=e=>{e.preventDefault();const r=cv.getBoundingClientRect();onTap((e.clientX-r.left),(e.clientY-r.top),w,h)};cv.addEventListener('pointerdown',tap);
 const key=e=>{if(e.code==='Space'||e.key===' '){e.preventDefault();onTap(-1,-1,w,h)}};addEventListener('keydown',key);
 return {stop(){alive=false;cancelAnimationFrame(raf);ro.disconnect();removeEventListener('keydown',key)}}}
const CL={wall:'#0b1120',ink:'#eef3ff',mute:'#8d9cbc',pink:'#ff4fd8',cyan:'#22d3ee',good:'#3ddc97',bad:'#ff5d6c'};
function bg(c,w,h){c.fillStyle=CL.wall;c.fillRect(0,0,w,h);c.strokeStyle='rgba(255,255,255,.035)';c.lineWidth=1;for(let y=0;y<h;y+=22){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();for(let x=(y/22%2)*24;x<w;x+=48){c.beginPath();c.moveTo(x,y);c.lineTo(x,y+22);c.stroke()}}}
function txt(c,s,x,y,size,col,al='center',font='800 italic'){c.font=`${font} ${size}px "Barlow Condensed",Impact,sans-serif`;c.fillStyle=col;c.textAlign=al;c.fillText(s,x,y)}
function meter(c,x,y,w,h,v,zone,col){c.fillStyle='rgba(255,255,255,.08)';c.fillRect(x,y,w,h);if(zone){c.fillStyle='rgba(61,220,151,.35)';c.fillRect(x+w*zone[0],y,w*(zone[1]-zone[0]),h)}c.fillStyle=col||CL.pink;const p=x+w*v;c.fillRect(p-2,y-4,4,h+8)}
const osc=(t,sp)=>.5+.5*Math.sin(t*sp);
const hint=(c,w,h,s)=>txt(c,s,w/2,h-16,15,CL.mute,'center','600');

// ---- Free Throw: aim, then power, 10 shots
function FT(el,done,hud){let shot=0,pts=0,phase='aim',aim=0,pow=0,t=0,anim=null,msg='';const N=10;
 const sp=()=>2.2+shot*.38;
 const tick=()=>hud(`Shot ${Math.min(shot+1,N)}/${N} · ${pts} pts`);tick();
 const run=stage(el,(c,w,h,dt,now)=>{t+=dt;bg(c,w,h);const hx=w/2,hy=h*.26;
  c.strokeStyle='#fff';c.lineWidth=3;c.strokeRect(hx-46,hy-50,92,58);c.strokeStyle=CL.pink;c.lineWidth=4;c.beginPath();c.ellipse(hx,hy+12,26,6,0,0,Math.PI*2);c.stroke();
  c.strokeStyle='rgba(255,255,255,.5)';c.lineWidth=1.5;for(let i=-3;i<=3;i++){c.beginPath();c.moveTo(hx+i*8,hy+14);c.lineTo(hx+i*5,hy+40);c.stroke()}
  if(phase==='aim')aim=osc(t,sp());if(phase==='pow')pow=osc(t,sp()*1.15);
  meter(c,w*.15,h*.78,w*.7,12,aim,[.44,.56],CL.cyan);txt(c,'AIM',w*.15,h*.78-8,14,CL.mute,'left','700');
  meter(c,w*.15,h*.86,w*.7,12,phase==='aim'?0:pow,[.6,.72],CL.pink);txt(c,'POWER',w*.15,h*.86-8,14,CL.mute,'left','700');
  let bx=w/2,by=h*.68,br=14;
  if(anim){anim.k=Math.min(1,anim.k+dt*1.5);const k=anim.k,tx=hx+anim.dx*90,ty=hy+12+anim.dy*60;bx=w/2+(tx-w/2)*k;by=h*.68+(ty-h*.68)*k-Math.sin(k*Math.PI)*h*.32;br=14-5*k;
   if(k>=1&&!anim.end){anim.end=now}if(anim.end&&now-anim.end>.55){anim=null;shot++;tick();if(shot>=N){run.stop();done(pts,`${pts} points from ${N} free throws.`);return}phase='aim';t=0}}
  c.fillStyle='#f97316';c.beginPath();c.arc(bx,by,br,0,Math.PI*2);c.fill();c.strokeStyle='#7c2d12';c.lineWidth=1.5;c.beginPath();c.moveTo(bx-br,by);c.lineTo(bx+br,by);c.stroke();
  if(msg)txt(c,msg,w/2,h*.52,34,msg==='SWISH!'?CL.cyan:msg==='MISS'?CL.bad:CL.good);
  hint(c,w,h,phase==='aim'?'Tap to lock the aim':phase==='pow'?'Tap to set the power':'')},()=>{
   if(anim)return;if(phase==='aim'){phase='pow';t=0;msg='';return}
   const ea=Math.abs(aim-.5),ep=Math.abs(pow-.66);const make=ea<.065&&ep<.065,sw=ea<.03&&ep<.03;
   const g=sw?10:make?8:0;pts+=g;msg=sw?'SWISH!':make?'BUCKET':'MISS';phase='fly';
   anim={k:0,dx:make?0:(aim-.5)*1.8,dy:make?0:(pow-.66)*-1.6};tick()});
 return run}

// ---- Penalty shootout: a drifting aim circle, a diving keeper, 5 kicks
function PK(el,done,hud){let kick=0,goals=0,t=0,fly=null,msg='';const N=5;
 const tick=()=>hud(`Kick ${Math.min(kick+1,N)}/${N} · ${goals*20} pts`);tick();
 const run=stage(el,(c,w,h,dt,now)=>{t+=dt;bg(c,w,h);const gw=Math.min(w*.86,520),gh=gw*.36,gx=(w-gw)/2,gy=h*.18;
  c.fillStyle='rgba(255,255,255,.04)';c.fillRect(gx,gy,gw,gh);c.strokeStyle='rgba(255,255,255,.12)';for(let i=1;i<10;i++){c.beginPath();c.moveTo(gx+gw*i/10,gy);c.lineTo(gx+gw*i/10,gy+gh);c.stroke()}
  c.strokeStyle='#fff';c.lineWidth=5;c.beginPath();c.moveTo(gx,gy+gh);c.lineTo(gx,gy);c.lineTo(gx+gw,gy);c.lineTo(gx+gw,gy+gh);c.stroke();
  const sp=1.3+kick*.28;const ax=.5+.55*Math.sin(t*sp)*Math.cos(t*sp*.37),ay=.5+.55*Math.sin(t*sp*1.31+1);
  // the keeper: idles in the middle, dives after the shot
  let kx=gx+gw/2,ky=gy+gh*.62,kr=0;
  if(fly){const k=Math.min(1,(now-fly.t0)/.45);kx+=(fly.kx-gw/2)*Math.min(1,k*1.25);ky+=(fly.ky-gh*.62)*Math.min(1,k*1.25);kr=fly.side*k*1.1}
  c.save();c.translate(kx,ky);c.rotate(kr);c.fillStyle=CL.cyan;c.fillRect(-14,-34,28,52);c.beginPath();c.arc(0,-44,11,0,Math.PI*2);c.fill();c.fillRect(-40,-30,26,9);c.fillRect(14,-30,26,9);c.restore();
  if(!fly){const px=gx+gw*ax,py=gy+gh*ay;c.strokeStyle=CL.pink;c.lineWidth=3;c.beginPath();c.arc(px,py,16,0,Math.PI*2);c.stroke();c.beginPath();c.moveTo(px-24,py);c.lineTo(px+24,py);c.moveTo(px,py-24);c.lineTo(px,py+24);c.stroke()}
  let bx=w/2,by=h*.82;if(fly){const k=Math.min(1,(now-fly.t0)/.42);bx=w/2+(fly.x-w/2)*k;by=h*.82+(fly.y-h*.82)*k;
   if(k>=1&&!fly.res){const inG=fly.ax>0&&fly.ax<1&&fly.ay>0&&fly.ay<1,d=Math.hypot(fly.x-(gx+fly.kx),fly.y-(gy+fly.ky));fly.res=!inG?'WIDE':d<fly.reach?'SAVED':'GOAL!';if(fly.res==='GOAL!')goals++;msg=fly.res;fly.te=now;tick()}
   if(fly.res&&now-fly.te>.8){fly=null;kick++;msg='';tick();if(kick>=N){run.stop();done(goals*20,`${goals} of ${N} penalties scored.`);return}}}
  c.fillStyle='#fff';c.beginPath();c.arc(bx,by,11,0,Math.PI*2);c.fill();c.fillStyle='#0b1120';c.beginPath();c.arc(bx,by,4,0,Math.PI*2);c.fill();
  if(msg)txt(c,msg,w/2,gy+gh+60,38,msg==='GOAL!'?CL.good:CL.bad);
  hint(c,w,h,fly?'':'Tap to shoot where the circle is')},(x,y,w,h)=>{if(fly)return;
   const gw=Math.min(w*.86,520),gh=gw*.36,gx=(w-gw)/2,gy=h*.18,sp=1.3+kick*.28;
   const ax=.5+.55*Math.sin(t*sp)*Math.cos(t*sp*.37),ay=.5+.55*Math.sin(t*sp*1.31+1);
   // the keeper guesses: 55% the right side, and reaches less far into the corners
   const right=Math.random()<.55,side=ax<.5?-1:1,kxs=right?ax:(1-ax),kys=Math.max(.15,Math.min(.85,ay+(Math.random()-.5)*.3));
   const reach=gw*(.13+.03*kick)*(1-Math.min(.5,Math.abs(ax-.5)*.9))*(1-Math.max(0,.3-ay)*.9);
   fly={t0:performance.now()/1000,ax,ay,x:gx+gw*ax,y:gy+gh*ay,kx:gw*kxs,ky:gh*kys,side:(right?side:-side),reach}});
 return run}

// ---- Home Run Derby: tap as the pitch crosses the plate, 10 pitches
function HR(el,done,hud){let n=0,hrs=0,pitch=null,msg='',swung=null,best=0;const N=10;
 const tick=()=>hud(`Pitch ${Math.min(n+1,N)}/${N} · ${hrs} HR · ${hrs*10} pts`);tick();
 const next=now=>{const slow=Math.random()<.28;pitch={t0:now+.7+Math.random()*.8,dur:slow?.95:.55+Math.random()*.12,slow}};
 const run=stage(el,(c,w,h,dt,now)=>{bg(c,w,h);if(!pitch)next(now);const px=w/2,top=h*.2,plate=h*.78;
  c.fillStyle='#14532d';c.beginPath();c.moveTo(w*.1,h);c.lineTo(w*.45,h*.35);c.lineTo(w*.55,h*.35);c.lineTo(w*.9,h);c.fill();
  c.fillStyle='#fff';c.beginPath();c.moveTo(px-16,plate);c.lineTo(px+16,plate);c.lineTo(px+16,plate+8);c.lineTo(px,plate+16);c.lineTo(px-16,plate+8);c.fill();
  c.fillStyle=CL.cyan;c.fillRect(px-8,top-30,16,28);
  const k=(now-pitch.t0)/pitch.dur;let by=k<0?top:top+(plate-top)*k,br=4+10*Math.max(0,Math.min(1,k));
  if(!swung&&k>1.25){msg='STRIKE';swung={now,miss:1};}
  if(!swung||swung.miss){if(k>=0&&k<1.3){c.fillStyle='#fff';c.beginPath();c.arc(px+(pitch.slow?Math.sin(k*6)*6:0),by,br,0,Math.PI*2);c.fill()}}
  else{const q=Math.min(1,(now-swung.now)/1.1);c.fillStyle='#fff';c.beginPath();c.arc(px+swung.dir*q*w*.4,plate-q*h*.7+q*q*h*.25,Math.max(2,10-8*q),0,Math.PI*2);c.fill()}
  c.save();c.translate(px+34,plate-10);c.rotate(swung&&!swung.miss?-1.9:swung?-2.2:-.5);c.fillStyle='#d6a35c';c.fillRect(-4,-70,8,72);c.restore();
  if(msg)txt(c,msg,w/2,h*.5,36,msg.startsWith('HOME')?CL.good:msg==='STRIKE'||msg==='FOUL'?CL.bad:CL.ink);
  if(swung&&now-swung.now>1.3){swung=null;msg='';n++;pitch=null;tick();if(n>=N){run.stop();done(hrs*10,`${hrs} home runs${best?`, longest ${best} ft`:''}.`);return}}
  hint(c,w,h,swung?'':'Tap (or Space) to swing')},()=>{if(swung||!pitch)return;const now=performance.now()/1000,k=(now-pitch.t0)/pitch.dur;
   if(k<.55){msg='STRIKE';swung={now,miss:1};return}
   const err=Math.abs(k-1)*pitch.dur*1000;const ft=Math.round(Math.max(0,440-err*2.6));
   if(err>120){msg=k<1?'FOUL':'STRIKE';swung={now,miss:1};return}
   if(ft>=370){hrs++;best=Math.max(best,ft);msg=`HOME RUN ${ft} FT`}else msg=ft>250?`FLY OUT ${ft} FT`:'GROUNDER';
   swung={now,dir:(k<1?-1:1)*Math.min(1,err/120)};tick()});
 return run}

// ---- Field goal: wind, aim, power; 8 kicks from 25 to 60 yards
function FG(el,done,hud){const D=[25,30,35,40,45,50,55,60],V=[8,10,11,12,13,14,15,17];let i=0,pts=0,phase='aim',aim=0,pow=0,t=0,wind=0,fly=null,msg='';
 const newWind=()=>{wind=Math.round((Math.random()*2-1)*(4+i*2))};newWind();
 const tick=()=>hud(`Kick ${Math.min(i+1,8)}/8 · ${D[Math.min(i,7)]} yd · ${pts} pts`);tick();
 const need=()=>.42+i*.07;
 const run=stage(el,(c,w,h,dt,now)=>{t+=dt;bg(c,w,h);const ux=w/2,uy=h*.22,uw=Math.max(56,120-i*9);
  c.strokeStyle='#facc15';c.lineWidth=6;c.beginPath();c.moveTo(ux-uw/2,uy-90);c.lineTo(ux-uw/2,uy);c.lineTo(ux+uw/2,uy);c.lineTo(ux+uw/2,uy-90);c.moveTo(ux,uy);c.lineTo(ux,uy+60);c.stroke();
  txt(c,`WIND ${wind>0?'→':wind<0?'←':''} ${Math.abs(wind)} MPH`,w/2,h*.47,18,CL.cyan,'center','700');
  if(phase==='aim')aim=osc(t,2+i*.25);if(phase==='pow')pow=osc(t,2.4+i*.25);
  const az=.5-wind*.0115;meter(c,w*.15,h*.78,w*.7,12,aim,[az-.05,az+.05],CL.cyan);txt(c,'AIM (lean into the wind)',w*.15,h*.78-8,14,CL.mute,'left','700');
  meter(c,w*.15,h*.86,w*.7,12,phase==='aim'?0:pow,[need(),Math.min(1,need()+.14)],CL.pink);txt(c,'POWER',w*.15,h*.86-8,14,CL.mute,'left','700');
  let bx=w/2,by=h*.7,s=1;if(fly){const k=Math.min(1,(now-fly.t0)/1);bx=w/2+(fly.x-w/2)*k;by=h*.7+(fly.y-h*.7)*k-Math.sin(k*Math.PI)*60;s=1-.6*k;
   if(k>=1&&!fly.te){fly.te=now;msg=fly.good?'IT\'S GOOD!':fly.short?'SHORT':'NO GOOD';if(fly.good)pts+=V[i];tick()}
   if(fly.te&&now-fly.te>.9){fly=null;i++;msg='';phase='aim';t=0;if(i>=8){run.stop();done(pts,`${pts} points from 8 kicks.`);return}newWind();tick()}}
  c.fillStyle='#92400e';c.beginPath();c.ellipse(bx,by,12*s,8*s,0,0,Math.PI*2);c.fill();
  if(msg)txt(c,msg,w/2,h*.6,34,msg.startsWith('IT')?CL.good:CL.bad);
  hint(c,w,h,phase==='aim'?'Tap to lock the aim':phase==='pow'?'Tap to set the power':'')},(x,y,w,h)=>{if(fly)return;if(phase==='aim'){phase='pow';t=0;return}
   const drift=aim-.5+wind*.0115,uw=Math.max(56,120-i*9),off=drift*w*.9,good=Math.abs(off)<uw/2-6&&pow>=need()&&pow<=need()+.14+.12,short=pow<need();
   phase='fly';fly={t0:performance.now()/1000,x:w/2+off,y:h*.22-(short?-40:40),good,short}});
 return run}

// ---- Hockey shootout: pick a spot while the goalie slides; 5 shots
function SO(el,done,hud){let n=0,g=0,t=0,fly=null,msg='';const N=5;
 const tick=()=>hud(`Shot ${Math.min(n+1,N)}/${N} · ${g*20} pts`);tick();
 const run=stage(el,(c,w,h,dt,now)=>{t+=dt;bg(c,w,h);c.fillStyle='#dbeafe';c.globalAlpha=.08;c.fillRect(0,0,w,h);c.globalAlpha=1;
  const nw=Math.min(w*.7,420),nh=nw*.42,nx=(w-nw)/2,ny=h*.2;c.strokeStyle=CL.bad;c.lineWidth=6;c.strokeRect(nx,ny,nw,nh);c.strokeStyle='rgba(255,255,255,.15)';c.lineWidth=1;for(let i=1;i<8;i++){c.beginPath();c.moveTo(nx+nw*i/8,ny);c.lineTo(nx+nw*i/8,ny+nh);c.stroke()}
  const sp=1.6+n*.45;let gx=nx+nw*(.5+.36*Math.sin(t*sp)),gy=ny+nh*.55;
  if(fly){const k=Math.min(1,(now-fly.t0)/.32);gx=fly.gx+(fly.x-fly.gx)*Math.min(1,k*fly.react);}
  c.fillStyle=CL.cyan;c.fillRect(gx-26,gy-30,52,52);c.fillStyle='#fff';c.beginPath();c.arc(gx,gy-38,12,0,Math.PI*2);c.fill();
  let px=w/2,py=h*.8;if(fly){const k=Math.min(1,(now-fly.t0)/.32);px=w/2+(fly.x-w/2)*k;py=h*.8+(fly.y-h*.8)*k;
   if(k>=1&&!fly.te){fly.te=now;const inN=fly.x>nx+6&&fly.x<nx+nw-6&&fly.y>ny+6&&fly.y<ny+nh;const post=Math.min(fly.x-nx,nx+nw-fly.x)<nw*.12,hit=Math.abs(fly.x-gx)<(post?30:40)&&fly.y>gy-52;msg=!inN?'WIDE':hit?'SAVE':'GOAL!';if(msg==='GOAL!')g++;tick()}
   if(fly.te&&now-fly.te>.8){fly=null;n++;msg='';tick();if(n>=N){run.stop();done(g*20,`${g} of ${N} shootout goals.`);return}}}
  c.fillStyle='#111';c.beginPath();c.ellipse(px,py,10,5,0,0,Math.PI*2);c.fill();c.strokeStyle='#fff';c.lineWidth=1;c.stroke();
  if(msg)txt(c,msg,w/2,ny+nh+60,36,msg==='GOAL!'?CL.good:CL.bad);
  hint(c,w,h,fly?'':'Tap a spot in the net')},(x,y,w,h)=>{if(fly)return;if(x<0){x=w/2;y=h*.3}
   const nw=Math.min(w*.7,420),nh=nw*.42,nx=(w-nw)/2,ny=h*.2,sp=1.6+n*.45,gx=nx+nw*(.5+.36*Math.sin(t*sp));
   fly={t0:performance.now()/1000,x,y,gx,react:.55+n*.09}});
 return run}

// ---------------------------------------------------------------- the knowledge games (BFS's own data files)
async function pool(){const T=B.TEAMS,[Ds,Fs]=await Promise.all([Promise.all(T.map(s=>B.data(s))),Promise.all(['nba','nhl','mlb'].map(s=>B.data(s+'_fantasy')))]);
 const teams=[];T.forEach((s,i)=>{const D=Ds[i];if(!D||!D.order)return;const coll=B.SP[s].coll;D.order.slice(0,coll?40:99).forEach(t=>{const m=D.teams[t];if(m&&m.n)teams.push({s,id:t,n:m.n,logo:m.logo,m,D})})});
 const players=[];['nba','nhl','mlb'].forEach((s,i)=>{const F=Fs[i];if(!F)return;F.players.slice(0,200).forEach(p=>players.push(Object.assign({s},p)))});return {teams,players,Ds,T}}
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const rnd=a=>a[Math.floor(Math.random()*a.length)];
function card(el,html){el.innerHTML=`<div class="pq">${html}</div>`}

// ---- Higher or Lower
function HL(el,done,hud){let streak=0,alive=true;
 (async()=>{const P=await pool();
  const stats=[{n:'BFS Power',u:o=>o.m.P,f:v=>BFSC.sgn(v,2),src:'teams',sub:o=>`${B.SP[o.s].s||B.SP[o.s].n} · ${o.m.rec}`},{n:'Wins this season',u:o=>o.m.w,f:v=>v,src:'teams',filter:o=>o.m.w!=null&&!B.isSoc(o.s),sub:o=>`${B.SP[o.s].s||B.SP[o.s].n}`},
   {n:'Points this season',u:o=>o.m.pts,f:v=>v,src:'teams',filter:o=>B.isSoc(o.s)&&o.m.pts!=null,sub:o=>B.SP[o.s].n},{n:'Fantasy points per game',u:p=>p.fp,f:v=>(+v).toFixed(1),src:'players',sub:p=>`${(p.s||'').toUpperCase()} · ${p.tm||''} ${p.pos||''}`}];
  const draw=()=>{if(!alive)return;const S=rnd(stats),L=(S.src==='teams'?P.teams:P.players).filter(o=>(!S.filter||S.filter(o))&&S.u(o)!=null);
   const sameSport=S.src==='teams'?rnd(L).s:null;const L2=sameSport?L.filter(o=>o.s===sameSport):L;let a=rnd(L2),b=rnd(L2),k=0;while((b===a||S.u(a)===S.u(b))&&k++<30)b=rnd(L2);
   const name=o=>o.n,img=o=>o.logo?`<img src="${E(o.logo)}" alt="" loading="lazy" onerror="this.remove()">`:'';
   hud(`Streak ${streak} · ${Math.min(150,streak*10)} pts`);
   card(el,`<div class="hlstat">${E(S.n)}</div><div class="hlrow"><div class="hlc">${img(a)}<b>${E(name(a))}</b><small>${E(S.sub(a))}</small><span class="hlv">${E(String(S.f(S.u(a))))}</span></div><div class="hlvs">vs</div><div class="hlc">${img(b)}<b>${E(name(b))}</b><small>${E(S.sub(b))}</small><span class="hlv">?</span></div></div>
   <div class="pgbtns"><button class="btn" data-hl="1" type="button">Higher</button><button class="btn" data-hl="-1" type="button">Lower</button></div>`);
   el.querySelectorAll('[data-hl]').forEach(x=>x.onclick=()=>{const up=+x.dataset.hl>0,ok=up?S.u(b)>S.u(a):S.u(b)<S.u(a);el.querySelectorAll('.hlv')[1].textContent=String(S.f(S.u(b)));el.querySelectorAll('[data-hl]').forEach(y=>y.disabled=true);
    el.querySelector('.hlrow').classList.add(ok?'good':'bad');if(ok){streak++;if(streak>=15){setTimeout(()=>done(150,'A perfect 15 in a row.'),700);return}setTimeout(draw,800)}else setTimeout(()=>done(streak*10,`${streak} in a row.`),1000)})};
  draw()})();return {stop(){alive=false}}}

// ---- Guess the Player
function GP(el,done,hud){let alive=true;
 (async()=>{const P=await pool();const L=P.players.filter(p=>p.n&&p.tm);if(!L.length){card(el,'<p>Player data is not loaded right now.</p>');return}
  const p=rnd(L.slice(0,150));const SK={nba:['PTS','REB','AST'],nhl:['G','A','SOG','W','SV%'],mlb:['HR','RBI','AVG','W','ERA','K']}[p.s]||[];
  const line=SK.filter(k=>(p.season||{})[k]!=null).slice(0,3).map(k=>`${k} ${(+p.season[k]).toFixed(k==='AVG'||k==='SV%'?3:k==='ERA'?2:1)}`).join(' · ');
  const statTxt=(line?`This season: ${line}${p.s==='nba'?' a game':''}`:'')+(p.fp!=null?` · ${(+p.fp).toFixed(1)} fantasy points a game`:'');
  const clues=[`${p.s.toUpperCase()} · ${p.pos||'player'}`,`Plays for ${p.tm}`,statTxt+(p.rk_pa?` · ranked ${p.rk_pa} in BFS fantasy`:''),`Initials: ${p.n.split(' ').map(x=>x[0]).join('. ')}.`,`Last name has ${p.n.split(' ').slice(-1)[0].length} letters and starts with ${p.n.split(' ').slice(-1)[0][0]}`];
  let shown=1;const pts=()=>Math.max(20,100-(shown-1)*20);
  const paint=(msg)=>{if(!alive)return;hud(`Clue ${shown}/5 · worth ${pts()} pts`);
   card(el,`<ol class="gpc">${clues.slice(0,shown).map(c=>`<li>${E(c)}</li>`).join('')}</ol><div class="gpin"><input id="gpq" placeholder="Type a name" autocomplete="off"><div id="gpac" class="gpac"></div></div>${msg?`<p class="bmut">${msg}</p>`:''}<div class="pgbtns"><button class="ghost" id="gpmore" type="button"${shown>=5?' disabled':''}>Next clue</button><button class="ghost" id="gpgive" type="button">Give up</button></div>`);
   const q=$('gpq'),ac=$('gpac');q.focus();
   q.oninput=()=>{const v=q.value.toLowerCase().trim();ac.innerHTML=v.length<2?'':L.filter(x=>x.n.toLowerCase().includes(v)).slice(0,6).map(x=>`<button type="button" data-n="${E(x.id)}">${E(x.n)} <small>${E(x.s.toUpperCase())} ${E(x.tm)}</small></button>`).join('');
    ac.querySelectorAll('[data-n]').forEach(bn=>bn.onclick=()=>{if(String(bn.dataset.n)===String(p.id)){done(pts(),`${p.n}, in ${shown} clue${shown>1?'s':''}.`)}else{if(shown<5)shown++;paint(`Not ${E(bn.textContent.split(' ').slice(0,2).join(' '))}.`)}})};
   $('gpmore').onclick=()=>{shown=Math.min(5,shown+1);paint()};$('gpgive').onclick=()=>done(0,`It was ${p.n} (${p.tm}).`)};
  paint()})();return {stop(){alive=false}}}

// ---- Trivia Blitz: questions computed from today's data
function TR(el,done,hud){let alive=true,score=0,i=0,end=0,timer=0;
 (async()=>{const P=await pool();const Q=[];
  P.T.forEach((s,k)=>{const D=P.Ds[k];if(!D||!D.order||D.order.length<4)return;const nm=t=>D.teams[t].n,lab=B.SP[s].s||B.SP[s].n;
   const opts=a=>shuffle([a,...shuffle(D.order.filter(t=>t!==a).slice(0,12)).slice(0,3)]).map(nm);
   Q.push({q:`Who is No. 1 in BFS ${lab} Power right now?`,a:nm(D.order[0]),o:opts(D.order[0])});
   if(!B.isSoc(s)&&D.teams[D.order[0]].w!=null){const bw=D.order.slice().sort((x,y)=>(D.teams[y].w-D.teams[y].l)-(D.teams[x].w-D.teams[x].l))[0];Q.push({q:`Which ${lab} team has the best record (wins minus losses)?`,a:nm(bw),o:opts(bw)})}
   if(B.isSoc(s)){const lp=D.order.slice().sort((x,y)=>(D.teams[y].pts-D.teams[x].pts)||(D.teams[y].gd-D.teams[x].gd))[0];Q.push({q:`Who is top of the ${B.SP[s].n} table on points?`,a:nm(lp),o:opts(lp)})}
   const lo=D.order[D.order.length-1];Q.push({q:`Who is last in BFS ${lab} Power?`,a:nm(lo),o:opts(lo)})});
  ['nba','nhl','mlb'].forEach(s=>{const L=P.players.filter(p=>p.s===s);if(L.length<8)return;const b=L.slice().sort((x,y)=>y.fp-x.fp)[0];Q.push({q:`Who leads ${s.toUpperCase()} players in BFS fantasy points per game?`,a:b.n,o:shuffle([b.n,...shuffle(L.slice(1,25)).slice(0,3).map(x=>x.n)])})});
  const qs=shuffle(Q).slice(0,10);end=performance.now()+60000;
  const clock=()=>{if(!alive)return;const left=Math.max(0,Math.ceil((end-performance.now())/1000));hud(`${left}s · ${i}/10 · ${score} pts`);if(left<=0){alive=false;done(score,`${score/10} right in 60 seconds.`);return}timer=setTimeout(clock,250)};clock();
  const ask=()=>{if(!alive)return;if(i>=qs.length){alive=false;clearTimeout(timer);done(score,`${score/10} of ${qs.length} right.`);return}const q=qs[i];
   card(el,`<div class="trq">${E(q.q)}</div><div class="tro">${[...new Set(q.o)].map(o=>`<button class="ghost" type="button" data-o="${E(o)}">${E(o)}</button>`).join('')}</div>`);
   el.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{const ok=b.dataset.o===q.a;b.classList.add(ok?'good':'bad');if(ok)score+=10;else{const r=[...el.querySelectorAll('[data-o]')].find(x=>x.dataset.o===q.a);if(r)r.classList.add('good')}el.querySelectorAll('[data-o]').forEach(x=>x.disabled=true);i++;setTimeout(ask,ok?450:900)})};
  ask()})();return {stop(){alive=false;clearTimeout(timer)}}}

// ---- Daily Grid (NBA): rows are teams, columns are stat lines; one puzzle a day, the same for everyone
function GR(el,done,hud){let alive=true;
 (async()=>{const F=await B.data('nba_fantasy');const L=(F&&F.players||[]).filter(p=>p.tm&&p.n);if(L.length<60){card(el,'<p>NBA player data is not loaded right now.</p>');return}
  const day=B.etDay(),seed=[...day].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);let s=seed;const R=()=>(s=(s*1664525+1013904223)>>>0)/4294967296;
  const v=(p,k)=>{const x=(p.season||{})[k];return x!=null?+x:null};
  const C=[['PTS',15,'15+ points'],['REB',7,'7+ rebounds'],['AST',5,'5+ assists'],['3PM',2,'2+ threes'],['STL',1.2,'1.2+ steals'],['BLK',1,'1+ block'],['PTS',22,'22+ points']].filter(([k])=>L.some(p=>v(p,k)!=null));
  const fits=(p,t,c)=>p.tm===t&&v(p,c[0])!=null&&v(p,c[0])>=c[1];
  let rows,cols,k=0;
  do{const tms=[...new Set(L.map(p=>p.tm))];rows=[];while(rows.length<3){const t=tms[Math.floor(R()*tms.length)];if(!rows.includes(t))rows.push(t)}cols=[];while(cols.length<3){const c=C[Math.floor(R()*C.length)];if(!cols.includes(c))cols.push(c)}k++}
  while(k<200&&!rows.every(t=>cols.every(c=>L.some(p=>fits(p,t,c)))));
  if(!rows.every(t=>cols.every(c=>L.some(p=>fits(p,t,c))))){card(el,'<p>Today\'s grid could not be built. Try again tomorrow.</p>');return}
  const used=new Set(),cell={};let left=9,active=null;
  const paint=()=>{if(!alive)return;const got=Object.keys(cell).length;hud(`${got}/9 · ${got*20+(got===9?20:0)} pts`);
   card(el,`<div class="grd"><span></span>${cols.map(c=>`<b>${E(c[2])}</b>`).join('')}${rows.map((t,i)=>`<b>${E(t)}</b>${cols.map((c,j)=>{const x=cell[i+'_'+j];return `<button type="button" class="grc${x?' ok':''}" data-c="${i}_${j}"${x?' disabled':''}>${x?E(x):'?'}</button>`}).join('')}`).join('')}</div>
   ${active?`<div class="gpin"><input id="grq" placeholder="Player for ${E(rows[+active.split('_')[0]])} with ${E(cols[+active.split('_')[1]][2])}" autocomplete="off"><div id="grac" class="gpac"></div></div>`:'<p class="bmut">Tap a square. Each player can be used once. Season averages from BFS\'s NBA fantasy data.</p>'}
   <div class="pgbtns"><button class="ghost" id="grdone" type="button">Finish</button></div><p class="bmut">Guesses left: ${left}</p>`);
   el.querySelectorAll('[data-c]').forEach(b=>b.onclick=()=>{active=b.dataset.c;paint()});$('grdone').onclick=fin;
   const q=$('grq');if(q){q.focus();q.oninput=()=>{const t=q.value.toLowerCase().trim();$('grac').innerHTML=t.length<2?'':L.filter(p=>p.n.toLowerCase().includes(t)).slice(0,6).map(p=>`<button type="button" data-p="${E(p.id)}">${E(p.n)} <small>${E(p.tm)}</small></button>`).join('');
    $('grac').querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{const p=L.find(x=>String(x.id)===b.dataset.p),[i,j]=active.split('_').map(Number);left--;
     if(p&&!used.has(p.id)&&fits(p,rows[i],cols[j])){cell[active]=p.n;used.add(p.id);toast(`${E(p.n)} fits.`,'good')}else toast(p&&used.has(p.id)?'Already used.':'Not a fit.','bad');
     active=null;if(left<=0||Object.keys(cell).length===9)fin();else paint()})}}};
  const fin=()=>{if(!alive)return;alive=false;const got=Object.keys(cell).length;done(got*20+(got===9?20:0),`${got} of 9 squares.`)};
  paint()})();return {stop(){alive=false}}}

// ---- Pick'em: today's games across sports, saved on this device and in your account; scored after the games
function PICK(el,done,hud){let alive=true;
 (async()=>{const day=B.etDay(),L=['nba','nhl','nfl','ncaaf','ncaam','mlb','wnba','epl','laliga','bund','seriea','ligue1','mls'];
  const boards=await Promise.all(L.map(async s=>{const [G,D]=await Promise.all([B.scoreboard(s,day).catch(()=>[]),B.data(s)]);return G.filter(g=>g.h&&g.a&&g.state==='pre').slice(0,8).map(g=>({s,g,D}))}));
  const games=boards.flat().slice(0,30);const key='bfs_picks_'+day,mine=LS(key)||{};
  const odds=x=>{if(B.isSoc(x.s)){const o=B.bfsOdds3(x.s,x.g,x.D);return o?{h:o.h,a:o.a,d:o.d}:null}const p=B.bfsOdds(x.s,x.g,x.D);return p==null?null:{h:p,a:1-p}};
  const pay=p=>p?Math.min(40,Math.round(10*.5/Math.max(p,.125))):10;
  const paint=()=>{if(!alive)return;hud(`${Object.keys(mine).length} picks today`);
   card(el,`<p class="bmut">Pick the winner of each game before it starts. A right pick pays 10 points at even odds and more for the teams BFS doubted (up to 40). Picks are scored once the games finish.${signedIn()?'':' Sign in so your picks count for points.'}</p>
   <div class="pklist">${games.map(x=>{const o=odds(x),g=x.g,k=x.s+':'+g.id,cur=mine[k];const side=(t,p,w)=>`<button type="button" class="pkb${cur===w?' on':''}" data-k="${k}" data-w="${w}"><img src="${E(t.logo||'')}" alt="" onerror="this.remove()"><b>${E(t.ab||t.n)}</b><small>${p!=null?Math.round(p*100)+'% · pays '+pay(p):''}</small></button>`;
    return `<div class="pkg"><small>${E(B.SP[x.s].s||B.SP[x.s].n)} · ${new Date(g.date).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</small><div class="pkrow">${side(g.a,o&&o.a,'a')}${o&&o.d!=null?`<button type="button" class="pkb pkd${cur==='d'?' on':''}" data-k="${k}" data-w="d"><b>Draw</b><small>${Math.round(o.d*100)}% · pays ${pay(o.d)}</small></button>`:''}${side(g.h,o&&o.h,'h')}</div></div>`}).join('')||'<p>No games left to pick today. Come back tomorrow.</p>'}</div>
   <div class="pgbtns"><button class="btn" id="pkdone" type="button">Save picks</button></div>`);
   el.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{mine[b.dataset.k]=b.dataset.w;LS(key,mine);paint()});
   $('pkdone').onclick=async()=>{await savePicks(day,mine,games,odds).catch(()=>{});closeGame();toast(`Saved ${Object.keys(mine).length} picks. They are scored when the games finish.`,'good')}};
  paint()})();return {stop(){alive=false}}}
async function savePicks(day,mine,games,odds){if(!signedIn()||!(await rulesLive()))return;const W2=[];
 for(const [k,w] of Object.entries(mine)){const x=games.find(y=>y.s+':'+y.g.id===k);if(!x)continue;const o=odds(x);W2.push(upd(`picks/${uid()}/p/${k.replace(':','_')}`,{s:x.s,g:String(x.g.id),w,p:o?(w==='h'?o.h:w==='a'?o.a:o.d):null,day},null,['at']))}
 if(W2.length)await fsCommit(W2)}
function DFS(el){card(el,`<p><b>Daily Draft is almost ready.</b> It scores lineups on real box scores after the games, which needs BFS's scoring job switched on. Until then, try Spin Draft in the NFL tools or the arcade.</p><div class="pgbtns"><a class="btn" href="#draft">Spin Draft</a></div>`);return {stop(){}}}
const GAMES={ft:FT,pk:PK,hr:HR,fg:FG,so:SO,hl:HL,gp:GP,tr:TR,gr:GR,pick:PICK,dfs:DFS};

// ------------------------------------------------------------------ the header points badge and sign-in refresh
function badge(){const acc=$('accbtn');if(!acc||$('ptsbadge'))return;const a=document.createElement('a');a.id='ptsbadge';a.className='ptsb';a.href='#s/play/games';a.hidden=true;a.title='Your BFS points';acc.before(a)}
badge();let lastU=null;setInterval(()=>{const u=signedIn()?uid():null;if(u!==lastU){lastU=u;W.doc=null;W.best=null;if(u)wallet().catch(()=>{});else{paintPts();applyMine()}}},1500);
window.BFSPLAY={G,ITEM,SHOP,wallet,award,cos,nameHtml,framed,walletOf,openGame,weekNow,live:()=>W.live===true};
rulesLive().catch(()=>{});
// this file loads after the first page is drawn: if that page was a Play page, draw it again now that its views exist
if(st.sport==='play'&&document.body.dataset.tab==='hub')B.refresh();
})();
