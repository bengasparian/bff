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
 ft:{n:'Free Throw',sp:'nba',k:'arcade',max:100,gap:25,d:'Hold to load the shot, release in the green while the rim sways. Swish 10, make 8. The window shrinks every shot.'},
 pk:{n:'Penalty Shootout',sp:'soccer',k:'arcade',max:100,gap:25,d:'Press where you want it, hold for power, release. Strike it clean into a corner and the keeper can\'t get there.'},
 hr:{n:'Home Run Derby',sp:'mlb',k:'arcade',max:100,gap:25,d:'Read the windup: fastball, changeup or curve. Time the swing to the plate; perfect contact goes 445 feet.'},
 fg:{n:'Field Goal',sp:'nfl',k:'arcade',max:100,gap:25,d:'Aim into the wind, then hit the power window; too much hooks it. 25 to 60 yards.'},
 so:{n:'Shootout',sp:'nhl',k:'arcade',max:100,gap:20,d:'The goalie glides post to post. Shoot where he isn\'t; top shelf beats the pads.'},
 spin:{n:'Spin Draft',sp:'all',k:'arcade',max:100,gap:60,d:'NFL, NBA, NHL or MLB: spin a real team, draft one of its players, fill your lineup, then play a full season against the real league.'},
 hl:{n:'Higher or Lower',sp:'all',k:'know',max:150,gap:20,d:'Pick a sport. Real BFS numbers two at a time: higher or lower? 10 a right answer, up to 15 in a row.'},
 gp:{n:'Guess the Player',sp:'all',k:'know',max:100,gap:20,d:'Pick a sport. Clues one at a time: position, team, stat line, initials. Fewer clues, more points.'},
 tr:{n:'Trivia Blitz',sp:'all',k:'know',max:100,gap:30,d:'Pick a sport. 10 questions from today\'s real numbers in 60 seconds. 10 a right answer.'},
 gr:{n:'Daily Grid',sp:'nba',k:'know',max:200,gap:72000,d:'Nine squares, each a team and a stat. Name a player who fits each one. One puzzle a day.'},
 pick:{n:"Pick'em",sp:'all',k:'predict',srv:1,d:"Pick today's winners. A right pick pays more the less BFS believed in it (up to 40 a game)."},
 dfs:{n:'Daily Draft',sp:'nba',k:'fantasy',srv:1,d:'Five players under the cap for tonight\'s games, scored on their real box scores.'},
};
const KINDS=[['arcade','Arcade','Timing and aim. Pure skill, a minute a game.'],['know','Know your stuff','Built from BFS\'s real, current numbers.'],['predict','Predict','Picks on real games, scored when they finish.'],['fantasy','Fantasy','Draft and score on real stats.']];
const SPI=s=>`<svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[s]||B.ICON.all}</svg>`;

// ------------------------------------------------------------------ the shop (id = category_name_price; the rules read the price from the id)
// every item's price is part of its id (cat_name_price), which is how the database rules check what a purchase costs.
// Tiers go by price; GOAT items take about a thousand perfect games, so very few people will ever own one.
const SHOP=[
 ['av','Avatars','Animated BFS avatars for your profile and posts',[['spraycan',500,'Spray can'],['sneaker',700,'Kicks'],['boombox',900,'Boombox'],['hoop',1200,'Swish'],['puck',1200,'Snipe'],['cap',1500,'Ball cap'],['headphones',2000,'Pregame'],['flame',2500,'Heat check'],['bolt',3000,'Lightning'],['shades',4000,'Too cool'],['rocket',6000,'Liftoff'],['trophy',8000,'Hardware'],['crown',12000,'Crown'],['comet',15000,'Comet'],['wings',20000,'Wings'],['diamond',30000,'Diamond'],['phoenix',45000,'Phoenix'],['goat',100000,'GOAT']]],
 ['fr','Frames','A ring around your avatar everywhere it shows',[['tape',500,'Caution tape'],['neon',900,'Neon'],['spray',1500,'Spray ring'],['ice',2500,'Frostbite'],['glitch',4000,'Misprint'],['fire',7000,'On fire'],['gold',12000,'Gold chain'],['rainbow',25000,'Prism'],['diamond',40000,'Ice out'],['goat',75000,'GOAT ring']]],
 ['ne','Name effects','How your username looks in Community',[['neon',800,'Neon sign'],['spray',1200,'Spray tag'],['ice',2000,'Ice cold'],['glitch',3000,'Misprint'],['chrome',6000,'Chrome'],['gold',12000,'Gold'],['rainbow',20000,'Prism'],['fire',30000,'Flames'],['goat',90000,'GOAT']]],
 ['tt','Titles','A word after your name',[['rookie',300,'Rookie'],['starter',500,'Starter'],['gymrat',700,'Gym Rat'],['scout',900,'Scout'],['sixth',1200,'Sixth Man'],['coach',2000,'Coach'],['sharp',3500,'Sharp'],['closer',5000,'Closer'],['allstar',8000,'All-Star'],['oracle',12000,'Oracle'],['mvp',20000,'MVP'],['hof',35000,'Hall of Famer'],['legend',45000,'Legend'],['goat',150000,'The GOAT']]],
 ['bd','Badges','Up to three show on your profile',[['hooper',500,'Hooper'],['gridiron',500,'Gridiron'],['puck',500,'Puckhead'],['slugger',500,'Slugger'],['futbol',500,'Fútbol'],['octagon',600,'Fight night'],['campus',600,'Campus'],['brain',1500,'Big brain'],['clutch',2500,'Clutch'],['ice',4000,'Ice veins'],['sharp',6000,'Sharp'],['champ',15000,'Champ'],['goat',100000,'GOAT']]],
 ['th','Themes','Repaint the whole site (only you see it)',[['lime',600,'Classic lime'],['concrete',900,'Concrete'],['ice',1500,'Ice'],['vice',2500,'Vice'],['blood',3500,'Blood orange'],['midnight',5000,'Midnight'],['matrix',8000,'Matrix'],['sunset',12000,'Sunset strip'],['gold',30000,'Black and gold'],['goat',120000,'GOAT']]],
 ['fl','Post flair','A sticker on your posts',[['bolt',300,'Bolt'],['ice',300,'Ice cold'],['fire',400,'Fire'],['hundred',500,'Hundred'],['target',800,'Bullseye'],['rocket',1200,'Rocket'],['brain',1500,'Big brain'],['crown',3000,'Crown'],['gem',6000,'Gem'],['goat',50000,'GOAT']]],
 ['bn','Banners','The top of your profile',[['wall',500,'Brick wall'],['court',800,'Hardwood'],['pitch',800,'The pitch'],['rink',800,'The rink'],['diamond',800,'The diamond'],['gridiron',900,'The gridiron'],['city',2500,'Night city'],['aurora',6000,'Aurora'],['stadium',10000,'Under the lights'],['goat',80000,'GOAT']]],
 ['ce','Celebrations','What happens when you set a new best',[['confetti',400,'Confetti'],['stars',700,'Stars'],['spray',1200,'Paint splats'],['lightning',3000,'Lightning'],['fireworks',6000,'Fireworks'],['goat',60000,'GOAT parade']]]];
const TIERS=[[50000,'goat','GOAT'],[15000,'legend','Legendary'],[5000,'epic','Epic'],[1000,'rare','Rare'],[0,'common','Common']];
const tierOf=p=>TIERS.find(t=>p>=t[0]);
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
 d._uid=uid();d.last=d.last||{};d.items=d.items||[];d.eq=d.eq||{};if(ADMW(uid()))d.__adm=true;W.doc=d;W.cache.set(uid(),d);applyMine();paintPts();return d}
// one play's points: written with the time the server stamps (the rules check it against the game's minimum gap)
async function award(g,score,onWait){
 const def=G[g],pts=Math.max(0,Math.min(def.max,Math.round(score||0)));
 const best=LS('bfs_best')||{};const isBest=pts>(best[g]||0);if(isBest){best[g]=pts;LS('bfs_best',best)}
 const w=await wallet().catch(()=>null);
 if(!w)return {pts,saved:false,isBest,why:!signedIn()?'signin':'practice'};
 if(!pts)return {pts:0,saved:true,isBest:false};
 // back-to-back plays: the database pays a game at most once per real play's length, so wait out the rest of it
 const last=w.last[g]&&new Date(w.last[g]).getTime(),wait=last?def.gap*1000-(Date.now()-last)+2500:0;
 if(wait>0){if(wait>120000)return {pts,saved:false,isBest,why:'fast'};if(onWait)onWait(Math.ceil(wait/1000));await new Promise(r=>setTimeout(r,wait))}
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
async function walletOf(u){if(!u||!W.live)return null;if(W.cache.has(u))return W.cache.get(u);const p=getDoc('wallets/'+u).catch(()=>null);W.cache.set(u,p);const d=await p;if(d&&ADMW(u))d.__adm=true;W.cache.set(u,d);return d}
// the site owner's account (accounts.json "admins") owns every item: the database rules let it equip anything without buying
const ADMW=u=>typeof ADMINS!=='undefined'&&ADMINS.has(String(u||''));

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
Object.assign(AVS,{ hoop:['#f97316','#7c3aed','<rect x="16" y="12" width="32" height="20" rx="2" fill="#fff" opacity=".9"/><rect x="26" y="18" width="12" height="9" fill="none" stroke="#f97316" stroke-width="2"/><path d="M24 32h16" stroke="#ff4fd8" stroke-width="3"/><path d="M26 33l2 9h8l2-9M30 33v9M34 33v9" stroke="#fff" stroke-width="1.5" fill="none"/><circle class="prise" cx="32" cy="50" r="6" fill="#fff"/>'],
 puck:['#0ea5e9','#e2e8f0','<path d="M18 12l14 30h16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><ellipse class="pz1" cx="44" cy="50" rx="7" ry="3" fill="#0b1120"/>'],
 cap:['#ef4444','#1d4ed8','<path d="M16 38c0-12 7-20 16-20s16 8 16 20z" fill="#fff"/><path d="M14 38h40c0 3-3 5-8 5H14z" fill="#fff" opacity=".85"/><path d="M32 18v20" stroke="#ef4444" stroke-width="1.5"/><circle cx="32" cy="18" r="2" fill="#ef4444"/>'],
 headphones:['#7c3aed','#ff4fd8','<path d="M16 38v-6a16 16 0 0 1 32 0v6" stroke="#fff" stroke-width="4" fill="none"/><rect class="pbeat" x="12" y="34" width="9" height="14" rx="3" fill="#fff"/><rect class="pbeat" x="43" y="34" width="9" height="14" rx="3" fill="#fff"/>'],
 shades:['#facc15','#f97316','<circle cx="32" cy="34" r="16" fill="#fff"/><path d="M17 30h30v3c0 4-3 6-7 6s-6-2-7-5h-2c-1 3-3 5-7 5s-7-2-7-6z" fill="#0b1120"/><path class="pshine" d="M21 31l4 0M38 31l4 0" stroke="#fff" stroke-width="1.5"/><path d="M26 43c3 2 9 2 12 0" stroke="#0b1120" stroke-width="2" fill="none"/>'],
 trophy:['#eab308','#7c3aed','<g class="pbob"><path d="M22 14h20v10a10 10 0 0 1-20 0z" fill="#fff"/><path d="M22 17h-6c0 6 3 9 7 9M42 17h6c0 6-3 9-7 9" stroke="#fff" stroke-width="2.5" fill="none"/><rect x="29" y="34" width="6" height="7" fill="#fff"/><rect x="23" y="41" width="18" height="6" rx="1.5" fill="#fff"/></g><path class="pshine" d="M26 16v8" stroke="#eab308" stroke-width="2"/>'],
 comet:['#1e1b4b','#22d3ee','<path class="pshine" d="M10 54L36 28" stroke="#22d3ee" stroke-width="7" stroke-linecap="round" opacity=".55"/><path d="M14 52L36 30" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".8"/><circle class="pbob" cx="40" cy="24" r="9" fill="#fff"/>'],
 phoenix:['#f97316','#ff4fd8','<g class="pflap"><path d="M32 36C24 24 12 22 6 26c8 1 12 5 14 9-6-1-10 1-12 5 7-2 12-1 16 2z" fill="#fff"/><path d="M32 36c8-12 20-14 26-10-8 1-12 5-14 9 6-1 10 1 12 5-7-2-12-1-16 2z" fill="#fff"/></g><path class="pflk" d="M32 30c3 3 4 7 0 16-4-9-3-13 0-16z" fill="#facc15"/><circle cx="32" cy="26" r="4" fill="#fff"/>'],
});
function avShop(id,size){const k=String(id).split('_')[1],a=AVS[k];if(!a)return null;
 return `<svg class="uav uavx" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="sg${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a[0]}"/><stop offset="1" stop-color="${a[1]}"/></linearGradient></defs><circle cx="32" cy="32" r="32" fill="url(#sg${k})"/><path d="M6 46c8-3 14 2 22-1s14-5 30 1v6H6z" fill="#000" opacity=".18"/>${a[2]}</svg>`}
// the page's avatar function learns the shop avatars
window.BFSAVX=avShop;
const FLAIR={bolt:'⚡',ice:'🧊',fire:'🔥',hundred:'💯',target:'🎯',rocket:'🚀',brain:'🧠',crown:'👑',gem:'💎',goat:'🐐'};
const BADGE={hooper:['🏀','Hooper'],gridiron:['🏈','Gridiron'],puck:['🏒','Puckhead'],slugger:['⚾','Slugger'],futbol:['⚽','Fútbol'],octagon:['🥊','Fight night'],campus:['🎓','Campus'],brain:['🧠','Big brain'],clutch:['⏱️','Clutch'],ice:['🧊','Ice veins'],sharp:['🎯','Sharp'],champ:['🏆','Champ'],goat:['🐐','GOAT']};
const kOf=id=>String(id||'').split('_')[1]||'';
// ------------------------------------------------------------------ Moments: collectible cards of the greatest moments in sports (they fill the trophy case on your profile)
// [key, price, title, sport emoji, date, the story in a sentence]
const MOMENTS=[
 ['robinson',2500,'Jackie Robinson debuts','⚾','April 15, 1947','Jackie Robinson plays first base for the Brooklyn Dodgers and breaks Major League Baseball\'s color line.'],
 ['wilt100',3000,'Wilt scores 100','🏀','March 2, 1962','Wilt Chamberlain scores 100 points for the Philadelphia Warriors against the Knicks in Hershey, Pennsylvania, still the NBA record.'],
 ['guarantee',3000,'Namath\'s guarantee','🏈','January 12, 1969','Joe Namath guarantees a win, and the AFL\'s Jets beat the NFL\'s Colts 16-7 in Super Bowl III.'],
 ['orr',3000,'Bobby Orr flies','🏒','May 10, 1970','Bobby Orr scores in overtime against St. Louis and flies through the air as the Bruins win the Stanley Cup.'],
 ['immaculate',3500,'The Immaculate Reception','🏈','December 23, 1972','Franco Harris scoops a deflected pass off his shoelaces and scores: Steelers 13, Raiders 7 in the playoffs.'],
 ['hank715',3500,'Hank Aaron\'s 715th','⚾','April 8, 1974','Hank Aaron homers off Al Downing for No. 715 and passes Babe Ruth as baseball\'s home run king.'],
 ['rumble',4000,'The Rumble in the Jungle','🥊','October 30, 1974','Muhammad Ali leans on the ropes, lets George Foreman punch himself out, and knocks him out in the eighth round in Kinshasa.'],
 ['miracle',5000,'The Miracle on Ice','🏒','February 22, 1980','A team of American college players beats the Soviet Union 4-3 at the Lake Placid Olympics.'],
 ['thecatch',4000,'The Catch','🏈','January 10, 1982','Joe Montana throws, Dwight Clark leaps in the back of the end zone, and the 49ers beat Dallas 28-27 to reach the Super Bowl.'],
 ['great92',4000,'Gretzky\'s 92','🏒','1981-82 season','Wayne Gretzky scores 92 goals in one season, an NHL record nobody has come close to since.'],
 ['flutie',3000,'Flutie\'s Hail Mary','🏈','November 23, 1984','Doug Flutie\'s last-second heave finds Gerard Phelan: Boston College 47, Miami 45.'],
 ['handofgod',5000,'The Hand of God and the Goal of the Century','⚽','June 22, 1986','Diego Maradona scores twice in four minutes against England at the World Cup: one with his hand, one past five defenders.'],
 ['gibson',4000,'Gibson\'s home run','⚾','October 15, 1988','A hobbling Kirk Gibson pinch-hits and homers off Dennis Eckersley to win Game 1 of the World Series for the Dodgers.'],
 ['theshot',5000,'The Shot','🏀','May 7, 1989','Michael Jordan hangs in the air over Craig Ehlo and hits at the buzzer: Bulls 101, Cavaliers 100.'],
 ['douglas',4000,'Douglas shocks Tyson','🥊','February 11, 1990','Buster Douglas, a 42-to-1 underdog, knocks out the unbeaten Mike Tyson in the tenth round in Tokyo.'],
 ['laettner',4000,'Laettner\'s shot','🏀','March 28, 1992','Grant Hill throws the length of the floor, Christian Laettner turns and scores: Duke 104, Kentucky 103 in overtime.'],
 ['leslie',3000,'The first WNBA dunk','🏀','July 30, 2002','Lisa Leslie of the Los Angeles Sparks dunks on a breakaway against the Miami Sol, the first dunk in WNBA history.'],
 ['reverse',5000,'The Reverse of the Curse','⚾','October 2004','Down 3-0 to the Yankees, the Red Sox win four straight, the first team in baseball history to come back from 0-3, and go on to win the World Series.'],
 ['kobe81',4000,'Kobe\'s 81','🏀','January 22, 2006','Kobe Bryant scores 81 points against the Toronto Raptors, the second-most in NBA history.'],
 ['helmet',5000,'The Helmet Catch','🏈','February 3, 2008','David Tyree pins Eli Manning\'s pass to his helmet, and the Giants end the Patriots\' perfect season in Super Bowl XLII.'],
 ['aguero',6000,'Agüerooooo','⚽','May 13, 2012','At 93:20 Sergio Agüero scores to beat QPR 3-2 and win Manchester City the Premier League on goal difference.'],
 ['rayallen',6000,'Ray Allen\'s corner three','🏀','June 18, 2013','Down three with seconds left in Game 6 of the Finals, Ray Allen backpedals to the corner and ties it; the Heat go on to win the title.'],
 ['kicksix',6000,'The Kick Six','🏈','November 30, 2013','Alabama tries a 57-yard field goal on the last play; Chris Davis catches it short and runs it back 109 yards: Auburn 34, Alabama 28.'],
 ['butler',6000,'Butler\'s goal-line pick','🏈','February 1, 2015','Malcolm Butler jumps the route at the 1-yard line and seals the Patriots\' win in Super Bowl XLIX.'],
 ['holm',6000,'Holm\'s head kick','🥊','November 2015','Holly Holm knocks out the unbeaten Ronda Rousey with a head kick in the second round at UFC 193 in Melbourne.'],
 ['theblock',10000,'The Block','🏀','June 19, 2016','LeBron James chases down Andre Iguodala in Game 7 of the Finals; the Cavaliers finish the comeback from 3-1 down.'],
 ['283',10000,'28-3','🏈','February 5, 2017','Down 28-3 in Super Bowl LI, the Patriots score 31 straight points and beat Atlanta 34-28 in the first Super Bowl overtime.'],
 ['messi22',25000,'Messi\'s World Cup','⚽','December 18, 2022','Argentina and France draw 3-3 in maybe the greatest final ever; Argentina win on penalties and Lionel Messi finally lifts the World Cup.']];
const MOI={};MOMENTS.forEach(m=>{MOI[m[0]]=m});
SHOP.push(['mo','Moments','Collect the greatest moments in sports. Each card tells its story; owned cards fill the trophy case on your profile, and you can wear up to three as badges.',MOMENTS.map(m=>[m[0],m[1],m[2]])]);
SHOP.forEach(([c,cn,,L])=>{if(c==='mo')L.forEach(([k,p,n])=>{const id=`${c}_${k}_${p}`;ITEM[id]={id,c,k,p,n,cn}})});
// team pennants: rep your team, for every NFL, NBA, NHL and MLB team (worn in a badge slot)
const TPL=['nfl','nba','nhl','mlb'],TPN={nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB'};let TPD=null;
async function teamItems(){if(TPD)return TPD;TPD=(async()=>{const out=[];const Ds=await Promise.all(TPL.map(s=>B.data(s).catch(()=>null)));
 Ds.forEach((D,i)=>{const s=TPL[i];Object.entries((D&&D.teams)||{}).sort((a,b)=>String(a[1].n).localeCompare(String(b[1].n))).forEach(([tid,t])=>{const k=(s+String(t.ab||tid)).toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,16);
  const id=`tp_${k}_1000`;ITEM[id]={id,c:'tp',k,p:1000,n:t.n,cn:'Team pennants',sp:s,ab:t.ab,col:t.c,col2:t.c2,tid};out.push(id)})});return out})();return TPD}
const pennant=it=>`<span class="pnx" style="--p1:#${E(it.col||'334155')};--p2:#${E(it.col2||'94a3b8')}"><b>${E(it.ab||'')}</b><small>${E(TPN[it.sp]||'')}</small></span>`;
// a worn badge, whatever kind it is
function badgeHtml(id){const it=ITEM[id];if(!it)return '';if(it.c==='bd'){const b=BADGE[it.k];return b?`<span class="bdx" title="${E(b[1])}">${b[0]} ${E(b[1])}</span>`:''}
 if(it.c==='tp')return `<span class="bdx bdtp" title="${E(it.n)}">${pennant(it)}</span>`;if(it.c==='mo'){const m=MOI[it.k];return m?`<span class="bdx bdmo" title="${E(m[2])} · ${E(m[4])}">${m[3]} ${E(m[2])}</span>`:''}return ''}
function momentCard(id,small){const it=ITEM[id],m=it&&MOI[it.k];if(!m)return '';return `<div class="mocard${small?' sm':''} t-${tierOf(m[1])[1]}"><span class="moyr">${E(m[4])}</span><span class="moic">${m[3]}</span><b>${E(m[2])}</b>${small?'':`<p>${E(m[5])}</p>`}</div>`}
// achievements: earned by playing, never bought
const ACH=[['first','First points','Earn your first points',w=>(w.earned||0)>0],['k1','1,000 club','Earn 1,000 points',w=>(w.earned||0)>=1000],['k10','10K club','Earn 10,000 points',w=>(w.earned||0)>=1e4],
 ['k50','50K club','Earn 50,000 points',w=>(w.earned||0)>=5e4],['k100','Six figures','Earn 100,000 points',w=>(w.earned||0)>=1e5],
 ['own10','Collector','Own 10 items',w=>(w.items||[]).length>=10],['own25','Big collector','Own 25 items',w=>(w.items||[]).length>=25],['own50','Warehouse','Own 50 items',w=>(w.items||[]).length>=50],
 ['mo1','Historian','Own a Moment',w=>(w.items||[]).some(i=>i.startsWith('mo_'))],['mo10','Museum','Own 10 Moments',w=>(w.items||[]).filter(i=>i.startsWith('mo_')).length>=10],
 ['moall','Hall of Fame curator','Own every Moment',w=>MOMENTS.every(m=>(w.items||[]).includes(`mo_${m[0]}_${m[1]}`))],
 ['fan','True fan','Own a team pennant',w=>(w.items||[]).some(i=>i.startsWith('tp_'))],['fan4','Four-sport fan','Own a pennant in all four leagues',w=>TPL.every(s=>(w.items||[]).some(i=>i.startsWith('tp_'+s)))],
 ['goat','GOAT status','Own any GOAT item',w=>(w.items||[]).some(i=>price(i)>=50000)]];
function achHtml(w,mine){if(!w)return '';const real=w.__adm?Object.assign({},w,{items:w.items||[]}):w;const got=ACH.filter(a=>a[3](real));
 return `<div class="achs">${ACH.map(a=>{const ok=got.includes(a);return (ok||mine)?`<span class="ach${ok?' on':''}" title="${E(a[2])}"><i>${ok?'🏅':'🔒'}</i><b>${E(a[1])}</b><small>${E(a[2])}</small></span>`:''}).join('')}</div><p class="bmut">${got.length} of ${ACH.length} achievements. Achievements are earned by playing and collecting; they can't be bought.</p>`}
// trophy case for a member's profile (Community), from their public wallet
async function trophyHtml(u,mine){const w=await walletOf(u);if(!w)return '';await teamItems();const items=w.items||[];const mo=items.filter(i=>i.startsWith('mo_')&&ITEM[i]),bd=String((w.eq||{}).bd||'').split(',').filter(i=>i&&ITEM[i]&&(items.includes(i)||w.__adm));
 return `${bd.length?`<div class="tpbd">${bd.map(badgeHtml).join('')}</div>`:''}<details class="panel tcase"${mine?' open':''}><summary><b>Trophy case</b> <small class="bmut">${mo.length} moment${mo.length===1?'':'s'} · ${ACH.filter(a=>a[3](w)).length} achievements</small></summary>
  ${mo.length?`<div class="mogrid">${mo.map(i=>momentCard(i,true)).join('')}</div>`:`<p class="bmut">${mine?'No Moments yet: collect them in the <a href="#s/play/shop">shop</a>.':'No Moments collected yet.'}</p>`}${achHtml(w,mine)}</details>`}

// how someone's name, avatar and extras look with what they have equipped (only items they own)
function cos(w){const eq=(w&&w.eq)||{},own=new Set((w&&w.items)||[]);const ok=id=>id&&ITEM[id]&&(own.has(id)||!!(w&&w.__adm));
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
 if(c.fl){const h=el.querySelector('header');if(h&&!h.querySelector('.flx'))h.insertAdjacentHTML('beforeend',`<span class="flx" title="Post flair">${c.fl}</span>`)}
 const bids=String((w.eq||{}).bd||'').split(',').filter(i=>i&&(w.items||[]).includes(i)||w.__adm&&i);if(bids.length){if(bids.some(i=>i.startsWith('tp_')))await teamItems();const nm=el.querySelector('.cmun');if(nm&&!el.querySelector('.pbds'))nm.insertAdjacentHTML('afterend',`<span class="pbds">${bids.map(badgeHtml).join('')}</span>`)}})}
if(typeof cmPost==='function'){const c0=cmPost;window.cmPost=cmPost=function(x,o){const h=c0(x,o);return x&&x.uid?h.replace('<article class="cmpost"',`<article class="cmpost" data-uid="${E(x.uid)}"`):h}}
new MutationObserver(m=>{if(m.some(r=>r.addedNodes.length))decorate()}).observe(document.body,{childList:true,subtree:true});

// ------------------------------------------------------------------ the Play hub pages
const ptsLine=w=>w?`<div class="pwal"><div><small>Your points</small><b>${(w.pts||0).toLocaleString()}</b></div><div><small>Earned all time</small><b>${(w.earned||0).toLocaleString()}</b></div><div><small>This week</small><b>${(w.wk===weekNow()?w.wkPts||0:0).toLocaleString()}</b></div><a class="btn" href="#s/play/shop">Shop</a></div>`:'';
function gate(){if(!MEMBERS())return '<div class="pnote">Points need BFS accounts, which are not set up on this copy of the site. Every game still plays.</div>';
 if(!signedIn())return `<div class="pnote"><b>Sign in to earn points.</b> Every game plays without an account; with one, each play pays points you can spend in the shop, and your best scores go on the leaderboards. <button class="btn" type="button" onclick="openAcc()">Sign in or join</button></div>`;
 if(W.live===false)return '<div class="pnote"><b>Practice mode for now.</b> The points system is being switched on; until then your scores show but no points are saved.</div>';return ''}
B.render.games=async()=>{await wallet().catch(()=>null);await myBests().catch(()=>{});const best=Object.assign({},LS('bfs_best')||{},W.best||{});
 return `${gate()}${ptsLine(W.doc)}${KINDS.map(([k,n,sub])=>`<section class="psec"><div class="bsech"><h3>${E(n)}</h3><span class="bmut">${E(sub)}</span></div><div class="plgrid">${Object.entries(G).filter(([,g])=>g.k===k).map(([id,g])=>`<button class="plcard pc-${id}" type="button" data-play="${id}"><span class="pci">${SPI(g.sp==='soccer'?'soccer':g.sp)}</span><b>${E(g.n)}</b><small>${E(g.d)}</small><span class="pcf">${g.srv?'<i>Scored after the games</i>':g.max?`<i>${g.max} pts max</i>`:''}${best[id]?`<i>Best ${best[id]}</i>`:''}</span></button>`).join('')}</div></section>`).join('')}`};
B.render.shop=async()=>{const [w,tpi]=await Promise.all([wallet().catch(()=>null),teamItems()]);const own=new Set(w&&w.__adm?Object.keys(ITEM):(w&&w.items)||[]),eq=(w&&w.eq)||{},me=PROF.me||{};
 const prev=(id)=>{const it=ITEM[id],k=it.k;switch(it.c){
  case 'av':return avShop(id,64);
  case 'fr':return framed(uAv(Object.assign({},me,{uid:uid()}),56,true),{fr:k});
  case 'ne':return `<span class="plnm">${nameHtml(me.username||'yourname',{ne:k})}</span>`;
  case 'tt':return `<span class="plnm">${E(me.username||'yourname')} <span class="ttx">${E(it.n)}</span></span>`;
  case 'bd':return `<span class="bdx">${BADGE[k][0]} ${E(BADGE[k][1])}</span>`;
  case 'th':return `<span class="thsw th-${k}"><i></i><i></i><i></i></span>`;
  case 'fl':return `<span class="flbig">${FLAIR[k]}</span>`;
  case 'bn':return `<span class="bnx bn-${k}"></span>`;
  case 'ce':return `<button class="ghost ceprev" type="button" data-ce="${k}">Preview</button>`;
  case 'mo':return momentCard(id,true);
  case 'tp':return pennant(it)}};
 const isOn=id=>{const it=ITEM[id];return it.c==='av'?me.av===id:['bd','mo','tp'].includes(it.c)?(eq.bd||'').split(',').includes(id):eq[it.c]===id};
 const pts=(w&&w.pts)||0,nOwn=own.size,nAll=Object.keys(ITEM).length;
 return `${gate()}${ptsLine(w)}<p class="bmut">Everything here costs points you earn by playing; nothing costs money. What you equip shows on your profile, your posts and around the site.${w?(w.__adm?' <b>Owner account: every item is unlocked.</b>':` You own ${nOwn} of ${nAll} items.`):''}</p>
 <div class="stiers">${TIERS.slice().reverse().map(t=>`<span class="stier t-${t[1]}">${E(t[2])}<small>${t[0]?t[0].toLocaleString()+'+':'under 1,000'}</small></span>`).join('')}</div>
 <nav class="sjump" aria-label="Shop sections">${SHOP.map(([c,cn])=>`<button type="button" class="ghost" data-jump="${c}">${E(cn)}</button>`).join('')}<button type="button" class="ghost" data-jump="tp">Team pennants</button>${w?'<button type="button" class="ghost" data-jump="ach">Achievements</button>':''}</nav>
 ${SHOP.map(([c,cn,sub,L])=>`<section class="psec" id="shop-${c}"><div class="bsech"><h3>${E(cn)}</h3><span class="bmut">${E(sub)}</span></div><div class="sgrid">${L.map(([k,p,n])=>{const id=`${c}_${k}_${p}`,has=own.has(id),on=has&&isOn(id),t=tierOf(p);
  return `<div class="sitem t-${t[1]}${has?' own':''}${on?' on':''}"><span class="stag">${E(t[2])}</span><div class="sprev${c==='mo'?' sprmo':''}">${prev(id)}</div><b>${E(n)}</b>${c==='mo'&&MOI[k]?`<small class="mostory">${E(MOI[k][5])}</small>`:''}<span class="spr">${has?(on?'Equipped':'Owned'):`${p.toLocaleString()} pts`}</span>${w?(has?`<button class="ghost" type="button" data-eq="${id}">${on?'Take off':'Use'}</button>`:`<button class="btn" type="button" data-buy="${id}"${pts<p?' disabled':''}>${pts<p?`${(p-pts).toLocaleString()} to go`:'Buy'}</button>`):''}</div>`}).join('')}</div></section>`).join('')}
 ${tpHtml(tpi,own,isOn,w,pts)}${w?`<section class="psec" id="shop-ach"><div class="bsech"><h3>Achievements</h3><span class="bmut">Earned, never bought</span></div>${achHtml(w,true)}</section>`:''}`};
function tpHtml(ids,own,isOn,w,pts){if(!ids.length)return '';const bySp={};ids.forEach(id=>{(bySp[ITEM[id].sp]=bySp[ITEM[id].sp]||[]).push(id)});
 return `<section class="psec" id="shop-tp"><div class="bsech"><h3>Team pennants</h3><span class="bmut">Rep your team: wear its pennant in a badge slot, on your profile and next to your posts. 1,000 pts each.</span></div>${TPL.filter(s=>bySp[s]).map(s=>`<h4 class="tph">${TPN[s]}</h4><div class="tpgrid">${bySp[s].map(id=>{const it=ITEM[id],has=own.has(id),on=has&&isOn(id);return `<div class="tpi${has?' own':''}${on?' on':''}">${pennant(it)}<span>${E(it.n)}</span>${w?(has?`<button class="ghost" type="button" data-eq="${id}">${on?'Take off':'Wear'}</button>`:`<button class="btn" type="button" data-buy="${id}"${pts<1000?' disabled':''}>Buy</button>`):''}</div>`}).join('')}</div>`).join('')}</section>`}
document.addEventListener('click',e=>{const b=e.target.closest('[data-jump]');if(!b)return;const el=document.getElementById('shop-'+b.dataset.jump);if(el)window.scrollTo({top:el.getBoundingClientRect().top+scrollY-(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hh'))||120)-56,behavior:'smooth'})});
B.render.lboard=async()=>{if(!MEMBERS()||!(await rulesLive()))return gate()||'<div class="pnote">Leaderboards start when the points system is switched on.</div>';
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
  else{const id=b.dataset.eq,it=ITEM[id];if(it.c==='av'){await wearAvatar(PROF.me.av===id?(AVP[0]||{}).id:id)}else await equip(['mo','tp'].includes(it.c)?'bd':it.c,id);applyMine()}
  B.refresh()}catch(err){toast(E(err.message||'That did not go through. Try again.'),'bad')}finally{W.busy=false;b.disabled=false}});

// ------------------------------------------------------------------ the game screen
let RUN=null,PLAY=0;
function openGame(g){const def=G[g];closeGame();const my=++PLAY;
 const o=document.createElement('div');o.id='pgame';o.className='pgame';o.innerHTML=`<div class="pgbar"><b>${E(def.n)}</b><span id="pghud"></span><button type="button" class="bfsx" aria-label="Close game">×</button></div><div class="pgstage" id="pgstage"></div>`;
 document.body.appendChild(o);document.body.classList.add('noscroll');o.querySelector('.bfsx').onclick=closeGame;
 const done=async(score,line)=>{const r0=RUN;RUN=null;if(r0&&r0.stop)setTimeout(()=>r0.stop(),0);
  if(my!==PLAY)return;result(g,null,score,line);const r=await award(g,score,secs=>{const m=$('pgmsg');if(m&&my===PLAY)m.innerHTML=`<small>Saving your points in ${secs}s (one paid play per ${G[g].gap}s)…</small>`});if(my===PLAY)result(g,r,score,line)};
 const fn=(window.BFSARC||{})[g.toUpperCase()]||GAMES[g];
 RUN=(fn||(()=>({})))($('pgstage'),done,t=>{const h=$('pghud');if(h)h.innerHTML=t})}
addEventListener('hashchange',()=>{if($('pgame'))closeGame()});      // going anywhere else (or Back) leaves the game
function closeGame(){if(RUN&&RUN.stop)RUN.stop();RUN=null;const o=$('pgame');if(o)o.remove();if(!$('bfsov')||$('bfsov').hidden)document.body.classList.remove('noscroll')}
function result(g,r,score,line){const def=G[g],el=$('pgstage');if(!el)return;
 if(r&&$('pgmsg')&&el.querySelector('.pgend')){/* the screen is up: only the points line changes */}
 const msg=!r?'<small>Saving your points…</small>':r.saved?`<b class="pgpts${r.pts?'':' zero'}">+${r.pts} points</b>`:r.why==='signin'?`<b class="pgpts${r.pts?'':' zero'}">${r.pts} points</b><small>Sign in and every play like this one adds to your points.</small>`:r.why==='practice'?`<b class="pgpts">${r.pts}</b><small>Practice mode: the points system is being switched on.</small>`:r.why==='fast'?`<small>Too quick since your last paid play of this game. This one did not count.</small>`:`<small>The points did not save. Check your connection and play again.</small>`;
 el.innerHTML=`<div class="pgend"><div class="pgsc">${Math.round(score)}<small>/ ${def.max}</small></div>${line?`<p>${line}</p>`:''}${r&&r.isBest?'<p class="pgnew">New personal best!</p>':''}<div id="pgmsg">${msg}</div>
 <div class="pgbtns"><button class="btn" type="button" id="pgagain">Play again</button><button class="ghost" type="button" id="pgshare">Share in Community</button><a class="ghost" href="#s/play/lboard">Leaderboards</a></div></div>`;
 $('pgagain').onclick=()=>openGame(g);
 $('pgshare').onclick=()=>{closeGame();location.hash='community';setTimeout(()=>{const t=document.querySelector('#cm_form textarea');if(t){t.value=`I scored ${Math.round(score)} in ${def.n} on BFS Play. Beat that. #bfsplay`;t.focus();t.dispatchEvent(new Event('input',{bubbles:true}))}},900)};
 if(r&&r.isBest)celebrate(cos(W.doc).ce||'confetti')}
function celebrate(kind){const c=document.createElement('div');c.className='celx ce-'+kind;const n=kind==='fireworks'?5:kind==='lightning'?4:kind==='goat'?18:46;
 for(let i=0;i<n;i++){const s=document.createElement('i');s.style.left=(Math.random()*100)+'%';s.style.animationDelay=(Math.random()*.5)+'s';s.style.setProperty('--h',Math.floor(Math.random()*360));s.style.setProperty('--x',(Math.random()*2-1).toFixed(2));c.appendChild(s)}
 document.body.appendChild(c);setTimeout(()=>c.remove(),2600)}

// ---------------------------------------------------------------- the knowledge games (BFS's own data files)
// the sports a knowledge game can use: teams come from each sport's data, players from the fantasy data (NFL: the NFL tools)
const KSP=[['all','All sports'],['nfl','NFL'],['nba','NBA'],['nhl','NHL'],['mlb','MLB'],['soccer','Soccer'],['wnba','WNBA'],['college','College']];
const PLAYS=['nfl','nba','nhl','mlb'];
const tsOf=sp=>sp==='all'?B.TEAMS:sp==='soccer'?B.SOC.filter(x=>x!=='ucl'):sp==='college'?['ncaaf','ncaam']:[sp];
async function pool(sp='all'){const T=tsOf(sp),PS=sp==='all'?PLAYS:PLAYS.includes(sp)?[sp]:[];
 const [Ds,Fs]=await Promise.all([Promise.all(T.map(s=>B.data(s))),Promise.all(PS.filter(s=>s!=='nfl').map(s=>B.data(s+'_fantasy')))]);
 const teams=[];T.forEach((s,i)=>{const D=Ds[i];if(!D||!D.order)return;const coll=B.SP[s].coll;D.order.slice(0,coll?40:99).forEach(t=>{const m=D.teams[t];if(m&&m.n)teams.push({s,id:t,n:m.n,logo:m.logo,m,D})})});
 const players=[];PS.filter(s=>s!=='nfl').forEach((s,i)=>{const F=Fs[i];if(!F)return;F.players.slice(0,200).forEach(p=>players.push(Object.assign({s},p)))});
 if(PS.includes('nfl')&&typeof P!=='undefined')P.filter(p=>p.fpg!=null&&p.g>=3&&['QB','RB','WR','TE'].includes(p.p)).sort((a,b)=>b.fpg-a.fpg).slice(0,200).forEach(p=>players.push({s:'nfl',id:p.id,n:p.n,tm:p.t,pos:p.p,fp:p.fpg,season:{GP:p.g}}));
 return {teams,players,Ds,T,sp}}
// before a knowledge game: which sport (remembered)
function withSport(fn,needPlayers){return (el,done,hud)=>{let inner=null;const L=KSP.filter(([k])=>!needPlayers||k==='all'||PLAYS.includes(k));const cur=LS('bfs_ksp')||'all';
 hud('Pick a sport');el.innerHTML=`<div class="pq"><h3 class="spt">Pick a sport</h3><div class="kspk">${L.map(([k,n])=>`<button type="button" class="${k===cur?'btn':'ghost'}" data-ks="${k}">${k==='all'||k==='college'?'':`<svg viewBox="0 0 24 24" aria-hidden="true">${B.ICON[k]||''}</svg>`}${E(n)}</button>`).join('')}</div></div>`;
 el.querySelectorAll('[data-ks]').forEach(b=>b.onclick=()=>{LS('bfs_ksp',b.dataset.ks);inner=fn(el,done,hud,b.dataset.ks)});
 return {stop(){if(inner&&inner.stop)inner.stop()}}}}
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const rnd=a=>a[Math.floor(Math.random()*a.length)];
function card(el,html){el.innerHTML=`<div class="pq">${html}</div>`}

// ---- Higher or Lower
// ---- Guess the Player

// ---- the knowledge-game question bank: real, current numbers from BFS (leaders, award races, team ratings, advanced stats) and
// the history in Moments, in many question types, with easy, medium and hard versions (closer choices, deeper players)
const LGN={nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB',wnba:'WNBA',ncaaf:'college football',ncaam:'college basketball',epl:'Premier League',laliga:'La Liga',bund:'Bundesliga',seriea:'Serie A',ligue1:'Ligue 1',mls:'MLS'};
const lsOf=sp=>sp==='all'?['nfl','nba','nhl','mlb','wnba','ncaaf','ncaam','epl','laliga','bund','seriea','ligue1','mls']:sp==='soccer'?['epl','laliga','bund','seriea','ligue1','mls']:sp==='college'?['ncaaf','ncaam']:[sp];
const catName=c=>String(c.n||'').replace(/^Average /,'').replace(/^3 points field goal percentage$/,'3-point percentage').replace(/Free Throws Percentage/,'free-throw percentage').toLowerCase();
const low=c=>/goals against|earned run|walks plus hits|personal fouls/i.test(c.n||'');     // categories where lower leads
const pick3=(L,a,n=3)=>shuffle(L.filter(x=>x!==a)).slice(0,n);
const uniq=a=>[...new Set(a)];
async function qbank(sp){const LS_=lsOf(sp);const [L,Ds,ADV]=await Promise.all([B.data('leaders'),Promise.all(LS_.map(s=>B.data(s).catch(()=>null))),Promise.all(['nba','nfl','nhl'].filter(s=>LS_.includes(s)).map(s=>B.data('adv_'+s).then(a=>[s,a]).catch(()=>[s,null])))]);
 const Q=[];let TY='';const add=(d,q,a,o,ex,s)=>{o=uniq(o);if(o.length<2||!o.includes(a))return;Q.push({d,q,a,o:shuffle(o),ex,s,ty:TY})};
 LS_.forEach((s,i)=>{const X=L&&L.sports&&L.sports[s],D=Ds[i],lg=LGN[s];
  // leaders: who leads, who ranks Nth, how much, who has more, which team
  (X&&X.cats||[]).filter(c=>(c.rows||[]).length>=6&&!/kickoff|punt|personal fouls|^points$|double double|total points|interception yards/i.test(c.n||'')).forEach(c=>{const R=c.rows,cn=catName(c),nm=R.map(r=>r.n),rate=/percent|average|per game|rating|per inning|era$/i.test(c.n||'');
   TY='lead';add(1,`Who leads the ${lg} in ${cn}?`,R[0].n,[R[0].n,...pick3(nm.slice(1,6))],`${R[0].n} (${R[0].tm||''}): ${R[0].dv}`,s);
   const k=2+Math.floor(Math.random()*3);TY='rank';if(R[k])add(3,`Who ranks ${qord(k+1)} in the ${lg} in ${cn}?`,R[k].n,[R[k].n,...pick3(nm.slice(0,Math.min(9,R.length)),R[k].n)],`${R[k].n}: ${R[k].dv} (${qord(k+1)})`,s);
   const j=Math.floor(Math.random()*Math.min(8,R.length)),r=R[j],vals=uniq(R.map(x=>x.dv)).filter(v=>v!==r.dv);
   TY='value';if(vals.length>=3)add(2,`${r.n} (${r.tm||''}): how much in ${cn}?`,r.dv,[r.dv,...shuffle(vals.slice(Math.max(0,j-3),j+4)).slice(0,3)],`${r.n}: ${r.dv}${', '+qord(j+1)} in the ${lg}`,s);
   const a=Math.floor(Math.random()*(R.length-1)),b=Math.min(R.length-1,a+1+Math.floor(Math.random()*2));if(R[a].dv!==R[b].dv){const hi=low(c)?(R[a].v<R[b].v?R[a]:R[b]):(R[a].v>R[b].v?R[a]:R[b]);
    TY='pair';add(b-a<=1?3:2,rate?`${low(c)?'Lower':'Higher'} ${cn}: ${R[a].n} or ${R[b].n}?`:`More ${cn}: ${R[a].n} or ${R[b].n}?`,hi.n,[R[a].n,R[b].n],`${R[a].n} ${R[a].dv} · ${R[b].n} ${R[b].dv}`,s)}
   const t=R[Math.min(R.length-1,3+Math.floor(Math.random()*Math.max(1,R.length-3)))];if(t&&t.tm&&D&&D.teams){const tn=ab=>{const m=Object.values(D.teams).find(x=>x.ab===ab);return m?m.n:ab};
    const others=shuffle(Object.values(D.teams).map(x=>x.n).filter(n=>n!==tn(t.tm))).slice(0,3);TY='team';add(2,`Which team does ${t.n} play for?`,tn(t.tm),[tn(t.tm),...others],`${t.n} plays for the ${tn(t.tm)}`,s)}});
  // award races and winners
  TY='award';(X&&X.awards||[]).forEach(w=>{const nm=String(w.n||'').replace(/ ladder$/,'');
   if((w.rows||[]).length>=5){const R=w.rows;add(2,`Who is No. 1 in BFS's ${lg} ${nm} race right now?`,R[0].n,[R[0].n,...pick3(R.slice(1,6).map(x=>x.n))],`${R[0].n} leads: ${R[0].line||''}`,s);
    if(R[2])add(3,`Who is No. 3 in BFS's ${lg} ${nm} race?`,R[2].n,[R[2].n,...pick3(R.slice(0,7).map(x=>x.n),R[2].n)],`No. 3: ${R[2].n}`,s)}
   (w.winners||[]).forEach(x=>{const pool_=(w.winners||[]).map(y=>y.w).concat(x.also||[]).map(z=>String(z).replace(/ \(.*$/,''));if(uniq(pool_).length>=3)add(2,`Who won the ${w.season||''} ${x.n}?`.replace('  ',' '),x.w,[x.w,...pick3(uniq(pool_),x.w)],`${x.w}${x.tm?' ('+x.tm+')':''}`,s)})});
  // teams: ratings, records, luck, schedule
  TY='teams';if(D&&D.order&&D.order.length>=8){const T=D.order.map(t=>Object.assign({id:t},D.teams[t])),nm=T.map(t=>t.n);
   add(1,`Who is No. 1 in BFS ${lg} Power right now?`,T[0].n,[T[0].n,...pick3(nm.slice(1,8))],`${T[0].n}: ${sgn(T[0].P)} BFS Power`,s);
   const by=(k,dir)=>T.filter(t=>t[k]!=null).sort((a,b)=>dir*(b[k]-a[k]));
   const off=by('off',1),def=by('def',1),lk=by('luck',1),so=by('sos',1);
   if(off.length>5)add(2,`Which ${lg} team has the best offense by BFS's ratings (scoring vs average, schedule removed)?`,off[0].n,[off[0].n,...pick3(off.slice(1,7).map(t=>t.n))],`${off[0].n}: ${sgn(off[0].off)} a game`,s);
   if(def.length>5)add(2,`Which ${lg} team has the best defense by BFS's ratings?`,def[0].n,[def[0].n,...pick3(def.slice(1,7).map(t=>t.n))],`${def[0].n}: ${sgn(def[0].def)} a game`,s);
   if(lk.length>5)add(3,`Which ${lg} team has won the most games beyond what its scoring margin predicts (the "luckiest")?`,lk[0].n,[lk[0].n,...pick3(lk.slice(1,8).map(t=>t.n))],`${lk[0].n}: ${sgn(lk[0].luck)} wins vs expected`,s);
   if(so.length>5)add(3,`Which ${lg} team has faced the toughest schedule so far by BFS Power?`,so[0].n,[so[0].n,...pick3(so.slice(1,8).map(t=>t.n))],`${so[0].n}: opponents average ${sgn(so[0].sos)}`,s);
   const r=T[Math.floor(Math.random()*Math.min(T.length,20))];if(r.rec){const recs=uniq(T.map(t=>t.rec).filter(x=>x&&x!==r.rec));if(recs.length>=3)add(2,`${r.n}: what is their record?`,r.rec,[r.rec,...shuffle(recs.filter(x=>Math.abs(+String(x).split('-')[0]-+String(r.rec).split('-')[0])<=3)).slice(0,3)],`${r.n}: ${r.rec}`,s)}
   const a=T[Math.floor(Math.random()*Math.min(T.length,16))],b=T[Math.floor(Math.random()*Math.min(T.length,16))];if(a!==b&&a.P!=null&&b.P!=null)add(Math.abs(a.P-b.P)<2?3:2,`Who is better by BFS Power: ${a.n} or ${b.n}?`,a.P>b.P?a.n:b.n,[a.n,b.n],`${a.n} ${sgn(a.P)} · ${b.n} ${sgn(b.P)}`,s)}});
 // advanced stats
 TY='adv';ADV.forEach(([s,A])=>{if(!A||!A.players)return;const P_=Object.values(A.players).filter(p=>p.q);const lg=LGN[s];
  const top=(k,f)=>P_.filter(p=>p.s&&p.s[k]&&(!f||f(p))).sort((a,b)=>b.s[k][0]-a.s[k][0]);
  const ask=(k,label,f,fmtv)=>{const L_=top(k,f);if(L_.length<8)return;add(3,`Who leads the ${lg} in ${label} this season (among regulars)?`,L_[0].n,[L_[0].n,...pick3(L_.slice(1,7).map(p=>p.n))],`${L_[0].n}: ${fmtv(L_[0].s[k][0])}`,s)};
  if(s==='nba'){ask('vorp','VORP (value over a replacement player)',null,v=>v.toFixed(1));ask('bpm','Box Plus/Minus',null,v=>(v>0?'+':'')+v.toFixed(1));ask('ts','true shooting %',null,v=>(100*v).toFixed(1)+'%')}
  if(s==='nfl'){ask('epa_db','EPA per dropback (QBs)',p=>p.pos==='QB',v=>v.toFixed(2));ask('wopr','WOPR (receiver opportunity)',p=>p.pos==='WR'||p.pos==='TE',v=>v.toFixed(2));ask('havoc','BFS havoc plays',p=>['DL','LB','DB'].includes(p.pos),v=>String(v))}
  if(s==='nhl'){ask('p60','points per 60 minutes',p=>p.pos==='F',v=>v.toFixed(2));ask('gsaa','goals saved above average (goalies)',p=>p.pos==='G',v=>v.toFixed(1))}});
 // history: the Moments, by year
 if(sp==='all'||['nfl','nba','nhl','mlb','soccer','wnba','college','mma','boxing'].includes(sp)){const SPOF={'🏈':['nfl','college'],'🏀':['nba','wnba','college'],'🏒':['nhl'],'⚾':['mlb'],'⚽':['soccer'],'🥊':['mma','boxing']};
  TY='hist';MOMENTS.forEach(m=>{const y=+(String(m[4]).match(/(\d{4})$/)||[])[1];if(!y||(sp!=='all'&&!(SPOF[m[3]]||[]).includes(sp)))return;
   const o=uniq([y,...shuffle([y-8,y-5,y-3,y-2,y-1,y+1,y+2,y+3,y+5,y+8]).slice(0,3)]).map(String);add(m[1]>=5000?3:2,`${m[2]}: what year? ${m[5]}`,String(y),o,`${m[2]}: ${m[4]}`,'hist')})}
 return Q}
// ten questions: 3 warm-ups, 4 pros, 3 experts, never more than two of one kind and never the same question twice
function quizSet(Q,n=10){const out=[],used=new Set(),per={};const ok=q=>!used.has(q.q)&&(per[q.ty]||0)<2;
 const take=(L,k)=>{for(const q of shuffle(L.slice())){if(k<=0||out.length>=n)break;if(!ok(q))continue;used.add(q.q);per[q.ty]=(per[q.ty]||0)+1;out.push(q);k--}};
 take(Q.filter(q=>q.d===1),3);take(Q.filter(q=>q.d===2),4);take(Q.filter(q=>q.d===3),3);if(out.length<n){Object.keys(per).forEach(k=>per[k]=0);take(Q,n-out.length)}
 return out.sort((a,b)=>a.d-b.d)}
const sgn=v=>(v>0?'+':'')+(+v).toFixed(1);
const qord=n=>n+(n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'})[n%10]||'th');
const DL=['','Warm-up','Pro','Expert'];
// ---- Trivia Blitz: 10 questions, warm-ups first, experts last, 90 seconds
function TR(el,done,hud,sp){let alive=true,score=0,i=0,end=0,timer=0,streak=0;
 (async()=>{const Q=await qbank(sp);const qs=quizSet(Q,10);if(qs.length<5){card(el,'<p>Not enough live numbers for this sport right now. Try All sports.</p>');return}
  end=performance.now()+90000;
  const clock=()=>{if(!alive)return;const left=Math.max(0,Math.ceil((end-performance.now())/1000));hud(`${left}s · ${i}/${qs.length} · ${score} pts`);const b=el.querySelector('.trbar i');if(b)b.style.width=(100*left/90)+'%';if(left<=0){alive=false;done(score,`${score/10} right before the clock ran out.`);return}timer=setTimeout(clock,250)};clock();
  const ask=()=>{if(!alive)return;if(i>=qs.length){alive=false;clearTimeout(timer);done(score,`${score/10} of ${qs.length} right.`);return}const q=qs[i];
   card(el,`<div class="trbar"><i></i></div><div class="trhd"><span class="trd d${q.d}">${DL[q.d]}</span><span class="bmut">Question ${i+1} of ${qs.length}${streak>1?` · ${streak} in a row 🔥`:''}</span></div><div class="trq">${E(q.q)}</div><div class="tro">${q.o.map(o=>`<button class="ghost" type="button" data-o="${E(o)}">${E(o)}</button>`).join('')}</div><div class="trex" aria-live="polite"></div>`);
   el.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{const ok=b.dataset.o===q.a;b.classList.add(ok?'good':'bad');if(ok){score+=10;streak++}else{streak=0;const r=[...el.querySelectorAll('[data-o]')].find(x=>x.dataset.o===q.a);if(r)r.classList.add('good')}
    el.querySelectorAll('[data-o]').forEach(x=>x.disabled=true);const ex=el.querySelector('.trex');if(ex&&q.ex)ex.innerHTML=`<b>${ok?'Right.':'Not quite.'}</b> ${E(q.ex)}`;i++;setTimeout(ask,ok?1100:1900)})};
  ask()})();return {stop(){alive=false;clearTimeout(timer)}}}

// ---- Higher or Lower: real stat lines from the league leaders; the pairs get closer as your streak grows
function HL(el,done,hud,sp){let streak=0,alive=true;
 (async()=>{const LS_=lsOf(sp);const [L,Ds]=await Promise.all([B.data('leaders'),Promise.all(LS_.map(s=>B.data(s).catch(()=>null)))]);
  const sets=[];LS_.forEach((s,i)=>{const X=L&&L.sports&&L.sports[s];(X&&X.cats||[]).filter(c=>(c.rows||[]).length>=10&&!/kickoff/i.test(c.n||'')).forEach(c=>sets.push({lab:`${LGN[s]} · ${c.n}`,items:c.rows.map((r,k)=>({n:r.n,sub:`${r.tm||''} · ${qord(k+1)} in the ${LGN[s]}`,v:r.v,dv:r.dv,img:null}))}));
   const D=Ds[i];if(D&&D.order&&D.order.length>=10){const T=D.order.map(t=>D.teams[t]);sets.push({lab:`${LGN[s]} · BFS Power`,items:T.map((t,k)=>({n:t.n,sub:`${t.rec||''} · No. ${k+1}`,v:t.P,dv:sgn(t.P),img:t.logo}))});
    const off=T.filter(t=>t.off!=null).sort((a,b)=>b.off-a.off);if(off.length>=10)sets.push({lab:`${LGN[s]} · BFS offense rating`,items:off.map((t,k)=>({n:t.n,sub:`No. ${k+1} offense`,v:t.off,dv:sgn(t.off),img:t.logo}))})}});
  if(!sets.length){card(el,'<p>Not enough live numbers for this sport right now.</p>');return}
  const draw=()=>{if(!alive)return;const S=rnd(sets),N=S.items.length,gap=streak<3?5+Math.floor(Math.random()*6):streak<7?2+Math.floor(Math.random()*3):1;
   let i=Math.floor(Math.random()*Math.max(1,N-gap)),a=S.items[i],b=S.items[Math.min(N-1,i+gap)];if(Math.random()<.5)[a,b]=[b,a];if(a.v===b.v){setTimeout(draw,0);return}
   const img=o=>o.img?`<img src="${E(o.img)}" alt="" loading="lazy" onerror="this.remove()">`:'';
   hud(`Streak ${streak} · ${Math.min(150,streak*10)} pts`);
   card(el,`<div class="hlstat">${E(S.lab)}</div><div class="hltier">${streak<3?'Warm-up: far apart':streak<7?'Pro: getting close':'Expert: neighbors in the rankings'}</div><div class="hlrow"><div class="hlc">${img(a)}<b>${E(a.n)}</b><small>${E(a.sub)}</small><span class="hlv">${E(String(a.dv))}</span></div><div class="hlvs">vs</div><div class="hlc">${img(b)}<b>${E(b.n)}</b><small>${E(b.sub.replace(/ · .*$/,''))}</small><span class="hlv">?</span></div></div>
   <div class="pgbtns"><button class="btn" data-hl="1" type="button">Higher</button><button class="btn" data-hl="-1" type="button">Lower</button></div>`);
   el.querySelectorAll('[data-hl]').forEach(x=>x.onclick=()=>{const up=+x.dataset.hl>0,ok=up?b.v>a.v:b.v<a.v;el.querySelectorAll('.hlv')[1].textContent=String(b.dv);el.querySelectorAll('.hlc small')[1].textContent=b.sub;el.querySelectorAll('[data-hl]').forEach(y=>y.disabled=true);
    el.querySelector('.hlrow').classList.add(ok?'good':'bad');if(ok){streak++;if(streak>=15){setTimeout(()=>done(150,'A perfect 15 in a row.'),800);return}setTimeout(draw,1000)}else setTimeout(()=>done(streak*10,`${streak} in a row.`),1300)})};
  draw()})();return {stop(){alive=false}}}

// ---- Guess the Player: clues from where he ranks among the leaders, the obscure ones first
function GP(el,done,hud,sp){let alive=true;
 (async()=>{const LS_=lsOf(sp).filter(s=>!['ncaam','ncaaf'].includes(s)||sp==='college');const [L,Ds]=await Promise.all([B.data('leaders'),Promise.all(LS_.map(s=>B.data(s).catch(()=>null)))]);
  const by={};LS_.forEach((s,i)=>{const X=L&&L.sports&&L.sports[s];(X&&X.cats||[]).filter(c=>!/kickoff|personal fouls/i.test(c.n||'')).forEach(c=>(c.rows||[]).forEach((r,k)=>{const key=s+'|'+r.n;const o=by[key]=by[key]||{s,n:r.n,tm:r.tm,pos:r.pos,id:r.id,D:Ds[i],ranks:[]};o.ranks.push({c:c.n,k:k+1,dv:r.dv})}))});
  const C=Object.values(by).filter(o=>o.ranks.length>=2&&o.tm);if(C.length<10){card(el,'<p>Not enough live numbers for this sport right now. Try All sports.</p>');return}
  const p=rnd(C),lg=LGN[p.s],team=p.D&&Object.values(p.D.teams||{}).find(t=>t.ab===p.tm),R=p.ranks.slice().sort((a,b)=>b.k-a.k);
  const clues=[`Ranks ${qord(R[0].k)} in the ${lg} in ${R[0].c.toLowerCase()} (${R[0].dv})`,`Ranks ${qord(R[1].k)} in ${R[1].c.toLowerCase()} (${R[1].dv})`,
   ...(R[2]?[`Ranks ${qord(R[2].k)} in ${R[2].c.toLowerCase()} (${R[2].dv})`]:[]),p.pos?`Position: ${p.pos}`:`Plays in the ${lg}`,team&&team.conf?`His team plays in the ${team.conf}`:`League: ${lg}`,`Team: ${team?team.n:p.tm}`,`Initials: ${p.n.split(' ').map(x=>x[0]).join('. ')}.`];
  const names=uniq(Object.values(by).map(o=>o.n));let shown=1;const pts=()=>Math.max(20,100-(shown-1)*15);
  const paint=msg=>{if(!alive)return;hud(`Clue ${shown}/${clues.length} · worth ${pts()} pts`);
   card(el,`<ol class="gpc">${clues.slice(0,shown).map(c=>`<li>${E(c)}</li>`).join('')}</ol><div class="gpin"><input id="gpq" placeholder="Type a name" autocomplete="off"><div id="gpac" class="gpac"></div></div>${msg?`<p class="bmut">${msg}</p>`:''}<div class="pgbtns"><button class="ghost" id="gpmore" type="button"${shown>=clues.length?' disabled':''}>Next clue (−15)</button><button class="ghost" id="gpgive" type="button">Give up</button></div>`);
   const q=$('gpq'),ac=$('gpac');q.focus();
   q.oninput=()=>{const v=q.value.toLowerCase().trim();ac.innerHTML=v.length<2?'':names.filter(x=>x.toLowerCase().includes(v)).slice(0,6).map(x=>`<button type="button" data-n="${E(x)}">${E(x)}</button>`).join('');
    ac.querySelectorAll('[data-n]').forEach(bn=>bn.onclick=()=>{if(bn.dataset.n===p.n){done(pts(),`${p.n}, in ${shown} clue${shown>1?'s':''}.`)}else{if(shown<clues.length)shown++;paint(`Not ${E(bn.dataset.n)}.`)}})};
   $('gpmore').onclick=()=>{shown=Math.min(clues.length,shown+1);paint()};$('gpgive').onclick=()=>done(0,`It was ${p.n} (${team?team.n:p.tm}).`)};
  paint()})();return {stop(){alive=false}}}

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
const GAMES={hl:withSport(HL),gp:withSport(GP),tr:withSport(TR),gr:GR,pick:PICK,dfs:DFS};

// ------------------------------------------------------------------ the header points badge and sign-in refresh
function badge(){const acc=$('accbtn');if(!acc||$('ptsbadge'))return;const a=document.createElement('a');a.id='ptsbadge';a.className='ptsb';a.href='#s/play/games';a.hidden=true;a.title='Your BFS points';acc.before(a)}
badge();let lastU=null;setInterval(()=>{const u=signedIn()?uid():null;if(u!==lastU){lastU=u;W.doc=null;W.best=null;if(u)wallet().catch(()=>{});else{paintPts();applyMine()}}},1500);
window.BFSPLAY={qbank,trophyHtml,teamItems,G,ITEM,SHOP,wallet,award,cos,nameHtml,framed,walletOf,openGame,weekNow,live:()=>W.live===true};
rulesLive().catch(()=>{});
// this file loads after the first page is drawn: if that page was a Play page, draw it again now that its views exist
if(st.sport==='play'&&document.body.dataset.tab==='hub')B.refresh();
})();
