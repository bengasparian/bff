/* BFS Community, Twitter-style: a home feed (everyone, or the people you follow), likes, reposts and quotes, threaded
   replies, hashtags and what is trending, game threads, profiles with follows, and direct messages.
   It runs on the same Firestore project and REST helpers as the accounts (fsFetch, FSB, fsName, wDel...), and the
   rules in firestore.rules decide what each member may write. Until the new rules are published (SOC.v2 === false),
   the community keeps working the old way and the new buttons stay hidden. Loaded after the main script: the
   functions below replace the older renderCommunity, cmLoad, cmPost, cmComposer and cmSubmit. */
const SOC={v2:null,likes:new Set(),following:null,prof:new Map(),busy:false,dm:null,dmTimer:null,quote:null,reply:null};
// the sports a post can be tagged with: the database rules accept these (newer sports post untagged until the rules list them)
const SPOK0=['','nfl','nba','nhl','mlb','ncaaf','ncaam','mma','boxing'];
const SPOK={includes:k=>(window.BFSPLAY&&BFSPLAY.live()?Object.keys(SPN):SPOK0).includes(k)};      // the new rules (Play) accept every sport
const SPN={'':'All sports',nfl:'NFL',nba:'NBA',nhl:'NHL',mlb:'MLB',soccer:'Soccer',wnba:'WNBA',ncaaf:'College football',ncaam:'College hoops',mma:'UFC',boxing:'Boxing'};
Object.assign(CMK,{post:'Post'});if(CM.draft&&CM.draft.kind==='take'&&!CM.draft.text)CM.draft.kind='post';
// ---- Firestore values with lists (tags, members) and counters
const sv=v=>Array.isArray(v)?{arrayValue:{values:v.map(sv)}}:fsV(v);
const sfx=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,sv(v)]));
const unv=v=>'arrayValue' in v?((v.arrayValue.values)||[]).map(unv):'stringValue' in v?v.stringValue:'integerValue' in v?+v.integerValue:'doubleValue' in v?v.doubleValue:'booleanValue' in v?v.booleanValue:'timestampValue' in v?v.timestampValue:null;
const sdoc=j=>Object.assign(Object.fromEntries(Object.entries(j.fields||{}).map(([k,v])=>[k,unv(v)])),{_id:j.name.split('/').pop()});
const W2=(p,o,opt={})=>Object.assign({update:{name:fsName(p),fields:sfx(o)}},opt.mask?{updateMask:{fieldPaths:opt.mask}}:{},opt.create?{currentDocument:{exists:false}}:{},
 (opt.now||opt.inc)?{updateTransforms:[...(opt.now||[]).map(f=>({fieldPath:f,setToServerValue:'REQUEST_TIME'})),...Object.entries(opt.inc||{}).map(([f,n])=>({fieldPath:f,increment:{integerValue:String(n)}}))]}:{});
async function sq(sqry,parent,auth){const j=await fsFetch(`${FSB()}${parent?'/'+parent:''}:runQuery?key=${encodeURIComponent(FBC.apiKey)}`,{method:'POST',body:JSON.stringify({structuredQuery:sqry})},auth);return (j||[]).filter(x=>x.document).map(x=>sdoc(x.document))}
async function sget(p,auth){try{return sdoc(await fsFetch(`${FSB()}/${p}?key=${encodeURIComponent(FBC.apiKey)}`,{method:'GET'},auth))}catch(e){if(/NOT_FOUND|HTTP_404/.test(e.message))return null;throw e}}
const eq=(f,v)=>({fieldFilter:{field:{fieldPath:f},op:'EQUAL',value:sv(v)}});
const posts=(where,limit=100)=>sq(Object.assign({from:[{collectionId:'posts'}],limit},where?{where}:{}));
const byNew=L=>L.sort((a,b)=>String(b.created||'').localeCompare(String(a.created||'')));
const me=()=>ACC.user&&ACC.user.uid;
async function socCheck(){if(SOC.v2!==null||!MEMBERS())return SOC.v2;try{await sq({from:[{collectionId:'follows'}],limit:1});SOC.v2=true}catch(e){SOC.v2=/PERMISSION/.test(String(e.message))?false:null}return SOC.v2}
async function myLikes(L){const u=me();if(!u||!SOC.v2)return;const ids=L.map(p=>p._id).filter(id=>!SOC.likes.has(id+'?'));if(!ids.length)return;
 try{const r=await fsFetch(`${FSB()}:batchGet`,{method:'POST',body:JSON.stringify({documents:ids.map(id=>fsName(`posts/${id}/likes/${u}`))})},true);
  (r||[]).forEach(x=>{const id=(x.found||{name:x.missing||''}).name.split('/').slice(-3)[0];SOC.likes.add(id+'?');if(x.found)SOC.likes.add(id)})}catch(e){}}
async function myFollows(){const u=me();if(!u||!SOC.v2){SOC.following=new Set();return}if(SOC.following)return;
 try{SOC.following=new Set((await sq({from:[{collectionId:'follows'}],where:eq('uid',u),limit:500})).map(f=>f.target))}catch(e){SOC.following=new Set()}}
// ---- the feed
async function cmLoad(more){RECAT=0;try{await socCheck();
  const kind=CM.kind||'all';let L;
  if(kind==='following'&&SOC.v2&&me()){await myFollows();const ids=[...SOC.following].slice(0,30);L=ids.length?byNew(await sq({from:[{collectionId:'posts'}],where:{fieldFilter:{field:{fieldPath:'uid'},op:'IN',value:sv(ids)}},limit:150})):[]}
  else if(kind.startsWith('sport:')&&SOC.v2)L=byNew(await posts(eq('sport',kind.slice(6)),150));
  else L=await sq(Object.assign({from:[{collectionId:'posts'}],orderBy:[{field:{fieldPath:'created'},direction:'DESCENDING'}],limit:60},more&&CM.posts&&CM.posts.length?{startAt:{values:[{timestampValue:CM.posts[CM.posts.length-1].created}],before:false}}:{}));
  CM.posts=more?(CM.posts||[]).concat(L):L;CM.more=kind==='all'&&L.length===60;CM.at=Date.now();CM.err='';await Promise.all([myLikes(CM.posts),myFollows()]);await quotes(CM.posts)}
 catch(e){CM.err=fsErr(e);if(!CM.posts)CM.posts=[]}renderCommunity()}
const QC=new Map();
async function quotes(L){const ids=[...new Set(L.map(p=>p.quote).filter(id=>id&&!QC.has(id)))];await Promise.all(ids.map(async id=>{try{QC.set(id,await sget('posts/'+id))}catch(e){QC.set(id,null)}}))}
function rich(t){return esc(t||'').replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g,'<a href="$1" target="_blank" rel="nofollow noopener ugc">$1</a>')
 .replace(/(^|[^\w&])#([A-Za-z0-9_]{1,30})/g,'$1<a href="#tag/$2" class="cmtag">#$2</a>').replace(/(^|[^\w])@([A-Za-z0-9_]{3,20})/g,'$1<a href="#u/$2" class="cmat">@$2</a>').replace(/\n/g,'<br>')}
const tagsOf=t=>[...new Set((String(t).match(/#[A-Za-z0-9_]{1,30}/g)||[]).map(x=>x.slice(1).toLowerCase()))].slice(0,10);
function qcard(q){if(!q)return '<div class="cmq m">That post was deleted.</div>';return `<a class="cmq" href="#post/${esc(q._id)}">${uAv(q,22)}<b>${esc(q.username||'member')}</b> <span class="sub">${q.created?agoTxt(q.created):''}</span><div>${rich((q.text||'').slice(0,280))}${(q.text||'').length>280?'…':''}</div></a>`}
function cmPost(x,opt={}){const u=me(),own=x.uid===u,hid=(x.rc||0)>=3&&!own&&!isAdmin(),t=x.created?new Date(x.created):null;
 if(hid)return `<article class="cmpost hid"><p class="m">A post hidden after reports, waiting for review.</p></article>`;
 if(x.kind==='repost'){const q=QC.get(x.quote);if(!q)return '';return `<div class="cmrp"><span class="sub">🔁 <a href="#u/${esc(x.username)}">${esc(x.username)}</a> reposted</span>${own?` <button type="button" class="linkbtn" data-cmdel="${esc(x._id)}">Undo</button>`:''}</div>`+cmPost(q,opt)}
 const pic=x.pic&&(x.picOk||own||isAdmin())?`<img class="cmpic" src="${esc(x.pic)}" alt="Picture posted by ${esc(x.username||'a member')}" loading="lazy">${!x.picOk?'<span class="cmpend">Picture waiting for review: only you and the site owner see it</span>':''}`:x.pic?'<p class="m cmpend">Picture waiting for review</p>':'';
 const liked=SOC.likes.has(x._id),v2=SOC.v2&&!opt.lite;
 const acts=v2?`<div class="cmbar"><a class="cmbtn" href="#post/${esc(x.root||x._id)}" title="Reply">💬 <span>${x.replies||''}</span></a><button type="button" class="cmbtn" data-rp="${esc(x._id)}" title="Repost or quote">🔁 <span>${x.reposts||''}</span></button><button type="button" class="cmbtn${liked?' on':''}" data-like="${esc(x._id)}" title="${liked?'Unlike':'Like'}" aria-pressed="${liked}">${liked?'♥':'♡'} <span>${x.likes||''}</span></button><button type="button" class="cmbtn" data-share="${esc(x._id)}" title="Copy link">↗</button></div>`:'';
 return `<article class="cmpost" data-post="${esc(x._id)}"><header><a href="#u/${esc(x.username||'')}">${uAv(x,38)}</a><div><a class="cmun" href="#u/${esc(x.username||'')}"><b>${esc(x.username||'member')}</b></a> ${x.sport?`<a class="cmsp" href="#s/${esc(x.sport)}/${x.sport==='mma'?'events':x.sport==='boxing'?'champs':'scores'}">${esc(SPN[x.sport]||x.sport)}</a>`:''} ${x.kind&&x.kind!=='post'?`<span class="cmk ${esc(x.kind)}">${CMK[x.kind]||'Post'}</span>`:''}<div class="sub">${t?`<a href="#post/${esc(x._id)}">${agoTxt(t.toISOString())}</a>`:''}${x.reply&&!opt.inThread?' · a reply':''}${x.game?` · <a href="#g/${esc(x.game.replace(':','/'))}">game thread</a>`:''}</div></div>
 <div class="cmact">${own||isAdmin()?`<button type="button" class="ghost" data-cmdel="${esc(x._id)}" aria-label="Delete post">Delete</button>`:u?`<button type="button" class="ghost" data-cmrep="${esc(x._id)}" aria-label="Report post">Report</button>`:''}${isAdmin()&&x.pic&&!x.picOk?`<button type="button" class="btn" data-cmok="${esc(x._id)}">Approve picture</button>`:''}</div></header>
 <p class="cmtext">${rich(x.text)}</p>${x.quote?qcard(QC.get(x.quote)):''}${cmRef(x)}${pic}${acts}</article>`}
function cmComposer(o={}){if(!MEMBERS())return `<p class="m">Community posts work on BFS's own site.</p>`;
 if(!ACC.user)return o.reply||o.game?`<p class="m"><a href="#" data-openacc="main">Create an account</a> or <a href="#" data-openacc="signin">sign in</a> to reply.</p>`:`<div class="cmjoin"><b>Join the conversation</b><p class="m">Anyone can read. Create a free account to post, reply, like, follow people and send messages.</p><button class="btn" type="button" data-openacc="main">Create account</button> <button class="ghost" type="button" data-openacc="signin">Sign in</button></div>`;
 if(!PROF.me)return `<div class="cmjoin"><b>Pick a username to post</b><button class="btn" type="button" data-openacc="username">Pick a username</button></div>`;
 if(ACC.user.ev===false)return `<div class="cmjoin"><b>Verify your email to post</b><p class="m">We sent a link to ${esc(ACC.user.email||'your email')}. Open it, then press Check again.</p><button class="btn" type="button" data-cmev="check">Check again</button> <button class="ghost" type="button" data-cmev="send">Send the link again</button></div>`;
 const d=CM.draft,sub=o.reply||o.game;
 let sp=o.sport!=null?o.sport:(d.sport!=null&&d.sport!==''?d.sport:((CM.kind||'').startsWith('sport:')?CM.kind.slice(6):''));if(BFS.isSoc(sp))sp='soccer';if(!SPOK.includes(sp))sp='';
 return `<form class="cmform${sub?' cmsub':''}" id="${o.id||'cm_form'}"><div class="cmrow">${uAv(Object.assign({uid:ACC.user.uid},PROF.me),sub?30:40,true)}<div class="cmin">
 ${o.reply?`<input type="hidden" name="reply" value="${esc(o.reply)}"><input type="hidden" name="root" value="${esc(o.root||o.reply)}">`:''}${o.game?`<input type="hidden" name="game" value="${esc(o.game)}">`:''}${SOC.quote&&!sub?`<input type="hidden" name="quote" value="${esc(SOC.quote)}">`:''}
 <textarea name="text" maxlength="1000" rows="${sub?2:3}" placeholder="${esc(o.ph||"What's happening in sports?")}">${sub?'':esc(d.text)}</textarea>
 ${SOC.quote&&!sub?`${qcard(QC.get(SOC.quote))}<button type="button" class="linkbtn" data-unq>Remove quote</button>`:''}
 ${CM.pic&&!sub?`<div class="cmprev"><img src="${esc(CM.pic)}" alt="Your picture"><button type="button" class="ghost" data-cmpicx>Remove</button><span class="sub">Shows to others once the site owner approves it.</span></div>`:''}
 <div class="cmtools">${sub?'':'<label class="cmico" title="Add a picture"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8 8"/></svg><span class="srx">Add a picture</span><input type="file" name="pic" accept="image/*" hidden></label>'}${SOC.v2?`<select name="sport" class="cmsps" aria-label="Sport">${Object.entries(SPN).filter(([k])=>SPOK.includes(k)).map(([k,v])=>`<option value="${k}"${sp===k?' selected':''}>${k?v:'Any sport'}</option>`).join('')}</select>`:''}<span class="sub cmcount">${1000-(sub?0:d.text.length)}</span><button class="btn" type="submit"${CM.busy?' disabled':''}>${CM.busy?'Posting&hellip;':o.reply?'Reply':'Post'}</button></div>
 ${CM.err&&!sub?`<p class="accerr" role="alert">${CM.err}</p>`:''}</div></div></form>`}
function feedTabs(){const k=CM.kind||'all';const T=[['all','For you'],...(SOC.v2&&me()?[['following','Following']]:[]),...Object.entries(SPN).filter(([s])=>s).map(([s,n])=>['sport:'+s,SPS2[s]||n])];
 return T.map(([v,n])=>`<button type="button" role="tab" data-p="${v}" class="${k===v?'on':''}" aria-selected="${k===v}">${esc(n)}</button>`).join('')}
const SPS2={ncaaf:'CFB',ncaam:'CBB'};
// recent posts (one read shared by the side panels, the home page's trending list and search)
let REC=null,RECAT=0;
async function socRecent(){if(REC&&Date.now()-RECAT<60000)return REC;try{REC=await sq({from:[{collectionId:'posts'}],orderBy:[{field:{fieldPath:'created'},direction:'DESCENDING'}],limit:300});RECAT=Date.now()}catch(e){REC=REC||[]}return REC}
async function trending(sport){const rec=await socRecent();const cut=Date.now()-72*36e5,cnt={};rec.forEach(p=>{if(new Date(p.created)>cut&&(!sport||p.sport===sport))(p.tags||[]).forEach(t=>cnt[t]=(cnt[t]||0)+1)});return Object.entries(cnt).sort((a,b)=>b[1]-a[1]).slice(0,8)}
async function sideHtml(){if(!SOC.v2)return '';
 const rec=await socRecent();const tr=await trending(CM.kind&&CM.kind.startsWith('sport:')?CM.kind.slice(6):'');const who={};rec.forEach(p=>{if(p.uid!==me()&&p.username)who[p.uid]=who[p.uid]||p});
 const fol=Object.values(who).filter(p=>!(SOC.following||new Set()).has(p.uid)).slice(0,5);
 return `<div class="panel"><h2>Trending</h2>${tr.length?`<ol class="cmtr">${tr.map(([t,n])=>`<li><a href="#tag/${esc(t)}">#${esc(t)}</a><span class="sub">${n} post${n>1?'s':''}</span></li>`).join('')}</ol>`:'<p class="m">Add #hashtags to your posts and the most used ones show up here.</p>'}</div>
 ${fol.length?`<div class="panel"><h2>Who to follow</h2>${fol.map(p=>`<div class="cmwho"><a href="#u/${esc(p.username)}">${uAv(p,34)}<span><b>${esc(p.username)}</b><small class="sub">@${esc(String(p.username).toLowerCase())}</small></span></a>${me()?`<button type="button" class="ghost" data-follow="${esc(p.uid)}">Follow</button>`:''}</div>`).join('')}</div>`:''}
 <div class="panel"><h2>Game threads</h2><p class="m">Open any game from the scores and talk about it live in its thread.</p><a class="ghost" href="#s/all/scores">Today's games</a></div>`}
// your account, social-media style: picture, name, handle, counts and the main places
let MEC=null,MECAT=0;
async function meCard(){const u=me();
 if(!u||!PROF.me)return `<div class="panel cmme out"><div class="cmmeh"><b>BFS Community</b><p class="m">Talk sports with fans of every team: posts, replies, likes, follows, hashtags, game threads and messages.</p>${ACC.user?'<button class="btn" type="button" data-openacc="username">Pick a username</button>':'<button class="btn" type="button" data-openacc="main">Create account</button> <button class="ghost" type="button" data-openacc="signin">Sign in</button>'}</div></div>`;
 if(!MEC||Date.now()-MECAT>60000){try{const [n,fl,fg]=await Promise.all([posts(eq('uid',u),300),SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('target',u),limit:1000}):[],SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('uid',u),limit:1000}):[]]);MEC={posts:n.filter(x=>x.kind!=='repost').length,fl:fl.length,fg:fg.length};MECAT=Date.now()}catch(e){MEC=MEC||{posts:'–',fl:'–',fg:'–'}}}
 const p=PROF.me,k=CM.kind||'all';
 return `<div class="panel cmme"><a class="cmmeh" href="#u/${esc(p.username)}">${uAv(Object.assign({uid:u},p),56,true)}<span><b>${esc(p.username)}</b><small class="sub">@${esc(String(p.username).toLowerCase())}</small></span></a>
 <div class="cmcnt"><a href="#u/${esc(p.username)}"><b>${MEC.posts}</b><small>Posts</small></a><a href="#u/${esc(p.username)}"><b>${MEC.fl}</b><small>Followers</small></a><a href="#u/${esc(p.username)}"><b>${MEC.fg}</b><small>Following</small></a></div>
 <nav class="cmnav"><button type="button" data-p="all" class="${k==='all'?'on':''}">🏠 Home feed</button>${SOC.v2?`<button type="button" data-p="following" class="${k==='following'?'on':''}">👥 Following</button><a href="#dm">✉️ Messages</a>`:''}<a href="#u/${esc(p.username)}">👤 Profile</a><button type="button" data-openacc="main">⚙️ Account</button></nav></div>`}
function renderCommunity(){const el=g('cm_feed');if(!el)return;const nw=g('cm_new');if(nw)nw.innerHTML=cmComposer();
 const kb=g('cm_kind');if(kb)kb.innerHTML=feedTabs();
 if(!MEMBERS()){el.innerHTML='<p class="m">The Community tab works on BFS\'s own site.</p>';return}
 const k=CM.kind||'all';
 if(CM.posts==null||CM.loaded!==k){if(CM.posts==null)el.innerHTML='<p class="m">Loading posts&hellip;</p>';if(!CM.loading){CM.loading=true;CM.loaded=k;cmLoad().finally(()=>{CM.loading=false})}if(CM.posts==null)return}
 let L=CM.posts.filter(x=>!x.reply||k==='following');if(k.startsWith('sport:'))L=L.filter(x=>x.sport===k.slice(6));
 if(SOC.v2===false&&!g('cm_v1note'))el.insertAdjacentHTML('beforebegin','<p class="m" id="cm_v1note">Replies, likes, follows and messages turn on as soon as the site owner publishes the new community rules.</p>');
 el.innerHTML=L.length?L.map(x=>cmPost(x)).join(''):`<div class="cmempty">${CM.err||(k==='following'?'<b>Your following feed is empty.</b><p class="m">Follow people from their profile or from "Who to follow", and their posts show up here.</p>':k.startsWith('sport:')?`<b>No ${esc(SPN[k.slice(6)]||'')} posts yet.</b><p class="m">Start the conversation: pick ${esc(SPN[k.slice(6)]||'the sport')} under your post.</p>`:'<b>No posts yet.</b><p class="m">Be the first.</p>')}</div>`;
 const mb=g('cm_more');if(mb)mb.hidden=!CM.more;
 const sd=g('cm_trend');if(sd&&SOC.v2&&(Date.now()-(SOC.sideAt||0)>60000||SOC.sideK!==k)){SOC.sideAt=Date.now();SOC.sideK=k;sideHtml().then(h=>{sd.innerHTML=h})}
 const mc=g('cm_me');if(mc)meCard().then(h=>{mc.innerHTML=h})}
// search: posts, people and hashtags (bfs_news.js asks)
async function search(q){const Q=String(q||'').trim().toLowerCase().replace(/^[#@]/,'');if(Q.length<2||!MEMBERS())return [];const out=[];
 const rec=await socRecent();const toks=Q.split(/\s+/).filter(Boolean);
 rec.filter(p=>p.kind!=='repost'&&toks.every(t=>(String(p.text||'')+' '+(p.username||'')+' '+(p.tags||[]).join(' ')).toLowerCase().includes(t))).slice(0,30)
  .forEach(p=>out.push({k:'post',n:String(p.text||'').slice(0,120)+((p.text||'').length>120?'…':''),sub:`@${p.username||'member'} · ${p.created?agoTxt(p.created):''}${p.sport?' · '+(SPN[p.sport]||''):''}`,h:`#post/${p.root||p._id}`}));
 const users={};rec.forEach(p=>{if(p.username&&p.username.toLowerCase().includes(Q))users[p.username]=p});
 try{if(/^[a-z0-9_]{3,20}$/.test(Q)&&!Object.keys(users).some(u=>u.toLowerCase()===Q)){const un=await sget('usernames/'+Q);if(un){const pr=await sget('profiles/'+un.uid);if(pr)users[pr.username]=Object.assign({uid:un.uid},pr)}}}catch(e){}
 Object.values(users).slice(0,10).forEach(p=>out.push({k:'person',n:p.username,sub:`@${String(p.username).toLowerCase()} · BFS member`,h:`#u/${p.username}`}));
 const tags={};rec.forEach(p=>(p.tags||[]).forEach(t=>{if(t.includes(Q.replace(/\s+/g,'')))tags[t]=(tags[t]||0)+1}));
 Object.entries(tags).sort((a,b)=>b[1]-a[1]).slice(0,8).forEach(([t,n])=>out.push({k:'tag',n:'#'+t,sub:`${n} recent post${n>1?'s':''}`,h:`#tag/${t}`}));
 return out}
async function cmSubmit(f){if(CM.busy)return;const fd=new FormData(f),text=String(fd.get('text')||'').trim(),kind=fd.get('kind')||(fd.get('reply')?'post':'post');CM.err='';
 const reply=String(fd.get('reply')||''),root=String(fd.get('root')||''),game=String(fd.get('game')||''),quote=String(fd.get('quote')||''),sport=SPOK.includes(String(fd.get('sport')||''))?String(fd.get('sport')||''):'';
 const inline=f.id!=='cm_form',fail=m=>{if(inline)toast(m,'warn');else{CM.err=m;renderCommunity()}};
 if(!text)return fail('Write something first.');const c=modCheck(text);if(!c.ok)return fail(c.why);
 let ref='';const att=f.att&&f.att.checked;if(att&&kind==='trade'&&MTA.a.length&&MTA.b.length)ref=JSON.stringify({t:'trade',a:MTA.a.slice(0,5),b:MTA.b.slice(0,5)});
 if(att&&kind==='parlay'&&SLIP.length)ref=JSON.stringify({t:'parlay',legs:SLIP.slice(0,8).map(s=>({id:s.id,k:s.k,line:s.line,lean:s.lean}))});
 CM.busy=true;if(!inline)renderCommunity();
 try{const uid=me(),p=PROF.me,id=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  const base={uid,username:p.username,av:p.av,pic:inline?'':(CM.pic||''),picOk:false,kind:SOC.v2?kind:(kind==='post'?'take':kind),text,ref,rc:0};
  const extra=SOC.v2?{sport,tags:tagsOf(text),reply,root,quote,game,likes:0,replies:0,reposts:0}:{};
  const w=[wUp('profiles/'+uid,{},{mask:[],now:['lastPost']}),W2('posts/'+id,Object.assign(base,extra),{create:true,now:['created']})];
  if(SOC.v2&&reply)w.push(W2('posts/'+reply,{},{mask:[],inc:{replies:1}}));
  if(SOC.v2&&quote)w.push(W2('posts/'+quote,{},{mask:[],inc:{reposts:1}}));
  await fsCommit(w);
  if(!inline){const hadPic=!!CM.pic;CM.draft={kind,text:'',sport};CM.pic='';SOC.quote=null;toast(hadPic?'Posted. Your picture shows to others once it is approved.':'Posted','ok');await cmLoad()}
  else{toast(reply?'Replied':'Posted','ok');f.reset();if(reply)openThread(root||reply,true);if(game)gameThread(game)}}
 catch(e){const m=/PERMISSION_DENIED/.test(String(e.message))?'BFS turned that post down: wait 20 seconds between posts, verify your email, and keep to the community rules.':fsErr(e);CM.busy=false;return fail(m)}
 CM.busy=false;if(!inline)renderCommunity()}
// ---- likes, reposts, follows, share
async function like(id,btn){const u=me();if(!u){toast('Sign in to like posts','info');return}const on=SOC.likes.has(id);
 const w=on?[wDel(`posts/${id}/likes/${u}`),W2('posts/'+id,{},{mask:[],inc:{likes:-1}})]:[W2(`posts/${id}/likes/${u}`,{},{create:true,now:['created']}),W2('posts/'+id,{},{mask:[],inc:{likes:1}})];
 try{await fsCommit(w);on?SOC.likes.delete(id):SOC.likes.add(id);const n=btn.querySelector('span'),v=(+n.textContent||0)+(on?-1:1);n.textContent=v||'';btn.classList.toggle('on',!on);btn.firstChild.textContent=on?'♡ ':'♥ ';btn.setAttribute('aria-pressed',String(!on));
  [CM.posts||[],SOC.thread||[]].forEach(L=>L.forEach(p=>{if(p._id===id)p.likes=Math.max(0,(p.likes||0)+(on?-1:1))}))}catch(e){toast(fsErr(e),'warn')}}
async function repost(id){const u=me();if(!u){toast('Sign in to repost','info');return}
 const ch=await new Promise(res=>{const b=document.createElement('div');b.className='cmmenu';b.innerHTML='<button type="button" data-v="r">🔁 Repost</button><button type="button" data-v="q">✎ Quote with your take</button><button type="button" data-v="x">Cancel</button>';document.body.appendChild(b);b.onclick=e=>{const v=e.target.closest('[data-v]');if(!v)return;b.remove();res(v.dataset.v)}});
 if(ch==='q'){if(!QC.has(id))await quotes([{quote:id}]);SOC.quote=id;try{BFS.closeOv()}catch(e){}if(document.body.dataset.tab!=='community')showTab('community');renderCommunity();setTimeout(()=>{const t=document.querySelector('#cm_form textarea');if(t)t.focus()},50);return}
 if(ch!=='r')return;const p=PROF.me,nid=Date.now().toString(36)+Math.random().toString(36).slice(2,8),o=QC.get(id)||(CM.posts||[]).find(x=>x._id===id)||{};
 try{await fsCommit([wUp('profiles/'+u,{},{mask:[],now:['lastPost']}),W2('posts/'+nid,{uid:u,username:p.username,av:p.av,pic:'',picOk:false,kind:'repost',text:'',ref:'',rc:0,sport:o.sport||'',tags:[],reply:'',root:'',quote:id,game:'',likes:0,replies:0,reposts:0},{create:true,now:['created']}),W2('posts/'+id,{},{mask:[],inc:{reposts:1}})]);toast('Reposted','ok');await cmLoad()}
 catch(e){toast(/PERMISSION/.test(String(e.message))?'Wait 20 seconds between posts and reposts.':fsErr(e),'warn')}}
async function follow(uid,btn){const u=me();if(!u){toast('Sign in to follow people','info');return}await myFollows();const on=SOC.following.has(uid);
 try{await fsCommit([on?wDel(`follows/${u}_${uid}`):W2(`follows/${u}_${uid}`,{uid:u,target:uid},{create:true,now:['created']})]);on?SOC.following.delete(uid):SOC.following.add(uid);if(btn)btn.textContent=on?'Follow':'Following';toast(on?'Unfollowed':'Following','ok')}catch(e){toast(fsErr(e),'warn')}}
// ---- pages: a thread, a profile, a hashtag, messages (shown in the BFS overlay)
async function openThread(id,keep){if(!keep)BFS.ov('<div class="bload">Loading…</div>','story');
 try{await socCheck();let p=await sget('posts/'+id);if(!p){BFS.ov('<div class="panel">That post was deleted.</div>','story');return}const root=p.root||p._id;if(root!==p._id)p=await sget('posts/'+root)||p;
  const R=SOC.v2?(await posts(eq('root',root),300)).sort((a,b)=>String(a.created).localeCompare(String(b.created))):[];SOC.thread=[p,...R];await Promise.all([myLikes(SOC.thread),quotes(SOC.thread)]);
  const kids={};R.forEach(r=>(kids[r.reply]=kids[r.reply]||[]).push(r));
  const tree=(pid,d)=>(kids[pid]||[]).map(r=>`<div class="cmth d${Math.min(d,3)}">${cmPost(r,{inThread:1})}<div class="cmrbox"><button type="button" class="linkbtn" data-replyto="${esc(r._id)}" data-root="${esc(root)}">Reply to ${esc(r.username)}</button></div>${tree(r._id,d+1)}</div>`).join('');
  BFS.ov(`<h2>Thread</h2>${cmPost(p,{inThread:1})}${SOC.v2?`<div class="cmrbox" id="cm_rbox">${cmComposer({id:'cm_reply',reply:p._id,root,sport:p.sport||'',ph:`Reply to ${p.username}`})}</div>`:''}<h3>${R.length} repl${R.length===1?'y':'ies'}</h3>${tree(p._id,1)||'<p class="m">No replies yet.</p>'}`,'story')}
 catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'story')}}
async function openProfile(name){BFS.ov('<div class="bload">Loading…</div>','team');
 try{await socCheck();const un=await sget('usernames/'+String(name).toLowerCase());if(!un){BFS.ov('<div class="panel">No member with that username.</div>','team');return}const uid=un.uid;
  const [pr,L,fl,fg]=await Promise.all([sget('profiles/'+uid),posts(eq('uid',uid),100),SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('target',uid),limit:1000}):[],SOC.v2?sq({from:[{collectionId:'follows'}],where:eq('uid',uid),limit:1000}):[]]);
  byNew(L);await Promise.all([myLikes(L),quotes(L),myFollows()]);const mine=uid===me(),fol=(SOC.following||new Set()).has(uid),followsMe=fg.some(f=>f.target===me());
  BFS.ov(`<div class="tmh">${uAv(Object.assign({uid},pr||{}),64)}<div><h2>${esc((pr&&pr.username)||name)}</h2><div class="bmut">${L.filter(x=>x.kind!=='repost').length} posts · <b>${fl.length}</b> followers · <b>${fg.length}</b> following${followsMe?' · follows you':''}</div></div>
  <div class="tmp">${!mine&&me()&&SOC.v2?`<button type="button" class="btn" data-follow="${esc(uid)}">${fol?'Following':'Follow'}</button>${followsMe?` <button type="button" class="ghost" data-dmto="${esc(uid)}" data-dmname="${esc(pr&&pr.username||name)}">Message</button>`:''}`:''}</div></div>
  ${L.length?L.map(x=>cmPost(x)).join(''):'<p class="m">No posts yet.</p>'}`,'team')}catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'team')}}
async function openTag(t){BFS.ov('<div class="bload">Loading…</div>','story');
 try{await socCheck();if(!SOC.v2){BFS.ov('<div class="panel">Hashtags turn on with the new community rules.</div>','story');return}const L=byNew(await sq({from:[{collectionId:'posts'}],where:{fieldFilter:{field:{fieldPath:'tags'},op:'ARRAY_CONTAINS',value:{stringValue:String(t).toLowerCase()}}},limit:150}));
  await Promise.all([myLikes(L),quotes(L)]);BFS.ov(`<h2>#${esc(t)}</h2><p class="m">${L.length} post${L.length===1?'':'s'}</p>${L.map(x=>cmPost(x)).join('')||'<p class="m">No posts with this hashtag yet.</p>'}`,'story')}catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'story')}}
const cidOf=(a,b)=>a<b?a+'_'+b:b+'_'+a;
async function openDMs(cid,other){const u=me();if(!u){BFS.ov('<div class="panel">Sign in to send and read messages.</div>','story');return}clearInterval(SOC.dmTimer);
 try{await socCheck();if(!SOC.v2){BFS.ov('<div class="panel">Messages turn on with the new community rules.</div>','story');return}
  const C=(await sq({from:[{collectionId:'dms'}],where:{fieldFilter:{field:{fieldPath:'members'},op:'ARRAY_CONTAINS',value:{stringValue:u}}},limit:100},'',true)).sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const names=new Map();await Promise.all([...new Set(C.flatMap(c=>c.members).concat(other?[other.uid]:[]))].filter(x=>x!==u).map(async id=>{const p=await sget('profiles/'+id).catch(()=>null);names.set(id,p||{username:'member'})}));
  let body='';if(cid){const exists=C.some(c=>c._id===cid);const M=exists?(await sq({from:[{collectionId:'msgs'}],orderBy:[{field:{fieldPath:'created'},direction:'ASCENDING'}],limit:300},'dms/'+cid,true)):[];
   const oid=cid.split('_').find(x=>x!==u),op=names.get(oid)||{username:other&&other.name||'member'};
   body=`<div class="dmhead">${uAv(Object.assign({uid:oid},op),30)} <b>${esc(op.username)}</b></div><div class="dmlist" id="dm_list">${M.map(m=>`<div class="dm ${m.uid===u?'me':''}"><span>${rich(m.text)}</span><small class="sub">${m.created?agoTxt(m.created):''}</small></div>`).join('')||'<p class="m">Say hi.</p>'}</div>
   <form class="dmform" id="dm_form" data-cid="${esc(cid)}" data-new="${exists?'':'1'}" data-other="${esc(oid)}"><input name="text" maxlength="1000" autocomplete="off" placeholder="Message ${esc(op.username)}" required><button class="btn" type="submit">Send</button></form>`;
   SOC.dmTimer=setInterval(()=>{const o=g('bfsov');if(!o||o.hidden||!g('dm_list')){clearInterval(SOC.dmTimer);return}openDMs(cid)},15000)}
  BFS.ov(`<h2>Messages</h2><div class="dmgrid"><div class="dmconv">${C.map(c=>{const oid=c.members.find(x=>x!==u),op=names.get(oid)||{};return `<a class="${c._id===cid?'on':''}" href="#dm/${esc(c._id)}">${uAv(Object.assign({uid:oid},op),28)}<span><b>${esc(op.username||'member')}</b><small class="sub">${esc((c.last||'').slice(0,40))}</small></span></a>`}).join('')||'<p class="m">No conversations yet. You can message people who follow you, from their profile.</p>'}</div><div class="dmmain">${body||'<p class="m">Pick a conversation.</p>'}</div></div>`,'story');
  const l=g('dm_list');if(l)l.scrollTop=l.scrollHeight}catch(e){BFS.ov(`<div class="panel">${fsErr(e)}</div>`,'story')}}
async function dmSend(f){const u=me(),cid=f.dataset.cid,text=f.text.value.trim();if(!text)return;const c=modCheck(text);if(!c.ok){toast(c.why,'warn');return}
 const mid=Date.now().toString(36)+Math.random().toString(36).slice(2,6),ms=cid.split('_');
 const w=[f.dataset.new?W2('dms/'+cid,{members:ms,last:text.slice(0,200),by:u},{create:true,now:['at']}):W2('dms/'+cid,{last:text.slice(0,200),by:u},{mask:['last','by'],now:['at']}),W2(`dms/${cid}/msgs/${mid}`,{uid:u,text},{create:true,now:['created']})];
 try{await fsCommit(w);openDMs(cid)}catch(e){toast(/PERMISSION/.test(String(e.message))?(f.dataset.new?'You can start a conversation only with someone who follows you.':'That message was turned down: keep to the community rules, and wait a second between messages.'):fsErr(e),'warn')}}
// ---- game threads (inside the BFS game page)
async function gameThread(key){const el=g('bfs_gt');if(!el)return;try{await socCheck();if(!SOC.v2){el.innerHTML='';return}
 const L=byNew(await posts(eq('game',key),200));await Promise.all([myLikes(L),quotes(L)]);
 el.innerHTML=`<h3>Game thread <small class="bmut">${L.length} post${L.length===1?'':'s'}</small></h3>${cmComposer({id:'cm_game',game:key,sport:key.split(':')[0],ph:'What are you seeing in this game?'})}${L.map(x=>cmPost(x)).join('')}`}catch(e){el.innerHTML=''}}
// ---- clicks and routes
document.addEventListener('click',e=>{const t=e.target;
 const lk=t.closest('[data-like]');if(lk){e.preventDefault();like(lk.dataset.like,lk);return}
 const rp=t.closest('[data-rp]');if(rp){e.preventDefault();repost(rp.dataset.rp);return}
 const fo=t.closest('[data-follow]');if(fo){e.preventDefault();follow(fo.dataset.follow,fo);return}
 const sh=t.closest('[data-share]');if(sh){const u=location.origin+location.pathname+'#post/'+sh.dataset.share;(navigator.clipboard?navigator.clipboard.writeText(u):Promise.reject()).then(()=>toast('Link copied','ok')).catch(()=>prompt('Copy this link',u));return}
 const uq=t.closest('[data-unq]');if(uq){SOC.quote=null;renderCommunity();return}
 const ry=t.closest('[data-replyto]');if(ry){const box=ry.parentElement;if(box.querySelector('form'))return;box.insertAdjacentHTML('beforeend',cmComposer({id:'cm_reply_'+ry.dataset.replyto,reply:ry.dataset.replyto,root:ry.dataset.root,ph:'Your reply'}));return}
 const dm=t.closest('[data-dmto]');if(dm){const u=me();location.hash='dm/'+cidOf(u,dm.dataset.dmto);SOC.dmOther={uid:dm.dataset.dmto,name:dm.dataset.dmname};return}});
document.addEventListener('submit',e=>{const f=e.target;if(f.id==='dm_form'){e.preventDefault();dmSend(f);return}
 if(f.classList.contains('cmform')&&f.id!=='cm_form'){e.preventDefault();e.stopImmediatePropagation();cmSubmit(f)}},true);
(()=>{const r0=BFS.route;BFS.route=h=>{const [k,a]=String(h||'').split('/');
 if(!['post','u','tag','dm'].includes(k)||(k!=='dm'&&!a))return r0(h);
 if(!['community','hub'].includes(document.body.dataset.tab)){ROUTING=true;try{showTab('community')}finally{ROUTING=false}}
 setHash(h,false);
 if(k==='post')openThread(a);else if(k==='u')openProfile(a);else if(k==='tag')openTag(a);else openDMs(a||null,SOC.dmOther);
 return true}})();
document.addEventListener('change',e=>{const f=e.target.closest('#cm_form');if(f&&e.target.name==='sport')CM.draft.sport=e.target.value});
// the game page asks for its thread
(()=>{const s0=BFS.showGame;BFS.showGame=async(sport,id)=>{await s0(sport,id);const box=document.querySelector('#bfsovc');if(box&&MEMBERS()){box.insertAdjacentHTML('beforeend','<div id="bfs_gt"></div>');gameThread(`${sport}:${id}`)}}})();
window.BFSSOC={openThread,openProfile,openTag,openDMs,gameThread,SOC,search,trending};
// the profile card's feed buttons
document.addEventListener('click',e=>{const b=e.target.closest('#cm_me [data-p]');if(b){CM.kind=b.dataset.p;renderCommunity()}});
